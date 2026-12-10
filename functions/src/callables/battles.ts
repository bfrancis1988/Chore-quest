// startBattle / finishBattle. The server picks the seed and saves the HeroSnapshot; finishBattle replays the
// client's actions with the engine against that snapshot and pays out once.
import { BattleError, getMonster, localDayId } from '@chore-legends/engine';
import { FieldValue } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/https';
import { randomInt } from 'node:crypto';
import { REGION, db } from '../admin';
import { requireFamily } from '../claims';
import { parseFinishBattle, parseStartBattle } from '../inputs';
import { applyXpGold, heroSnapshot, settleBattle, startBattleFor, type BattleSettlement, grantLoot } from '../logic/economy';
import { asData, parseBattle, premiumActive } from '../model';
import {
  familyTimeZone,
  ledgerData,
  loadAppConfig,
  loadFamily,
  readHeroTx,
  readKidTx,
  subCol,
  subDoc,
  touchFamily,
  writeHero,
  writeLedger,
} from '../store';

/** startBattle { memberId, monsterId, patrol? } -> { battleId, seed, monster, hero (HeroSnapshot), usesPatrol, courage } */
export const startBattle = onCall({ region: REGION }, async (req) => {
  const caller = requireFamily(req);
  const input = parseStartBattle(req.data);
  const monster = getMonster(input.monsterId);
  if (!monster) throw new HttpsError('not-found', 'unknown monster', { reason: 'no-monster' });
  const [family, config] = await Promise.all([loadFamily(caller.fid), loadAppConfig()]);
  const now = Date.now();
  if (monster.chapter > config.currentChapter) {
    throw new HttpsError('failed-precondition', 'this chapter is not out yet', { reason: 'chapter-locked' });
  }
  if (monster.chapter > 1 && !premiumActive(family.premium, now)) {
    throw new HttpsError('failed-precondition', 'Family Pass unlocks this chapter', { reason: 'family-pass-required' });
  }
  const today = localDayId(now, familyTimeZone(family));
  const battleRef = subCol(caller.fid, 'battles').doc();
  const seed = randomInt(0, 2 ** 32);

  const result = await db().runTransaction(async (tx) => {
    const kid = await readKidTx(tx, caller.fid, input.memberId);
    const heroRead = await readHeroTx(tx, caller.fid, input.memberId);
    const start = startBattleFor(heroRead.hero, today, input.patrol);
    if (!start.ok) {
      const msg = start.reason === 'patrol-used-today' ? "today's patrol is done" : 'not enough Courage';
      throw new HttpsError('failed-precondition', msg, { reason: start.reason });
    }
    const snapshot = heroSnapshot(heroRead.hero, kid.heroClass);
    writeHero(tx, caller.fid, input.memberId, heroRead, start.hero);
    tx.create(battleRef, {
      memberId: input.memberId,
      monsterId: monster.id,
      seed,
      status: 'open',
      actions: [],
      hero: { level: snapshot.level, heroClass: snapshot.heroClass, gear: { ...snapshot.gear }, petStage: snapshot.petStage },
      patrol: start.usesPatrol,
      createdAt: FieldValue.serverTimestamp(),
    });
    if (start.delta.courage !== 0) {
      writeLedger(tx, caller.fid, `battle_start_${battleRef.id}`, ledgerData(input.memberId, 'battle', start.delta, battleRef.id, { monsterId: monster.id }));
    }
    return { snapshot, usesPatrol: start.usesPatrol, courage: start.hero.courage };
  });
  await touchFamily(caller.fid);
  return { battleId: battleRef.id, seed, monster, hero: result.snapshot, usesPatrol: result.usesPatrol, courage: result.courage };
});

/** finishBattle { battleId, actions[] } -> { won, status, rewards: { xp, gold }, level, alreadyFinished } */
export const finishBattle = onCall({ region: REGION }, async (req) => {
  const caller = requireFamily(req);
  const input = parseFinishBattle(req.data);
  const ref = subDoc(caller.fid, 'battles', input.battleId);
  const result = await db().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError('not-found', 'battle not found', { reason: 'no-battle' });
    const b = parseBattle(asData(snap.data()));
    if (b.status !== 'open') {
      return { won: b.status === 'won', status: b.status, rewards: b.rewards ?? { xp: 0, gold: 0, shards: 0 }, drop: b.drop, level: null, alreadyFinished: true };
    }
    const monster = getMonster(b.monsterId);
    if (!monster || !b.hero) throw new HttpsError('failed-precondition', 'battle data is damaged', { reason: 'bad-battle' });
    let settled: BattleSettlement;
    try {
      settled = settleBattle(b.seed, b.hero, monster, input.actions);
    } catch (err) {
      if (err instanceof BattleError) throw new HttpsError('invalid-argument', err.message, { reason: err.code });
      throw err;
    }
    const heroRead = await readHeroTx(tx, caller.fid, b.memberId);
    const hero = grantLoot(applyXpGold(heroRead.hero, settled.rewards.xp, settled.rewards.gold), settled.rewards.shards, settled.drop);
    writeHero(tx, caller.fid, b.memberId, heroRead, hero);
    writeLedger(
      tx,
      caller.fid,
      `battle_${input.battleId}`,
      ledgerData(b.memberId, 'battle', { xp: settled.rewards.xp, gold: settled.rewards.gold, stars: 0, courage: 0 }, input.battleId, {
        won: settled.won,
        monsterId: b.monsterId,
        shards: settled.rewards.shards,
        drop: settled.drop ? { ...settled.drop } : null,
      }),
    );
    tx.update(ref, {
      status: settled.status,
      actions: [...input.actions],
      turns: settled.turns,
      rewards: { ...settled.rewards },
      drop: settled.drop ? { ...settled.drop } : null,
      finishedAt: FieldValue.serverTimestamp(),
    });
    return { won: settled.won, status: settled.status, rewards: settled.rewards, drop: settled.drop, level: hero.level, alreadyFinished: false };
  });
  await touchFamily(caller.fid);
  return result;
});
