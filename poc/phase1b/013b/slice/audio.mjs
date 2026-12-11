const FILES = ["home", "studio", "hall", "park", "memory", "imagined", "ending",
  "shutter", "studio-shutter", "paper", "bell"];

export class Score {
  enabled = false;
  volume = .72;
  buffers = new Map();
  voices = new Map();
  status = "off";

  async enable() {
    this.enabled = true;
    try {
      if (!this.context) {
        this.context = new AudioContext();
        this.master = this.context.createGain();
        this.master.connect(this.context.destination);
        this.setVolume(this.volume);
      }
      // Called synchronously on the actual Start/Enable user gesture.
      await this.context.resume();
      this.loading ??= Promise.allSettled(FILES.map(async name => {
        const response = await fetch(`assets/audio/${name}.wav`);
        if (!response.ok) throw new Error(`Missing audio: ${name}`);
        const buffer = await this.context.decodeAudioData(await response.arrayBuffer());
        this.buffers.set(name, buffer);
      })).then(results => {
        this.status = results.some(x => x.status === "rejected") ? "partial" : "ready";
      });
      this.status = this.buffers.size === FILES.length ? "ready" : "loading";
      await this.loading;
      if (this.buffers.size !== FILES.length) this.status = "partial";
    } catch {
      this.status = "blocked";
    }
  }

  disable() {
    this.enabled = false;
    this.sync([]);
  }

  setVolume(value) {
    this.volume = value;
    this.master?.gain.setTargetAtTime(value, this.context.currentTime, .02);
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
