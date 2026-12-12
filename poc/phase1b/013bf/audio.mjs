const FILES = ["home", "studio", "hall", "park", "memory", "imagined", "ending",
  "shutter", "studio-shutter", "paper", "bell"];
const AudioContextClass = globalThis.AudioContext || globalThis.webkitAudioContext;

export class Score {
  enabled = false;
  volume = .72;
  buffers = new Map();
  voices = new Map();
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
    this.enabled = true;
    try {
      const pending = this.prime();
      if (this.buffers.size !== FILES.length) this.status = "loading";
      await pending;
      if (this.context.state !== "running") {
        this.status = "blocked";
        return;
      }
      const missing = FILES.filter(name => !this.buffers.has(name));
      if (missing.length === 0) {
        this.status = "ready";
        return;
      }
      this.status = "loading";
      this.loading ??= this.fetch(missing);
      await this.loading;
      this.status = this.buffers.size === FILES.length ? "ready" : "partial";
    } catch {
      this.status = "blocked";
    }
  }

  async fetch(names) {
    try {
      await Promise.allSettled(names.map(async name => {
        const response = await fetch(`assets/audio/${name}.wav`);
        if (!response.ok) throw new Error(`Missing audio: ${name}`);
        const copy = (await response.arrayBuffer()).slice(0);
        this.buffers.set(name, await this.context.decodeAudioData(copy));
      }));
    } finally {
      this.loading = null;
    }
  }

  disable() {
    this.enabled = false;
    this.sync([]);
  }

  setVolume(value) {
    this.volume = value;
    if (!this.context || !this.master) return;
    this.master.gain.setTargetAtTime(value, this.context.currentTime, .02);
  }

  sync(wanted) {
    if (!this.enabled || this.context?.state !== "running") wanted = [];
    for (const [id, voice] of this.voices) {
      if (wanted.some(cue => cue.id === id)) continue;
      voice.stop();
      this.voices.delete(id);
    }
    for (const { id, name, at, loop = false, gain = 1 } of wanted) {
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
      this.voices.set(id, { stop: () => { if (!ended) source.stop(); } });
    }
  }
}
