"""Original score and foley for the 013-B slice. Python + NumPy; no samples."""
from pathlib import Path
import wave

import numpy as np

RATE = 24000
OUT = Path(__file__).resolve().parents[1] / "slice/assets/audio"
RNG = np.random.default_rng(1326)
TAU = np.pi * 2


def hz(midi):
    return 440 * 2 ** ((midi - 69) / 12)


def time(seconds):
    return np.arange(round(seconds * RATE)) / RATE


def band(t, low, high):
    signal = RNG.normal(size=len(t))
    f = np.fft.rfftfreq(len(t), 1 / RATE)
    window = (1 - np.exp(-(f / low)**3)) * np.exp(-(f / high)**3)
    signal = np.fft.irfft(np.fft.rfft(signal) * window, len(t))
    return signal / max(np.std(signal), .001)


def piano(note, velocity):
    t = time(4.5)
    f = hz(note)
    y = np.zeros_like(t)
    brightness = .62 + .38 * velocity
    for k, weight in enumerate([1, .41, .18, .092, .05, .027, .015, .009, .004], 1):
        pitch = TAU * f * k * (1 + .00014 * k * k)
        tail = np.exp(-t * (.57 + k * .36 + max(0, note - 61) * .014))
        y += (np.sin(pitch * t + .13 * k) + .29 * np.sin(.9979 * pitch * t + .28 * k)
              + .12 * np.sin(1.0021 * pitch * t + .49 * k)) * tail * weight * brightness**(k-1)
    y *= 1 - np.exp(-t * 180)
    y += .044 * band(t, 180, 1600) * (1 - np.exp(-t * 410)) * np.exp(-t * 60)
    y *= np.clip((4.5-t) * 3, 0, 1)
    return y * velocity * .40


def strings(note, length, humming=False):
    t = time(length)
    f = hz(note)
    sum_ = np.zeros_like(t)
    for detune, volume, shift in [(1, 1, .0), (1.0026, .29, .6), (.9971, .28, 1.7)]:
        angle = TAU * f * detune * t + (.17 if humming else .26)*np.sin(TAU*(4.6+shift/4)*t+shift)
        if humming:
            wavelet = .67*np.sin(angle) + .21*np.sin(angle*2) + .070*np.sin(angle*3) + .018*np.sin(angle*5)
        else:
            wavelet = sum(np.sin(angle*k+shift*k)*weight for k, weight in enumerate([.74,.34,.25,.13,.09,.04,.04], 1))
        sum_ += wavelet * volume
    a = min(.38, length * .53) if humming else min(.62, length * .32)
    r = min(.32, length * .43) if humming else min(.75, length * .42)
    return sum_ * np.sin(np.clip(t/a, 0, 1)*np.pi/2)**2 \
        * np.sin(np.clip((length-t)/r, 0, 1)*np.pi/2)**2 * (.87 + .13*np.sin(3*t))


def put(mix, wavelet, at, volume=1, pan=0):
    i = round(at * RATE)
    if i >= len(mix):
        return
    if mix.ndim == 1:
        mix[i:i+len(wavelet)] += wavelet[:len(mix)-i] * volume
    else:
        gain = np.sqrt([(1-pan)/2, (1+pan)/2]) * volume
        mix[i:i+len(wavelet)] += wavelet[:len(mix)-i, None] * gain


def room(mix, amount):
    result = mix.copy()
    for seconds, gain, cross in [(.043,.19,False),(.091,.24,True),(.137,.12,False),(.203,.17,True),
                                 (.293,.12,True),(.409,.08,False),(.583,.052,True),(.829,.028,False)]:
        n = round(seconds * RATE)
        if n < len(mix):
            delayed = mix[:-n, ::-1] if cross else mix[:-n]
            result[n:] += delayed * (gain * amount)
    return result


def save(name, mix, peak, fade=.2):
    n = min(len(mix), round(RATE * fade))
    ramp = np.sin(np.linspace(0, np.pi / 2, n)) ** 2
    mix[-n:] *= ramp[::-1, None] if mix.ndim > 1 else ramp[::-1]
    h = min(n, 96)
    start = np.linspace(0, 1, h)
    mix[:h] *= start[:, None] if mix.ndim > 1 else start
    mix *= peak / max(np.abs(mix).max(), .0001)
    samples = (mix * 32767).round().astype("<i2")
    with wave.open(str(OUT / f"{name}.wav"), "wb") as file:
        file.setparams((1 if mix.ndim == 1 else 2, 2, RATE, 0, "NONE", "not compressed"))
        file.writeframes(samples.tobytes())


def arrangement(name, length, bar, chords, lines, *, pad, peak, loop=False, bed_entry=0):
    mix = np.zeros((round(length * RATE), 2))
    for i, chord in enumerate(chords):
        root, fifth, tenor, alto, color = chord
        start = i * bar + bed_entry
        swell = line_gain = min(.97, .68 + i*.027)
        progression = [(0,root,.24,-.36),(.21,fifth,.17,-.27),(.40,tenor,.20,-.13),
                       (1.05,alto,.13,.14),(1.63,color,.117,.24),(2.21,tenor,.10,-.11)]
        for beat, note, velocity, pan in progression:
            put(mix, piano(note, velocity * line_gain), start + bar * beat / 3, pan=pan)
        if pad:
            for note, pan, gain in [(tenor,-.49,.6), (alto,.47,1), (color,.17,.81)]:
                put(mix, strings(note, bar + .39), start + .10, pad * swell * gain, pan)
    for beat, note, velocity in lines:
        put(mix, piano(note, velocity), bar * beat / 3, pan=(note-66)*.015)
    if name == "ending":
        # A low counterline enters only after the picture becomes real; no loop.
        for where, note, length in [(14.2,59,3.8),(17.12,57,3.2),(20.0,55,3.1),(23,54,3.2),
                                    (26.1,52,3.5),(29.2,55,3.4),(32.4,57,3.1),(35.2,55,4.0)]:
            put(mix, strings(note, length), where, .042, -.18)
    save(name, room(mix, .77 if name == "studio" else 1.0), peak, 1.7 if loop else 1.25)


def score():
    G=(43,50,59,62,69); C=(48,55,59,64,67); Em=(40,47,55,59,66)
    Am=(45,52,55,60,67); D=(38,50,54,60,64); B=(47,54,57,62,67)
    Dsus=(38,50,55,60,69); Cg=(43,48,55,60,64); E=(40,52,55,59,67)
    arrangement("home", 29, 3.6, [C,B,Am,Dsus,G,B,C,Dsus],
                [(2,71,.29),(3.1,69,.20),(6,64,.28),(7.7,66,.21),(9,67,.29),
                 (12.2,74,.24),(15,71,.20),(17,69,.29),(19,64,.26),(22,66,.21)],
                pad=.010, peak=.44, loop=True)
    arrangement("studio", 25, 2.98, [G,C,B,Am,C,D,G,C],
                [(0.8,71,.24),(1.5,74,.21),(3.45,72,.25),(5.5,76,.26),(6.1,74,.32),(7.6,71,.22),
                 (8.25,69,.18),(9.5,72,.25),(10.18,67,.21),(13,71,.20),(14.6,72,.20),
                 (15.7,69,.23),(16.4,66,.26),(18,67,.34),(19.6,74,.26),(21,72,.19)],
                pad=.004, peak=.44, loop=True)
    arrangement("hall", 20, 3.1, [Em,C,G,B,Am,Dsus],
                [(2.4,71,.21),(3.1,72,.31),(5.6,76,.21),(6.5,74,.29),(9,71,.31),(10.15,69,.22),
                 (12,67,.29),(13.5,64,.20),(15.1,69,.28),(16.7,67,.23)],
                pad=.017, peak=.45, loop=True)
    # One unaccompanied phrase. Bass and pads bloom after the photograph
    # becomes real; the high answer descends to an unhurried final G.
    arrangement("ending", 36, 3.1, [C,B,Am,Dsus,Em,C,G,D,Cg,G],
                [(0,67,.43),(.91,64,.38),(2.94,69,.42),(3.91,67,.38),
                 (6.2,71,.41),(7.16,74,.34),(8.44,72,.32),(9.04,69,.42),(10.77,66,.29),
                 (12,67,.45),(13.1,64,.40),(14.4,76,.44),(15,74,.47),(16.09,71,.37),(17,72,.36),
                 (18.2,79,.46),(19.12,76,.41),(20.9,81,.47),(22.1,79,.43),
                 (24.1,74,.31),(25.2,71,.33),(26.42,72,.32),(27.3,76,.35),
                 (29.7,69,.31),(30.75,67,.35),(33.7,67,.38)],
                pad=.03, peak=.73, bed_entry=4.75)
    for name, octave, pan, gain in [("memory",0,-.07,1), ("imagined",12,.13,.64)]:
        mix = np.zeros((round(3.2 * RATE),2))
        for onset, note, duration in [(0,67,.69),(.64,64,.68),(1.47,69,.61),(2.02,67,.78)]:
            put(mix, strings(note+octave, duration, humming=True), onset, .16*gain, pan)
            if octave:
                put(mix, piano(note+octave, .18), onset+.043, .24, .24)
        save(name, room(mix, 1.3), .28*gain, .32)


def foley():
    for name, heavy in [("shutter", False), ("studio-shutter", True)]:
        t = time(.42)
        y = np.zeros_like(t)
        for at, vol, decay in [(0,.75,119 if heavy else 180),(.027,.47,95),(.103 if heavy else .069,.38,120)]:
            u = np.maximum(0, t-at)
            y += band(t, 190 if heavy else 550, 3900)*vol*(1-np.exp(-u*2300))*np.exp(-u*decay)
        y += .34*np.sin(TAU*(155 if heavy else 515)*t)*np.exp(-62*t)*(1-np.exp(-900*t))
        save(name, y, .40 if heavy else .36, .12)
    t = time(.66)
    y = band(t, 190, 3300) * (np.exp(-((t-.155)/.08)**2)*.7+np.exp(-((t-.32)/.091)**2)*.37)
    y *= .61 + .39*np.sin(TAU*(17*t+22*t*t))**2
    save("paper", y, .21, .16)
    t = time(1.18)
    y = sum(volume*np.sin(TAU*f*t)*np.exp(-t*d) for f,volume,d in [(674,1,7),(1347,.51,10),(1749,.17,14),(1095,.28,8)])
    y += .55*np.roll(y, round(.127*RATE))
    save("bell", y, .24, .2)
    t = time(13)
    n = band(t, 80, 660)
    y = .20*n*(.72+.28*np.sin(TAU*.34*t)) + .065*band(t, 490, 2600)
    for at,f in [(1.4,1930),(1.81,2170),(2.18,2010),(7.32,1720),(7.62,1880),(10.9,2140)]:
        u = time(.24)
        bird = np.sin(TAU*(f*u+4100*u*u+12*np.sin(10*u)))*np.sin(np.pi*u/.24)**3
        put(y, bird, at, .22)
    save("park", y, .13, 1.5)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    score()
    foley()
