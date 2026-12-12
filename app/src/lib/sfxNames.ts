// The battle sound effects, one .mp3 each in assets/sfx (made by tools/audio/make_sfx.py).
// Kept apart from sound.ts so tests can check the list without loading expo-audio.

export const SFX_NAMES = ['swish', 'hit', 'crit', 'hurt', 'monster', 'pet', 'coin', 'victory', 'fled', 'boss', 'tap'] as const;

export type Sfx = (typeof SFX_NAMES)[number];
