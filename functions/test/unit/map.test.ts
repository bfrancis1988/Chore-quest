import { STORY, clearStop, startingMap, stopKey, trunkIslands, type MapProgress } from '@chore-legends/engine';
import { describe, expect, it } from 'vitest';
import { parseMapAction, parseStartBattle } from '../../src/inputs';
import { firstClearShards, mapBattleCheck, seaGate, settleMapWin } from '../../src/logic/map';

const first = trunkIslands(STORY)[0]!;

describe('map battles', () => {
  it('only open fight stops can start a battle', () => {
    const fresh = startingMap();
    expect(mapBattleCheck(STORY, fresh, first.id, 'harbor')).toEqual({ ok: false, reason: 'locked' });
    expect(mapBattleCheck(STORY, fresh, first.id, 'arrive')).toEqual({ ok: false, reason: 'no-fight' });
    expect(mapBattleCheck(STORY, fresh, 'mossbrook-glen', 'rope-bridge')).toEqual({ ok: false, reason: 'island-ahead' });
    const landed = clearStop(fresh, first.id, 'arrive');
    const ok = mapBattleCheck(STORY, landed, first.id, 'harbor');
    expect(ok.ok && ok.sea).toBe(1);
  });

  it('the first win clears the stop and pays bonus shards; replays pay none', () => {
    const p: MapProgress = clearStop(startingMap(), first.id, 'arrive');
    const win = settleMapWin(STORY, p, first.id, 'harbor');
    expect(win.firstClear).toBe(true);
    expect(win.bonusShards).toBe(firstClearShards(STORY, first.id));
    expect(win.progress.cleared).toContain(stopKey(first.id, 'harbor'));
    expect(settleMapWin(STORY, win.progress, first.id, 'harbor')).toEqual({ progress: win.progress, firstClear: false, bonusShards: 0 });
  });

  it('seas follow the chapter switch and the Family Pass', () => {
    expect(seaGate(1, 1, false)).toBe('ok');
    expect(seaGate(2, 1, true)).toBe('sea-not-out');
    expect(seaGate(2, 3, false)).toBe('family-pass-required');
    expect(seaGate(2, 3, true)).toBe('ok');
  });
});

describe('map inputs', () => {
  it('startBattle takes either a stop or a monster', () => {
    expect(parseStartBattle({ memberId: 'kid1', island: 'hearthhaven', stop: 'harbor' })).toEqual({ memberId: 'kid1', monsterId: null, stop: { island: 'hearthhaven', stop: 'harbor' }, patrol: false });
    expect(parseStartBattle({ memberId: 'kid1', monsterId: 'dust-bunny', patrol: true })).toEqual({ memberId: 'kid1', monsterId: 'dust-bunny', stop: null, patrol: true });
    expect(() => parseStartBattle({ memberId: 'kid1' })).toThrow();
    expect(() => parseStartBattle({ memberId: 'kid1', island: 'Bad Island', stop: 'x' })).toThrow();
  });

  it('mapAction reads a story stop or sails', () => {
    expect(parseMapAction({ memberId: 'kid1', action: 'sail' })).toEqual({ memberId: 'kid1', action: 'sail' });
    expect(parseMapAction({ memberId: 'kid1', action: 'read', island: 'hearthhaven', stop: 'arrive' })).toEqual({ memberId: 'kid1', action: 'read', island: 'hearthhaven', stop: 'arrive' });
    expect(() => parseMapAction({ memberId: 'kid1', action: 'read' })).toThrow();
    expect(() => parseMapAction({ memberId: 'kid1', action: 'fly' })).toThrow();
  });
});
