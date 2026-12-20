// startBattle / finishBattle. The server picks the seed and saves the HeroSnapshot; finishBattle replays the
// client's actions with the engine against that snapshot and pays out once.
import { BattleError, STORY, getMonster, localDayId, loopDayAt, stopFight, type MonsterDef } from '@chore-legends/engine';
import { FieldValue } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/https';
import { randomInt } from 'node:crypto';
import { REGION, db } from '../admin';
import { requireFamily } from '../claims';
import { parseFinishBattle, parseStartBattle } from '../inputs';
import { applyXpGold, heroSnapshot, settleBattle, startBattleFor, type BattleSettlement, grantLoot } from '../logic/economy';
import { countLoopActivity, readLoopsTx, writeLoopsTx } from '../logic/loops';
import { mapBattleCheck, seaGate, settleMapWin } from '../logic/map';
import { asData, parseBattle, hasPassContent } from '../model';
import {
  familyTimeZone,
  ledgerData,
  loadAppConfig,
  loadFamily,
  readHeroTx,
  readKidTx,
  readMapTx,
  subCol,
  subDoc,
  touchFamily,
  writeHero,
  writeLedger,
  writeMap,
} from '../store';

/**
 * startBattle { memberId, island, stop, patrol? } (3.0 map) or { memberId, monsterId, patrol? } (free play)
 * -> { battleId, seed, monster, hero (HeroSnapshot), usesPatrol, courage }
 */
export const startBattle = onCall({ region: REGION }, async (req) => {
  const caller = requireFamily(req);
  const input = parseStartBattle(req.data);
  const [family, config] = await Promise.all([loadFamily(caller.fid), loadAppConfig()]);
  const now = Date.now();
  const premium = hasPassContent(config, family.premium, now);
  let monster: MonsterDef | undefined;
  if (input.stop) {
    // The stop decides the monster; access is checked again in the transaction below.
    monster = stopFight(STORY, input.stop.island, input.stop.stop) ?? undefined;
    if (!monster) throw new HttpsError('not-found', 'no fight at this stop', { reason: 'no-fight' });
  } else {
    monster = input.monsterId ? getMonster(input.monsterId) : undefined;
    if (!monster) throw new HttpsError('not-found', 'unknown monster', { reason: 'no-monster' });
  }
  const gate = seaGate(monster.chapter, config.currentChapter, premium);
  if (gate === 'sea-not-out') throw new HttpsError('failed-precondition', 'this sea is not out yet', { reason: 'chapter-locked' });
  if (gate === 'family-pass-required') throw new HttpsError('failed-precondition', 'Family Pass unlocks this sea', { reason: 'family-pass-required' });
  const fight = monster;
  const today = localDayId(now, familyTimeZone(family));
  const battleRef = subCol(caller.fid, 'battles').doc();
  const seed = randomInt(0, 2 ** 32);

  const result = await db().runTransaction(async (tx) => {
    const kid = await readKidTx(tx, caller.fid, input.memberId);
    const heroRead = await readHeroTx(tx, caller.fid, input.memberId);
    if (input.stop) {
      const check = mapBattleCheck(STORY, await readMapTx(tx, caller.fid, input.memberId), input.stop.island, input.stop.stop);
      if (!check.ok) throw new HttpsError('failed-precondition', 'this stop is not open yet', { reason: `map-${check.reason}` });
    }
    const start = startBattleFor(heroRead.hero, today, input.patrol);
    if (!start.ok) {
      const msg = start.reason === 'patrol-used-today' ? "today's patrol is done" : 'not enough Courage';
      throw new HttpsError('failed-precondition', msg, { reason: start.reason });
    }
    const snapshot = heroSnapshot(heroRead.hero, kid.heroClass);
    writeHero(tx, caller.fid, input.memberId, heroRead, start.hero);
    tx.create(battleRef, {
      memberId: input.memberId,
      monsterId: fight.id,
      stop: input.stop ? { ...input.stop } : null,
      seed,
      status: 'open',
      actions: [],
      hero: { level: snapshot.level, heroClass: snapshot.heroClass, gear: { ...snapshot.gear }, petStage: snapshot.petStage },
      patrol: start.usesPatrol,
      createdAt: FieldValue.serverTimestamp(),
    });
    if (start.delta.courage !== 0) {
      writeLedger(tx, caller.fid, `battle_start_${battleRef.id}`, ledgerData(input.memberId, 'battle', start.delta, battleRef.id, { monsterId: fight.id }));
    }
    return { snapshot, usesPatrol: start.usesPatrol, courage: start.hero.courage };
  });
  await touchFamily(caller.fid);
  return { battleId: battleRef.id, seed, monster: fight, hero: result.snapshot, usesPatrol: result.usesPatrol, courage: result.courage };
});

/** finishBattle { battleId, actions[] } -> { won, status, rewards: { xp, gold, shards }, drop, level, firstClear, alreadyFinished } */
export const finishBattle = onCall({ region: REGION }, async (req) => {
  const caller = requireFamily(req);
  const input = parseFinishBattle(req.data);
  const ref = subDoc(caller.fid, 'battles', input.battleId);
  const [family, config] = await Promise.all([loadFamily(caller.fid), loadAppConfig()]);
  const timeZone = familyTimeZone(family);
  const loopSwitches = config.eventLoops;
  const result = await db().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError('not-found', 'battle not found', { reason: 'no-battle' });
    const b = parseBattle(asData(snap.data()));
    if (b.status !== 'open') {
      return { won: b.status === 'won', status: b.status, rewards: b.rewards ?? { xp: 0, gold: 0, shards: 0 }, drop: b.drop, level: null, firstClear: false, alreadyFinished: true };
    }
    const monster = b.stop ? (stopFight(STORY, b.stop.island, b.stop.stop) ?? undefined) : getMonster(b.monsterId);
    if (!monster || !b.hero) throw new HttpsError('failed-precondition', 'battle data is damaged', { reason: 'bad-battle' });
    let settled: BattleSettlement;
    try {
      settled = settleBattle(b.seed, b.hero, monster, input.actions);
    } catch (err) {
      if (err instanceof BattleError) throw new HttpsError('invalid-argument', err.message, { reason: err.code });
      throw err;
    }
    const heroRead = await readHeroTx(tx, caller.fid, b.memberId);
    const mapBefore = b.stop && settled.won ? await readMapTx(tx, caller.fid, b.memberId) : null;
    const mapWin = b.stop && mapBefore ? settleMapWin(STORY, mapBefore, b.stop.island, b.stop.stop) : null;
    const loopsOn = settled.won && (loopSwitches.daily || loopSwitches.weekly);
    const loopRead = loopsOn ? await readLoopsTx(tx, caller.fid, b.memberId, await readKidTx(tx, caller.fid, b.memberId)) : null;
    const bonusShards = mapWin?.bonusShards ?? 0;
    const rewards = { ...settled.rewards, shards: settled.rewards.shards + bonusShards };
    const looted = grantLoot(applyXpGold(heroRead.hero, rewards.xp, rewards.gold), rewards.shards, settled.drop);
    // A win counts toward battle events (Monster Wednesday, Monster Hunter).
    const today = loopDayAt(Date.now(), timeZone);
    const loops = loopRead ? countLoopActivity(looted, loopRead, loopSwitches, b.memberId, { day: today, battleWon: true }, today) : null;
    const hero = loops ? loops.hero : looted;
    writeHero(tx, caller.fid, b.memberId, heroRead, hero);
    if (loops) writeLoopsTx(tx, caller.fid, b.memberId, loops, input.battleId);
    if (mapWin?.firstClear) writeMap(tx, caller.fid, b.memberId, mapWin.progress);
    writeLedger(
      tx,
      caller.fid,
      `battle_${input.battleId}`,
      ledgerData(b.memberId, 'battle', { xp: settled.rewards.xp, gold: settled.rewards.gold, stars: 0, courage: 0 }, input.battleId, {
        won: settled.won,
        monsterId: b.monsterId,
        shards: rewards.shards,
        drop: settled.drop ? { ...settled.drop } : null,
        ...(b.stop ? { stop: { ...b.stop }, firstClear: mapWin?.firstClear ?? false } : {}),
      }),
    );
    tx.update(ref, {
      status: settled.status,
      actions: [...input.actions],
      turns: settled.turns,
      rewards: { ...rewards },
      drop: settled.drop ? { ...settled.drop } : null,
      finishedAt: FieldValue.serverTimestamp(),
    });
    return { won: settled.won, status: settled.status, rewards, drop: settled.drop, level: hero.level, firstClear: mapWin?.firstClear ?? false, alreadyFinished: false };
  });
  await touchFamily(caller.fid);
  return result;
});
