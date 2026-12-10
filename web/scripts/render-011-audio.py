"""Render the original NOWHERE score and Foley from notes and noise. Requires NumPy."""
from pathlib import Path
import wave

import numpy as np


RATE = 24000
OUT = Path(__file__).resolve().parents[1] / "public/audio/011"
RANDOM = np.random.default_rng(11026)


def time(seconds):
    return np.arange(round(seconds * RATE)) / RATE


def sine(hz, t):
    return np.sin(2 * np.pi * hz * t)


def frequency(note):
    return 440 * 2 ** ((note - 69) / 12)


def envelope(t, attack, decay, tail=0.18):
    fade = np.clip((t[-1] - t) / tail, 0, 1)
    return np.clip(t / attack, 0, 1) * np.exp(-t / decay) * fade


def voice(note, seconds, instrument):
    t = time(seconds)
    hz = frequency(note)
    fundamentals = sine(hz, t)
    if instrument == "felt":
        overtones = 0.31 * sine(hz * 2.002, t) * np.exp(-t * 4)
        overtones += 0.13 * sine(hz * 3.01, t) * np.exp(-t * 6)
        return (fundamentals + overtones) * envelope(t, 0.011, 0.77)
    if instrument == "reed":
        vibrato = t + (1 - np.cos(2 * np.pi * 4.1 * t)) * 0.00014
        body = sine(hz, vibrato) + 0.28 * sine(hz * 2, vibrato) + 0.12 * sine(hz * 3, vibrato)
        return body * envelope(t, 0.23, 3.3, 0.62)
    if instrument == "wood":
        body = fundamentals + 0.17 * sine(hz * 3.91, t) * np.exp(-t * 10)
        return body * envelope(t, 0.004, 0.39)
    vibrato = t + np.sin(2 * np.pi * 3.2 * t) * 0.00018
    body = 0.6 * (sine(hz, vibrato) + sine(hz * 0.998, t)) + 0.13 * sine(2 * hz, t)
    return body * envelope(t, 0.43, 4.1, 0.72)


def layer(target, phrase, start, level=1.0):
    offset = round(start * RATE)
    size = min(len(target) - offset, len(phrase))
    target[offset:offset + size] += phrase[:size] * level


def write(name, samples, peak):
    scaled = samples * (peak / max(np.max(np.abs(samples)), 0.001))
    with wave.open(str(OUT / f"{name}.wav"), "wb") as handle:
        handle.setnchannels(1 if scaled.ndim == 1 else scaled.shape[1])
        handle.setsampwidth(2)
        handle.setframerate(RATE)
        handle.writeframes(np.round(scaled * 32767).astype("<i2").tobytes())


def score(name, tempo, meter, chords, melody, lead, bass):
    beat = 60 / tempo
    section = meter * beat
    length = len(chords) * section
    dry = np.zeros(len(time(length)))
    for index, chord in enumerate(chords):
        start = index * section
        for n, pitch in enumerate(chord):
            layer(dry, voice(pitch, section + 0.3, bass), start + 0.071 * n, 0.13 - 0.014 * n)
        for offset, pitch, length_beats in melody[index]:
            layer(dry, voice(pitch, length_beats * beat, lead), start + offset * beat, 0.27)
    wet = np.copy(dry)
    for delay, level in ((0.087, 0.13), (0.167, 0.08), (0.233, 0.04), (0.347, 0.02)):
        layer(wet, dry, delay, level)
    wet *= np.clip(time(length) / 0.1, 0, 1) * np.clip((length - time(length)) / 0.85, 0, 1)
    write(name, wet, 0.48)


def noise(t, width=5):
    raw = RANDOM.normal(0, 1, len(t))
    return np.convolve(raw, np.ones(width) / width, mode="same")


def foley():
    t = time(0.46)
    rustle = noise(t, 4) * (0.58 + 0.42 * sine(11, t)) * envelope(t, .06, .27)
    rustle += 0.3 * noise(t, 17) * envelope(t, .012, .32)
    write("paper", rustle, 0.29)

    t = time(1.75)
    claps = np.zeros(len(t))
    for onset in (0.01, 0.23, 0.44, 0.65, 0.83, 1.04, 1.24, 1.46):
        tap = time(.21)
        strike = (noise(tap, 3) + .44 * sine(620 + RANDOM.integers(-30, 60), tap)) * envelope(tap, .003, .023, .03)
        layer(claps, strike, onset, 0.84 + RANDOM.uniform(-.14, .12))
        layer(claps, strike, onset + .052, .18)
    write("applause", claps, 0.68)

    t = time(3.8)
    mass = 0.7 * noise(t, 95) + .22 * sine(63 - 3.5 * t, t) + .07 * sine(113 - 5.1 * t, t)
    wheels = .25 * noise(t, 8) * (0.5 + .5 * sine(7 + .6 * t, t)) ** 4
    write("train", (mass + wheels) * envelope(t, .51, 1.65, .8), .43)

    t = time(.7)
    scratch = noise(t, 4) * np.clip(sine(4.7, t), 0, 1) * envelope(t, .023, .44)
    write("pencil", scratch, .27)

    t = time(.32)
    step = (noise(t, 42) + .12 * sine(75, t)) * envelope(t, .018, .07)
    write("step", step, .30)

    t = time(.65)
    ticks = np.zeros(len(t))
    for i in range(7):
        click = time(.07)
        layer(ticks, (sine(1450 - 61 * i, click) + .6 * noise(click, 4)) * envelope(click, .002, .013, .025), i * .074)
    write("dial", ticks, .34)

    t = time(1.29)
    ring = (sine(426, t) + .69 * sine(465, t)) * np.clip(sine(1.96, t) * 2, 0, 1) * envelope(t, .012, 1.7)
    write("ring-left", np.column_stack((ring, .29 * ring)), .36)

    for name, tones, seconds in (("connect", (711, 918), .34), ("hangup", (331, 297), .26), ("shutter", (1170, 821), .23)):
        t = time(seconds)
        click = np.zeros(len(t))
        for i, hz in enumerate(tones):
            actuation = time(.15)
            transient = (sine(hz, actuation) + noise(actuation, 6)) * envelope(actuation, .002, .027, .044)
            layer(click, transient, .012 + i * .061, 1 - .2 * i)
        write(name, click, .36)

    t = time(.67)
    knocks = np.zeros(len(t))
    for index, onset in enumerate((0.015, .16, .33)):
        tap = time(.29)
        grain = (.6 * sine(118 + index * 9, tap) + noise(tap, 15)) * envelope(tap, .004, .044, .067)
        layer(knocks, grain, onset, .82 + .06 * index)
    write("knock", knocks, .48)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    score("audience", 74, 4,
          [(50, 57, 64, 66), (47, 54, 61, 62), (43, 55, 59, 66), (45, 52, 59, 64),
           (50, 57, 62, 66), (43, 55, 62, 64)],
          [[(.45, 69, 1.3), (2, 74, 1.7)], [(0, 73, 1.4), (1.75, 66, 1.95)],
           [(.5, 67, 1.6), (2.2, 74, 1.1)], [(1, 71, 1.8), (3, 69, .8)],
           [(0, 66, 1.4), (1.75, 69, 1.2), (3, 76, 1.2)], [(0, 74, 2.8)]], "felt", "bow")
    score("phrase", 60, 3,
          [(48, 55, 62, 64), (45, 52, 59, 60), (41, 53, 55, 57), (43, 50, 57, 62),
           (48, 55, 60, 64), (41, 53, 57, 64), (43, 55, 62, 65), (48, 55, 60, 62)],
          [[(.3, 64, .76), (1.15, 67, .78), (2, 69, .93)], [(0, 67, 1.5), (1.8, 64, 1.15)],
           [(0, 62, 1.05), (1.3, 64, 1.55)], [(.4, 59, 1.8)],
           [(.3, 64, .76), (1.15, 67, .78), (2, 72, .93)], [(0, 69, 1.3), (1.4, 67, 1.4)],
           [(0, 65, .9), (1.1, 62, .78), (2, 59, .95)], [(0, 60, 1.8)]], "reed", "felt")
    score("height", 88, 5,
          [(45, 52, 57, 59), (41, 48, 52, 57), (48, 55, 62, 64), (43, 50, 55, 57), (45, 52, 60, 64), (41, 48, 55, 59)],
          [[(0, 64, .8), (1, 69, 1.1), (2.75, 71, 1.2)], [(.3, 69, .85), (1.4, 64, .9), (3, 60, 1.45)],
           [(0, 67, 1), (1.48, 72, .8), (3, 76, 1.2)], [(0, 74, .8), (1.25, 71, .9), (3.75, 67, .9)],
           [(0, 64, .8), (1, 69, .8), (2.75, 72, 1.2)], [(0, 71, 1.1), (1.75, 69, 2.2)]], "wood", "bow")
    score("parallel", 68, 4,
          [(47, 54, 57, 62), (43, 50, 54, 57), (50, 57, 64, 66), (45, 52, 57, 64), (47, 54, 62, 66), (43, 50, 57, 62)],
          [[(0, 66, 2.5), (2, 62, 1.8)], [(.45, 64, 1.9), (2.2, 59, 1.45)],
           [(0, 69, 2.8), (2.15, 66, 1.8)], [(0, 64, 1.8), (2.1, 61, 1.8)],
           [(.4, 66, 2.3), (2, 74, 2.2)], [(0, 69, 2.8), (1.6, 62, 1.9)]], "bow", "reed")
    foley()
