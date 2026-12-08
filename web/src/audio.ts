import type { Sound } from "./direction";
import type { Settings } from "./save";

const beds: Record<Exclude<Sound, "silence">, { notes: number[]; noise: number; cutoff: number }> = {
  title: { notes: [110, 164.81, 220, 329.63], noise: 0.012, cutoff: 440 },
  room: { notes: [98, 146.83], noise: 0.016, cutoff: 350 },
  rain: { notes: [130.81, 196], noise: 0.085, cutoff: 1200 },
  air: { notes: [146.83, 220, 293.66], noise: 0.033, cutoff: 510 },
  machinery: { notes: [57, 114.08], noise: 0.045, cutoff: 260 },
  radio: { notes: [82.41, 123.47, 246.94], noise: 0.026, cutoff: 910 },
  final: { notes: [110, 164.81, 277.18, 329.63], noise: 0.009, cutoff: 380 },
};

export function createAudio() {
  let context: AudioContext | undefined;
  let output: GainNode | undefined;
  let noise: AudioBuffer | undefined;
  let current: { gain: GainNode; sources: AudioScheduledSourceNode[] } | undefined;
  let desired: Sound = "title";
  let active: Sound = "silence";
  let settings: Pick<Settings, "mute" | "volume"> = { mute: true, volume: 0.4 };

  function configure(next: typeof settings) {
    settings = next;
    sync();
  }

  function unlock() {
    if (settings.mute) return;
    try {
      if (!context) {
        context = new AudioContext();
        output = context.createGain();
        output.gain.value = 0;
        output.connect(context.destination);
      }
      if (context.state !== "running") void context.resume().then(sync).catch(() => {});
      else sync();
    } catch {
      // The story remains playable when the browser has no audio output.
    }
  }

  function sync() {
    if (!context || !output) return;
    const ctx = context;
    const now = ctx.currentTime;
    const on = !settings.mute && !document.hidden;
    output.gain.setTargetAtTime(on ? settings.volume * 0.48 : 0, now, 0.05);
    const target = on ? desired : "silence";
    if (active === target) return;
    active = target;
    const fade = target === "silence" ? 0.08 : 0.34;
    if (current) {
      current.gain.gain.setTargetAtTime(0, now, fade);
      for (const source of current.sources) source.stop(now + fade * 6);
      current = undefined;
    }
    if (target === "silence") return;

    const bed = beds[target];
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(output);
    gain.gain.setTargetAtTime(1, now, 0.6);
    const sources: AudioScheduledSourceNode[] = [];
    bed.notes.forEach((frequency, index) => {
      const voice = ctx.createOscillator();
      const voiceGain = ctx.createGain();
      voice.type = "sine";
      voice.frequency.value = frequency;
      voiceGain.gain.value = 0.055 / (index + 1);
      const breath = ctx.createOscillator();
      const depth = ctx.createGain();
      breath.frequency.value = 0.085 + index * 0.041;
      depth.gain.value = voiceGain.gain.value * 0.58;
      breath.connect(depth).connect(voiceGain.gain);
      voice.connect(voiceGain).connect(gain);
      voice.start(now);
      breath.start(now);
      sources.push(voice, breath);
    });
    if (!noise) {
      noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
      const buffer = noise.getChannelData(0);
      for (let index = 0; index < buffer.length; index++) buffer[index] = Math.random() * 2 - 1;
    }
    const texture = ctx.createBufferSource();
    texture.buffer = noise;
    texture.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = bed.cutoff;
    const textureGain = ctx.createGain();
    textureGain.gain.value = bed.noise;
    texture.connect(filter).connect(textureGain).connect(gain);
    texture.start(now);
    sources.push(texture);
    let live = sources.length;
    for (const source of sources) source.onended = () => { if (--live === 0) gain.disconnect(); };
    current = { gain, sources };
  }

  function cue(sound: Sound) {
    desired = sound;
    sync();
  }

  function accent(kind: "choice" | "transition" | "final") {
    if (!context || !output || context.state !== "running" || settings.mute || document.hidden) return;
    const notes = kind === "final" ? [220, 277.18, 329.63, 440] : kind === "choice" ? [392, 523.25] : [146.83];
    const duration = kind === "final" ? 2.3 : 0.42;
    notes.forEach((note, index) => {
      const start = context!.currentTime + index * (kind === "final" ? 0.18 : 0.045);
      const voice = context!.createOscillator();
      const envelope = context!.createGain();
      voice.frequency.value = note;
      envelope.gain.setValueAtTime(0.0001, start);
      envelope.gain.exponentialRampToValueAtTime(kind === "final" ? 0.07 : 0.075, start + 0.035);
      envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      voice.connect(envelope).connect(output!);
      voice.start(start);
      voice.stop(start + duration + 0.03);
      voice.onended = () => envelope.disconnect();
    });
  }

  return { configure, unlock, cue, accent, sync };
}
