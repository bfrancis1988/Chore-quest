import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CHAPTERS, CORE_PACK, MONSTERS, gearIcon, gearName, monsterIdFromName, validatePack, type ContentPack } from '../src';

const repoRoot = join(__dirname, '..', '..', '..');

describe('content pack', () => {
  it('core pack is valid', () => {
    expect(validatePack(CORE_PACK)).toEqual([]);
  });

  it('generated file matches content/packs/core/*.json', () => {
    // Throws (exit 1) when someone edited the JSON without running `npm run content:build`.
    execFileSync('node', [join(repoRoot, 'tools', 'content', 'build-pack.mjs'), '--check'], { stdio: 'pipe' });
  });

  it('monster ids are stable slugs of their names (ids are stored in saved battles)', () => {
    for (const m of CORE_PACK.monsters) expect(m.id).toBe(monsterIdFromName(m.name));
  });

  it('engine content comes from the pack', () => {
    expect(MONSTERS.map((m) => m.id)).toEqual(CORE_PACK.monsters.map((m) => m.id));
    expect(CHAPTERS.map((c) => c.name)).toEqual(CORE_PACK.chapters.map((c) => c.name));
    expect(gearName('weapon', 3)).toBe(CORE_PACK.gear.weapon[3]!.name);
    expect(gearIcon('charm', 0)).toBe(CORE_PACK.gear.charm[0]!.icon);
  });

  it('catches broken packs', () => {
    const bad: ContentPack = {
      ...CORE_PACK,
      monsters: [
        ...CORE_PACK.monsters,
        { id: 'dust-bunny', name: 'Dust Bunny Two', emoji: '🐰', realm: 1, boss: false },
        { id: 'Bad Id', name: 'Lost One', emoji: '👾', realm: 99, boss: false },
        { id: 'extra-boss', name: 'Extra Boss', emoji: '👑', realm: 2, boss: true },
      ],
      chapters: CORE_PACK.chapters.map((c) => (c.id === 5 ? { ...c, realms: [9] } : c)),
    };
    const errors = validatePack(bad).join('\n');
    expect(errors).toContain('monsters: duplicate id dust-bunny');
    expect(errors).toContain('monster Bad Id: id must be lowercase-with-dashes');
    expect(errors).toContain('monster Bad Id: unknown realm 99');
    expect(errors).toContain('realm 2: needs exactly one boss');
    expect(errors).toContain('realm 10: not in any chapter');
  });
});
