// mapAction: the island map's non-battle moves. Battles at stops go through startBattle/finishBattle.
//   { memberId, action: 'read', island, stop } -> clears a story stop (the arrival card)
//   { memberId, action: 'sail' }               -> sails to the next island once the boss is beaten and the sail is full
// Both return { map } (the kid's MapProgress). Wind comes from approved chores (completions.ts).
import { STORY, readStoryStop, sailState, seaNumber, setSail } from '@chore-legends/engine';
import { HttpsError, onCall } from 'firebase-functions/https';
import { REGION, db } from '../admin';
import { requireFamily } from '../claims';
import { parseMapAction } from '../inputs';
import { seaGate } from '../logic/map';
import { hasPassContent } from '../model';
import { loadAppConfig, loadFamily, readKidTx, readMapTx, touchFamily, writeMap } from '../store';

export const mapAction = onCall({ region: REGION }, async (req) => {
  const caller = requireFamily(req);
  const input = parseMapAction(req.data);
  const [family, config] = await Promise.all([loadFamily(caller.fid), loadAppConfig()]);
  const premium = hasPassContent(config, family.premium, Date.now());
  const result = await db().runTransaction(async (tx) => {
    const kid = await readKidTx(tx, caller.fid, input.memberId);
    const map = await readMapTx(tx, caller.fid, input.memberId);
    if (input.action === 'read') {
      const next = readStoryStop(STORY, map, input.island, input.stop);
      if (!next) throw new HttpsError('failed-precondition', 'this story card is not open yet', { reason: 'map-locked' });
      if (next !== map) writeMap(tx, caller.fid, input.memberId, next);
      return { map: next };
    }
    const sail = sailState(STORY, map, kid.ageBand);
    if (sail.next) {
      const gate = seaGate(seaNumber(STORY, sail.next.id), config.currentChapter, premium);
      if (gate === 'sea-not-out') throw new HttpsError('failed-precondition', 'the next sea is coming soon', { reason: 'chapter-locked' });
      if (gate === 'family-pass-required') throw new HttpsError('failed-precondition', 'Family Pass unlocks the next sea', { reason: 'family-pass-required' });
    }
    const r = setSail(STORY, map, kid.ageBand);
    if (!r.ok) throw new HttpsError('failed-precondition', 'the ship cannot sail yet', { reason: `sail-${r.reason}` });
    writeMap(tx, caller.fid, input.memberId, r.progress);
    return { map: r.progress };
  });
  await touchFamily(caller.fid);
  return result;
});
