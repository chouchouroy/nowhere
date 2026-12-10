import data from "./direction-data.json";
import type { Entry } from "./catalog";

export const ASSETS = {
  title: "title", library: "library", yard: "yard", gym: "gym", alley: "alley",
  warehouse: "warehouse", booth: "booth", print: "print", office: "office",
  home: "011/home", school: "011/school", station: "011/station",
  earlyRoom: "011/period-early", cassetteRoom: "011/period-late", recentRoom: "011/period-recent",
  lowHome: "011/low", phoneStreet: "011/phone-left", phoneRoom: "011/phone-right",
  pool: "011/pool", kitchen: "011/kitchen", store: "011/store", foyer: "011/foyer",
} as const;
export type Asset = keyof typeof ASSETS;
export type Sound = "title" | "room" | "rain" | "air" | "machinery" | "radio" | "silence" | "final";
export type Role = "clerk" | "guest" | "witness" | "porter";
export type Score = "audience" | "phrase" | "height" | "parallel";
export type Foley = "paper" | "applause" | "train" | "step" | "pencil" | "dial" | "ring-left" | "connect" | "hangup" | "shutter" | "knock";
export type Direction = {
  asset: Asset;
  place?: string;
  time?: string;
  season?: "spring" | "summer" | "autumn" | "winter";
  weather?: "rain" | "clear" | "snow";
  light?: "window" | "fluorescent" | "practical";
  tone: "still" | "rain" | "night" | "plum" | "warm" | "bright";
  camera?: "wide" | "close" | "adult" | "child";
  cut?: "dissolve" | "black" | "hard";
  effect?: "dust" | "haze";
  sound: Sound;
  cast?: Role[] | "off";
  scope?: "hold" | "beat";
  score?: Score | "off";
  foley?: Foley;
  framing?: "open" | "paper" | "eyes" | "marks" | "mark" | "mark-high" | "black";
  parallel?: "waiting" | "split" | "left" | "right" | "joined" | "off";
  leftAsset?: Asset;
  rightAsset?: Asset;
  roomAsset?: Asset;
  returnRoom?: boolean;
};
type BeatCue = {
  phase: string;
  variant: string;
  kind: string;
  line: string;
  hold?: boolean;
  direction: Partial<Direction>;
};
type StoryDirection = {
  default: Partial<Direction>;
  scenes: Record<string, Partial<Direction>>;
  cast?: Record<string, Role>;
  cues?: BeatCue[];
};
const authored = data as Record<string, StoryDirection>;
export const titleDirection: Direction = { asset: "foyer", tone: "still", sound: "title" };
const finalDirection: Direction = { asset: "title", tone: "still", light: "window", sound: "final", cut: "black" };

export function assetUrl(asset: Asset) {
  return `${import.meta.env.BASE_URL}art/${ASSETS[asset]}.webp`;
}

type BeatAddress = { kind: string; scene?: string | null; text?: string };
type View = { phase: string; slot: string | null; presented: BeatAddress | null; log?: BeatAddress[] };
type Piece = { variant?: string };

function station(entry: Entry): Partial<Direction> {
  if (entry.story.id !== "MS07") return {};
  return entry.pkg.chapters.some(chapter => chapter.beats?.[0]?.variant === "shift.open.library")
    ? { asset: "library", sound: "room" } : {};
}

export function chapterDirection(entry: Entry, slot: string): Direction {
  return directionFor(entry, { phase: "chapter", slot, presented: null });
}

export function directionFor(entry: Entry, view: View): Direction {
  const story = authored[entry.story.id];
  const motif = story?.default.score;
  if (view.phase === "ended") return motif ? { ...finalDirection, sound: "silence" } : finalDirection;
  if (view.presented?.kind === "title") return motif ? { ...finalDirection, asset: "foyer", sound: "room", score: motif } : finalDirection;
  if (view.phase === "map") return { ...titleDirection, sound: "room" };
  const pieces: Piece[] = view.phase === "chapter"
    ? entry.pkg.chapters.find(chapter => chapter.slot === view.slot)?.beats as Piece[] ?? []
    : entry.pkg.frame?.[view.phase] as Piece[] ?? [];
  const position = pieces.findIndex(piece => piece.variant === view.presented?.scene);
  const prefix = pieces.slice(0, Math.max(0, position) + 1);
  let direction: Direction = { asset: "title", tone: "still", sound: "room", ...story?.default };
  if (view.phase === "hidden" || view.phase === "finale") direction = { ...direction, ...station(entry) };
  for (const [index, piece] of prefix.entries()) {
    const cue = story?.scenes[piece.variant ?? ""];
    if (!cue || (cue.scope === "beat" && index !== prefix.length - 1)) continue;
    direction = { ...direction, ...cue };
  }

  const current = view.presented;
  if (direction.returnRoom && direction.roomAsset) direction.asset = direction.roomAsset;
  if (direction.camera === "child" && direction.asset === "home") direction.asset = "lowHome";
  if (!current) return direction;
  if (current.kind === "credits" && motif) return { ...direction, sound: "room", score: motif };
  if (story?.cues) {
    const set = story.cues.filter(cue => cue.phase === view.phase && cue.variant === current.scene);
    const log = view.log ?? [current];
    let start = log.length - 1;
    while (start > 0 && log[start - 1].scene === current.scene) start--;
    for (let i = start; i < log.length; i++) {
      const beat = log[i];
      for (const cue of set) {
        if (beat.kind !== cue.kind || beat.text !== cue.line) continue;
        if (i === log.length - 1) direction = { ...direction, ...cue.direction };
        else if (cue.hold) {
          const { foley: _oneShot, ...hold } = cue.direction;
          direction = { ...direction, ...hold };
        }
      }
    }
  }
  if (current.kind === "record") return { ...direction, sound: "silence", score: "off", foley: undefined };
  return direction;
}

export function roleFor(entry: Entry, speaker: string | undefined) {
  return speaker ? authored[entry.story.id]?.cast?.[speaker] : undefined;
}
