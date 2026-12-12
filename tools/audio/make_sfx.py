"""Synthesize Chore Legends' battle sound effects.

Every sound is generated here from plain waveforms, so there is nothing to
license or credit. Run:

    python3 tools/audio/make_sfx.py app/assets/sfx

Writes one short mono .mp3 per effect (ffmpeg with libmp3lame is required).
Sounds are kept soft and short on purpose: this is a kids' app that parents
hear from the next room.
"""

from __future__ import annotations

import subprocess
import sys
import tempfile
import wave
from pathlib import Path

import numpy as np

RATE = 22050


def t_axis(seconds: float) -> np.ndarray:
    return np.arange(int(RATE * seconds)) / RATE


def env(n: int, attack: float = 0.005, release: float = 0.08) -> np.ndarray:
    """Linear attack, exponential-ish release over the clip."""
    a = max(1, int(RATE * attack))
    e = np.ones(n)
    e[:a] = np.linspace(0, 1, a)
    r = max(1, int(RATE * release))
    if r < n:
        e[-r:] *= np.linspace(1, 0, r) ** 2
    return e


def decay(n: int, rate: float) -> np.ndarray:
    return np.exp(-np.arange(n) / RATE * rate)


def square(freq: np.ndarray | float, t: np.ndarray, duty: float = 0.5) -> np.ndarray:
    phase = np.cumsum(np.broadcast_to(freq, t.shape)) / RATE % 1.0
    return np.where(phase < duty, 1.0, -1.0)


def tri(freq: np.ndarray | float, t: np.ndarray) -> np.ndarray:
    phase = np.cumsum(np.broadcast_to(freq, t.shape)) / RATE % 1.0
    return 4 * np.abs(phase - 0.5) - 1


def sine(freq: np.ndarray | float, t: np.ndarray) -> np.ndarray:
    phase = np.cumsum(np.broadcast_to(freq, t.shape)) / RATE
    return np.sin(2 * np.pi * phase)


def noise(n: int, seed: int) -> np.ndarray:
    return np.random.default_rng(seed).uniform(-1, 1, n)


def lowpass(x: np.ndarray, cutoff: float) -> np.ndarray:
    """One-pole low-pass; cutoff may be a per-sample array."""
    c = np.broadcast_to(cutoff, x.shape)
    alpha = 1 - np.exp(-2 * np.pi * c / RATE)
    y = np.empty_like(x)
    acc = 0.0
    for i, v in enumerate(x):
        acc += alpha[i] * (v - acc)
        y[i] = acc
    return y


def note(freq: float, seconds: float, voice: str = "square", vol: float = 1.0) -> np.ndarray:
    t = t_axis(seconds)
    if voice == "square":
        w = square(freq, t, 0.25) * 0.6
    elif voice == "tri":
        w = tri(freq, t)
    else:
        w = sine(freq, t)
    return w * env(len(t), 0.004, seconds * 0.5) * vol


def seq(parts: list[np.ndarray]) -> np.ndarray:
    return np.concatenate(parts)


def mix(*layers: np.ndarray) -> np.ndarray:
    n = max(len(l) for l in layers)
    out = np.zeros(n)
    for l in layers:
        out[: len(l)] += l
    return out


def hz(semitones_from_a4: float) -> float:
    return 440.0 * 2 ** (semitones_from_a4 / 12)


# Note names relative to A4.
C5, D5, E5, F5, G5, A5, B5, C6, E6, G6 = (hz(s) for s in (3, 5, 7, 8, 10, 12, 14, 15, 19, 22))
G4, A4, C4, E4, D4 = hz(-2), hz(0), hz(-9), hz(-5), hz(-7)


def swish() -> np.ndarray:
    """Hero lunge: a quick filtered noise sweep."""
    n = int(RATE * 0.22)
    sweep = np.linspace(600, 5000, n) ** 1.0
    x = lowpass(noise(n, 1), sweep)
    shape = np.sin(np.linspace(0, np.pi, n)) ** 1.5
    return x * shape * 2.2


def hit() -> np.ndarray:
    """Hero lands a hit: soft thump plus a short click."""
    t = t_axis(0.2)
    n = len(t)
    thump = sine(np.linspace(180, 55, n), t) * decay(n, 22)
    click = lowpass(noise(n, 2), 3000) * decay(n, 90) * 1.4
    return (thump + click) * env(n, 0.001, 0.05)


def crit() -> np.ndarray:
    """Critical hit: the hit plus a bright two-note ding."""
    ding = seq([note(E6, 0.07, "sine", 0.55), note(G6 * 1.0, 0.22, "sine", 0.6)])
    sparkle = note(C6 * 2, 0.29, "tri", 0.12)
    return mix(hit(), np.concatenate([np.zeros(int(RATE * 0.03)), mix(ding, sparkle)]))


def hurt() -> np.ndarray:
    """Hero takes a hit: a lower, duller bonk with a little wobble down."""
    t = t_axis(0.24)
    n = len(t)
    body = tri(np.linspace(260, 120, n), t) * decay(n, 14) * 0.7
    thud = lowpass(noise(n, 3), 900) * decay(n, 40) * 1.6
    return (body + thud) * env(n, 0.001, 0.06)


def monster_attack() -> np.ndarray:
    """Monster winds up: a low, silly rising growl."""
    t = t_axis(0.26)
    n = len(t)
    f = np.linspace(90, 150, n) * (1 + 0.06 * np.sin(2 * np.pi * 30 * t))
    return lowpass(square(f, t, 0.4), 1200) * env(n, 0.02, 0.1)


def pet() -> np.ndarray:
    """Pet joins in: two quick rising chirps."""
    def chirp(seed_f: float) -> np.ndarray:
        t = t_axis(0.08)
        f = np.linspace(seed_f, seed_f * 1.6, len(t))
        return sine(f, t) * env(len(t), 0.003, 0.04) * 0.6

    return seq([chirp(1400), np.zeros(int(RATE * 0.03)), chirp(1700)])


def coin() -> np.ndarray:
    """Loot or gold: the classic two-step coin."""
    return seq([note(B5, 0.06, "square", 0.55), note(E6, 0.32, "square", 0.55)])


def victory() -> np.ndarray:
    """Won the battle: short rising fanfare."""
    lead = seq([
        note(C5, 0.11), note(E5, 0.11), note(G5, 0.11), note(C6, 0.42),
    ])
    bass = seq([note(C4, 0.33, "tri", 0.7), note(G4, 0.42, "tri", 0.7)])
    return mix(lead, bass)


def fled() -> np.ndarray:
    """The monster got away: gentle falling 'aw', not a fail buzzer."""
    lead = seq([note(G5, 0.14, "tri", 0.8), note(E5, 0.14, "tri", 0.8), note(C5, 0.34, "tri", 0.8)])
    return lead


def boss() -> np.ndarray:
    """Boss appears: a low dramatic sting with a drum hit."""
    t = t_axis(0.7)
    n = len(t)
    chord = (square(D4 / 2, t, 0.5) + square(hz(-4) / 2, t, 0.5)) * 0.22
    chord = lowpass(chord, np.linspace(3000, 500, n)) * decay(n, 3.5)
    drum = sine(np.linspace(120, 40, n), t) * decay(n, 9) * 0.9
    return (chord + drum) * env(n, 0.003, 0.2)


def tap() -> np.ndarray:
    """Menu tap: a tiny blip."""
    return note(A5, 0.045, "square", 0.35)


EFFECTS = {
    "swish": (swish, 0.55),
    "hit": (hit, 0.8),
    "crit": (crit, 0.8),
    "hurt": (hurt, 0.75),
    "monster": (monster_attack, 0.5),
    "pet": (pet, 0.5),
    "coin": (coin, 0.5),
    "victory": (victory, 0.55),
    "fled": (fled, 0.5),
    "boss": (boss, 0.7),
    "tap": (tap, 0.4),
}


def write_mp3(samples: np.ndarray, peak: float, out: Path) -> None:
    samples = samples / max(1e-9, np.max(np.abs(samples))) * peak
    tail = np.zeros(int(RATE * 0.02))
    pcm = (np.concatenate([samples, tail]) * 32767).astype(np.int16)
    with tempfile.NamedTemporaryFile(suffix=".wav") as tmp:
        with wave.open(tmp.name, "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(RATE)
            w.writeframes(pcm.tobytes())
        subprocess.run(
            ["ffmpeg", "-loglevel", "error", "-y", "-i", tmp.name,
             "-codec:a", "libmp3lame", "-b:a", "64k", str(out)],
            check=True,
        )


def main() -> None:
    out_dir = Path(sys.argv[1] if len(sys.argv) > 1 else "app/assets/sfx")
    out_dir.mkdir(parents=True, exist_ok=True)
    for name, (make, peak) in EFFECTS.items():
        write_mp3(make(), peak, out_dir / f"{name}.mp3")
        print(f"{name}.mp3")


if __name__ == "__main__":
    main()
