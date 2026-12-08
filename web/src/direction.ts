import data from "./direction-data.json";
import { moodFrom } from "./mood";
import type { Entry } from "./catalog";

export const ASSETS = {
  title: "title", library: "library", yard: "yard", gym: "gym", alley: "alley",
  warehouse: "warehouse", booth: "booth", print: "print", office: "office",
} as const;
export type Asset = keyof typeof ASSETS;
export type Sound = "title" | "room" | "rain" | "air" | "machinery" | "radio" | "silence" | "final";
export type Role = "clerk" | "guest" | "witness" | "porter";
export type Direction = {
  asset: Asset;
  place?: string;
  time?: string;
  season?: "spring" | "summer" | "autumn" | "winter";
  weather?: "rain" | "clear" | "snow";
  light?: "window" | "fluorescent" | "practical";
  tone: "still" | "rain" | "night" | "plum" | "warm" | "bright";
  camera?: "wide" | "close";
  cut?: "dissolve" | "black" | "hard";
  effect?: "dust" | "haze";
  sound: Sound;
  cast?: Role[] | "off";
  scope?: "hold" | "beat";
};
type StoryDirection = {
  default: Partial<Direction>;
  scenes: Record<string, Partial<Direction>>;
  cast?: Record<string, Role>;
};
const authored = data as Record<string, StoryDirection>;
export const titleDirection: Direction = { asset: "title", tone: "still", effect: "haze", sound: "title" };
const finalDirection: Direction = { asset: "title", tone: "still", light: "window", sound: "final", cut: "black" };
const legacyAssets: Record<string, Asset> = {
  rain: "alley", dawn: "warehouse", corridor: "office", classroom: "yard", desk: "office",
};

export function assetUrl(asset: Asset) {
  return `${import.meta.env.BASE_URL}art/${ASSETS[asset]}.webp`;
}

type View = { phase: string; slot: string | null; presented: { kind: string; scene?: string | null } | null };
type Piece = { variant?: string; blocks?: { cue?: string }[] };

function station(entry: Entry): Partial<Direction> {
  if (entry.story.id !== "MS07") return {};
  return entry.pkg.chapters.some(chapter => chapter.beats?.[0]?.variant === "shift.open.library")
    ? { asset: "library", sound: "room" } : {};
}

export function chapterDirection(entry: Entry, slot: string): Direction {
  return directionFor(entry, { phase: "chapter", slot, presented: null });
}

export function directionFor(entry: Entry, view: View): Direction {
  if (view.phase === "ended" || view.presented?.kind === "title") return finalDirection;
  if (view.phase === "map") return { ...titleDirection, sound: "room" };
  const story = authored[entry.story.id];
  const pieces: Piece[] = view.phase === "chapter"
    ? entry.pkg.chapters.find(chapter => chapter.slot === view.slot)?.beats as Piece[] ?? []
    : entry.pkg.frame?.[view.phase] as Piece[] ?? [];
  const position = pieces.findIndex(piece => piece.variant === view.presented?.scene);
  const prefix = pieces.slice(0, Math.max(0, position) + 1);
  let direction: Direction = { ...titleDirection, sound: "room", ...story?.default };
  if (view.phase === "hidden" || view.phase === "finale") direction = { ...direction, ...station(entry) };
  let explicit = Boolean(story?.default.asset);
  for (const [index, piece] of prefix.entries()) {
    const cue = story?.scenes[piece.variant ?? ""];
    if (!cue || (cue.scope === "beat" && index !== prefix.length - 1)) continue;
    direction = { ...direction, ...cue };
    explicit ||= Boolean(cue.asset);
  }
  if (!explicit) {
    const establishingCue = pieces[0]?.blocks?.find(block => block.cue)?.cue ?? "";
    const mood = moodFrom(establishingCue);
    direction.asset = legacyAssets[mood] ?? (Object.hasOwn(ASSETS, mood) ? mood as Asset : "title");
  }
  return direction;
}

export function roleFor(entry: Entry, speaker: string | undefined) {
  return speaker ? authored[entry.story.id]?.cast?.[speaker] : undefined;
}
