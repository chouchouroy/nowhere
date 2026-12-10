import type { Foley, Score, Sound } from "./direction";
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
  let desiredScore: Score | undefined;
  let activeScore: Score | undefined;
  let scoreVoice: { source: AudioBufferSourceNode; gain: GainNode } | undefined;
  let foleyVoice: { source: AudioBufferSourceNode; gain: GainNode } | undefined;
  let foleyRequest = 0;
  const samples = new Map<string, Promise<AudioBuffer | null>>();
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
    syncScore(on && desired !== "silence" ? desiredScore : undefined);
    if (!on) clearFoley();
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
      voiceGain.gain.value = (desiredScore ? 0.016 : 0.055) / (index + 1);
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

  function sample(name: string) {
    const ctx = context!;
    if (!samples.has(name)) {
      const request = fetch(`${import.meta.env.BASE_URL}audio/011/${name}.wav`)
        .then(response => {
          if (!response.ok) throw new Error("Missing audio");
          return response.arrayBuffer();
        })
        .then(bytes => ctx.decodeAudioData(bytes))
        .catch(() => {
          samples.delete(name);
          return null;
        });
      samples.set(name, request);
    }
    return samples.get(name)!;
  }

  function voice(buffer: AudioBuffer, level: number, fade: number, loop: boolean) {
    const ctx = context!;
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffer;
    source.loop = loop;
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(level, ctx.currentTime + fade);
    source.connect(gain).connect(output!);
    source.onended = () => { source.disconnect(); gain.disconnect(); };
    source.start();
    return { source, gain };
  }

  function fadeOut(playing: { source: AudioBufferSourceNode; gain: GainNode }, duration: number) {
    const now = context!.currentTime;
    playing.gain.gain.cancelScheduledValues(now);
    playing.gain.gain.setTargetAtTime(0, now, duration / 4);
    playing.source.stop(now + duration);
  }

  function syncScore(target: Score | undefined) {
    if (target === activeScore) return;
    activeScore = target;
    if (scoreVoice) fadeOut(scoreVoice, target ? 0.75 : 0.18);
    scoreVoice = undefined;
    if (!target) return;
    void sample(target).then(buffer => {
      if (buffer && activeScore === target && !scoreVoice) scoreVoice = voice(buffer, 0.72, 0.65, true);
    });
  }

  function cue(sound: Sound, score?: Score | "off") {
    desired = sound;
    desiredScore = score === "off" ? undefined : score;
    sync();
  }

  function clearFoley() {
    foleyRequest++;
    if (foleyVoice) fadeOut(foleyVoice, 0.06);
    foleyVoice = undefined;
  }

  function foley(kind: Foley) {
    if (!context || !output || settings.mute || document.hidden) return;
    clearFoley();
    const request = foleyRequest;
    void sample(kind).then(buffer => {
      if (!buffer || request !== foleyRequest || settings.mute || document.hidden || context?.state !== "running") return;
      foleyVoice = voice(buffer, 0.86, 0.005, false);
    });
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

  return { configure, unlock, cue, accent, sync, foley, clearFoley };
}
