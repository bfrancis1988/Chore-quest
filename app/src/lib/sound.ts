// Battle sound effects. Original sounds made by tools/audio/make_sfx.py (nothing to license).
// On/off is a per-device choice a grown-up makes in Settings; it starts on, at a quiet volume.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { recordError } from './crash';
import { SFX_NAMES, type Sfx } from './sfxNames';

export type { Sfx } from './sfxNames';

const SOURCES: Record<Sfx, number> = {
  swish: require('../../assets/sfx/swish.mp3'),
  hit: require('../../assets/sfx/hit.mp3'),
  crit: require('../../assets/sfx/crit.mp3'),
  hurt: require('../../assets/sfx/hurt.mp3'),
  monster: require('../../assets/sfx/monster.mp3'),
  pet: require('../../assets/sfx/pet.mp3'),
  coin: require('../../assets/sfx/coin.mp3'),
  victory: require('../../assets/sfx/victory.mp3'),
  fled: require('../../assets/sfx/fled.mp3'),
  boss: require('../../assets/sfx/boss.mp3'),
  tap: require('../../assets/sfx/tap.mp3'),
};

/** Effects stay well under full volume: parents hear this from the next room. */
export const SFX_VOLUME = 0.6;

interface SoundSettings {
  readonly enabled: boolean;
  setEnabled(on: boolean): void;
}

export const useSoundSettings = create<SoundSettings>()(
  persist(
    (set) => ({
      enabled: true,
      setEnabled: (enabled) => set({ enabled }),
    }),
    { name: 'chore-legends-sound', storage: createJSONStorage(() => AsyncStorage) },
  ),
);

const players = new Map<Sfx, AudioPlayer>();
let modeSet = false;

function player(name: Sfx): AudioPlayer {
  let p = players.get(name);
  if (!p) {
    p = createAudioPlayer(SOURCES[name]);
    p.volume = SFX_VOLUME;
    players.set(name, p);
  }
  return p;
}

/** Load the battle sounds ahead of the first swing so the first hit isn't late. */
export function warmBattleSounds(): void {
  if (!useSoundSettings.getState().enabled) return;
  if (!modeSet) {
    modeSet = true;
    // Mix with whatever else is playing (a parent's music, a podcast) instead of stopping it.
    setAudioModeAsync({ interruptionMode: 'mixWithOthers', shouldPlayInBackground: false }).catch((e: unknown) =>
      recordError(e, 'sound.mode'),
    );
  }
  for (const name of SFX_NAMES) player(name);
}

/** Fire and forget. Never throws: a missing sound must never break a battle. */
export function playSfx(name: Sfx): void {
  if (!useSoundSettings.getState().enabled) return;
  try {
    const p = player(name);
    p.seekTo(0)
      .then(() => p.play())
      .catch((e: unknown) => recordError(e, `sound.${name}`));
  } catch (e: unknown) {
    recordError(e, `sound.${name}`);
  }
}

/** Free the players when leaving the battle screen. */
export function releaseBattleSounds(): void {
  for (const p of players.values()) {
    try {
      p.remove();
    } catch {
      // Already gone.
    }
  }
  players.clear();
}
