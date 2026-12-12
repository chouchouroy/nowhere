const AudioContextClass = globalThis.AudioContext || globalThis.webkitAudioContext;

export class Score {
  enabled = false;
  volume = .72;
  buffers = new Map();
  voices = new Map();
  pending = new Map();
  wanted = [];
  status = "off";

  // Must run synchronously inside the user gesture, before any await.
  prime() {
    if (!AudioContextClass) throw new Error("AudioContext unavailable");
    if (!this.context || this.context.state === "closed") {
      this.context = new AudioContextClass();
      this.master = this.context.createGain();
      this.master.connect(this.context.destination);
      this.unlocked = false;
      this.setVolume(this.volume);
    }
    const pending = this.context.resume();
    if (!this.unlocked) {
      try {
        const silent = this.context.createBuffer(1, 1, this.context.sampleRate);
        const node = this.context.createBufferSource();
        node.buffer = silent;
        node.connect(this.master);
        node.start(0);
        this.unlocked = true;
      } catch {
        // The next tap retries. A thrown start must not skip resume().
      }
    }
    return pending;
  }

  async enable() {
    try {
      await this.prime();
      this.enabled = this.context.state === "running";
      this.status = this.enabled ? "ready" : "blocked";
    } catch {
      this.enabled = false;
      this.status = "blocked";
    }
    return this.enabled;
  }

  load(name) {
    if (!this.pending.has(name)) {
      this.pending.set(name, (async () => {
        const response = await fetch(`assets/audio/${name}.wav`);
        if (!response.ok) throw new Error(`Missing audio: ${name}`);
        const buffer = await this.context.decodeAudioData(await response.arrayBuffer());
        this.buffers.set(name, buffer);
        return buffer;
      })().finally(() => this.pending.delete(name)));
    }
    return this.pending.get(name);
  }

  disable() {
    this.enabled = false;
    this.sync([]);
  }

  pause() {
    if (this.context?.state === "running") this.context.suspend().catch(() => {});
  }

  async resume() {
    if (!this.enabled || !this.context || this.context.state === "running") return;
    try { await this.context.resume(); }
    catch { this.onError?.(); }
  }

  setVolume(value) {
    this.volume = value;
    if (!this.context || !this.master) return;
    this.master.gain.setTargetAtTime(value, this.context.currentTime, .02);
  }

  sync(wanted) {
    if (!this.enabled || this.context?.state !== "running") wanted = [];
    this.wanted = wanted;
    for (const [id, voice] of this.voices) {
      if (wanted.some(cue => cue.id === id)) continue;
      voice.stop();
      this.voices.delete(id);
    }
    for (const { id, name, at, loop = false, gain = 1 } of wanted) {
      if (!this.buffers.has(name)) {
        this.load(name).then(() => {
          if (this.wanted === wanted) this.sync(wanted);
        }).catch(() => this.onError?.());
        continue;
      }
      const buffer = this.buffers.get(name);
      if (!buffer || this.voices.has(id) || at < 0 || (!loop && at >= buffer.duration)) continue;
      const source = this.context.createBufferSource();
      const level = this.context.createGain();
      source.buffer = buffer;
      source.loop = loop;
      source.connect(level).connect(this.master);
      level.gain.setValueAtTime(0, this.context.currentTime);
      level.gain.linearRampToValueAtTime(gain, this.context.currentTime + .019);
      source.start(0, at % buffer.duration);
      let ended = false;
      source.onended = () => {
        ended = true;
        source.disconnect();
        level.disconnect();
      };
      this.voices.set(id, { stop: () => {
        if (ended) return;
        level.gain.setTargetAtTime(0, this.context.currentTime, .037);
        source.stop(this.context.currentTime + .17);
      } });
    }
  }

  async effect(name) {
    if (!this.enabled || this.context.state !== "running") return;
    const context = this.context;
    const wanted = this.wanted;
    const tones = {
      timer: [[0, 880], [.25, 880], [.5, 880], [.62, 880], [.74, 880]],
      printer: [[0, 85, .62], [.08, 127, .54]],
      message: [[0, 164, .1], [.16, 164, .1]],
      honk: [[0, 170, .22], [.06, 128, .15]],
    }[name];
    if (tones) {
      for (const [offset, pitch, length = .075] of tones) {
        const start = context.currentTime + offset;
        const voice = context.createOscillator();
        const gain = context.createGain();
        voice.type = name === "printer" || name === "honk" ? "triangle" : "sine";
        voice.frequency.value = pitch;
        gain.gain.setValueAtTime(.001, start);
        gain.gain.linearRampToValueAtTime(.1, start + .02);
        gain.gain.exponentialRampToValueAtTime(.001, start + length);
        voice.connect(gain).connect(this.master);
        voice.onended = () => { voice.disconnect(); gain.disconnect(); };
        voice.start(start);
        voice.stop(start + length);
      }
      return;
    }
    try {
      const buffer = this.buffers.get(name) ?? await this.load(name);
      if (!this.enabled || this.wanted !== wanted || context.state !== "running") return;
      const voice = context.createBufferSource();
      voice.buffer = buffer;
      voice.connect(this.master);
      voice.onended = () => voice.disconnect();
      voice.start();
    } catch { this.onError?.(); }
  }
}
