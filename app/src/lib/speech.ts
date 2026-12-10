// Read-aloud for pre-readers (expo-speech, on-device TTS; nothing is sent anywhere).

import * as Speech from 'expo-speech';

export function readAloud(text: string): void {
  Speech.stop()
    .catch(() => undefined)
    .finally(() => {
      Speech.speak(text, { rate: 0.9, pitch: 1.05 });
    });
}

export function stopReading(): void {
  Speech.stop().catch(() => undefined);
}
