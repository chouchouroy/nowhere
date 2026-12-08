import { restore, serialize } from "../../poc/phase1b/005/engine/play.mjs";
import { findEntry, type Entry } from "./catalog";

const SAVE_KEY = "nowhere.play.v1";
const SETTINGS_KEY = "nowhere.settings.v1";

export type Settings = { mute: boolean; volume: number; textScale: number; reduceMotion: boolean };

export const DEFAULT_SETTINGS: Settings = { mute: true, volume: 0.4, textScale: 1, reduceMotion: false };

type SaveFile = {
  entryId: string;
  packageHash: string;
  storyId: string;
  storyVersion: string;
  engineVersion: string;
  savedAt: string;
  session: ReturnType<typeof serialize>;
};

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    return raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : { ...DEFAULT_SETTINGS };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function storeSettings(settings: Settings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export function saveProgress(entry: Entry, session: Parameters<typeof serialize>[0]) {
  const file: SaveFile = {
    entryId: entry.id,
    packageHash: entry.pkg.hash,
    storyId: entry.pkg.storyId,
    storyVersion: entry.pkg.storyVersion,
    engineVersion: entry.pkg.engineVersion,
    savedAt: new Date().toISOString(),
    session: serialize(session),
  };
  localStorage.setItem(SAVE_KEY, JSON.stringify(file));
}

export function readSave(): SaveFile | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    return raw ? JSON.parse(raw) as SaveFile : null;
  } catch {
    return null;
  }
}

export function clearSave() {
  localStorage.removeItem(SAVE_KEY);
}

export function resumeSave(): { ok: true; entry: Entry; session: ReturnType<typeof restore> } | { ok: false; reason: "empty" | "mismatch" | "unknown" } {
  const file = readSave();
  if (!file) return { ok: false, reason: "empty" };
  const entry = findEntry(file.entryId);
  if (!entry) return { ok: false, reason: "unknown" };
  if (file.packageHash !== entry.pkg.hash || file.storyId !== entry.pkg.storyId || file.storyVersion !== entry.pkg.storyVersion || file.engineVersion !== entry.pkg.engineVersion)
    return { ok: false, reason: "mismatch" };
  return { ok: true, entry, session: restore(entry.pkg, entry.story, file.session) };
}
