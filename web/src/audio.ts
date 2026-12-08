// No licensed music or effects are shipped. The bus keeps the cue points and stays silent.
export const AUDIO_KINDS = ["bed", "ambience", "transition", "clue", "choice", "ending"] as const;
export type AudioKind = (typeof AUDIO_KINDS)[number];

export type AudioSettings = { mute: boolean; volume: number };

export function createAudio() {
  let ctx: AudioContext | null = null;
  let settings: AudioSettings = { mute: true, volume: 0.4 };
  const played: AudioKind[] = [];

  function ensure() {
    if (!ctx) ctx = new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  }

  return {
    kinds: AUDIO_KINDS,
    assets: [] as string[],
    configure(next: AudioSettings) { settings = next; },
    play(kind: AudioKind) {
      played.push(kind);
      if (settings.mute || settings.volume <= 0) return;
      const context = ensure();
      const gain = context.createGain();
      gain.gain.value = 0;
      gain.connect(context.destination);
    },
    recent() { return played.slice(-8); },
  };
}

export function kindFor(presented: { kind?: string } | null, phase: string): AudioKind {
  if (presented?.kind === "title" || phase === "ended") return "ending";
  if (presented?.kind === "clue") return "clue";
  if (presented?.kind === "choice") return "choice";
  if (presented?.kind === "cue") return "transition";
  if (presented?.kind === "credits") return "ending";
  return "ambience";
}
