// Read-aloud for pre-readers (expo-speech, on-device TTS; nothing is sent anywhere).

import * as Speech from 'expo-speech';

/**
 * Read-aloud voice switch. Off (Brad, Dec 20, 2026): the phone's text-to-speech voice sounded bad,
 * and no voice is better than that one. Turning it back on (true) brings back the speaker buttons
 * and the spoken lines; a recorded voice could replace it later.
 */
export const READ_ALOUD_ON = false;

export function readAloud(text: string): void {
  if (!READ_ALOUD_ON) return;
  Speech.stop()
    .catch(() => undefined)
    .finally(() => {
      Speech.speak(text, { rate: 0.9, pitch: 1.05 });
    });
}

export function stopReading(): void {
  Speech.stop().catch(() => undefined);
}
