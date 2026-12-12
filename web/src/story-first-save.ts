import { packageGate } from "./privacy";
import {
  cleanupOrphanStoryFirstPhotos,
  commitStoryFirst,
  listPackages,
  readEpoch,
  readPackage,
  readStoryFirstProgress,
} from "./vault";

export const SF_SAVE_KEY = "nowhere.sf.play.v1";

export type StoryFirstSave = {
  packageHash: string;
  sceneId: string;
  savedAt: string;
  tabId: string;
};

function tabId() {
  const key = "nowhere.sf.tab";
  try {
    const existing = sessionStorage.getItem(key);
    if (existing) return existing;
    const next = crypto.randomUUID();
    sessionStorage.setItem(key, next);
    return next;
  } catch {
    return crypto.randomUUID();
  }
}

export function readStoryFirstSave(): { ok: true; value: StoryFirstSave | null } | { ok: false; reason: "access" | "corrupt" } {
  try {
    const raw = localStorage.getItem(SF_SAVE_KEY);
    if (!raw) return { ok: true, value: null };
    const value = JSON.parse(raw) as StoryFirstSave;
    if (!value || typeof value.packageHash !== "string") return { ok: false, reason: "corrupt" };
    return { ok: true, value };
  } catch {
    return { ok: false, reason: "access" };
  }
}

export function writeStoryFirstSave(value: StoryFirstSave) {
  try {
    localStorage.setItem(SF_SAVE_KEY, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function clearStoryFirstSave() {
  try { localStorage.removeItem(SF_SAVE_KEY); return true; }
  catch { return false; }
}

export async function saveStoryFirstAtomic(input: {
  epoch: number;
  hash: string;
  row: unknown;
  photo?: { id: string; blob: Blob; meta: Record<string, unknown> };
  progress?: unknown;
  sceneId?: string;
}) {
  const gateBefore = await packageGate(input.hash);
  if (gateBefore === "retired" || gateBefore === "uncertain") return { ok: false as const, reason: gateBefore };
  const clock = await readEpoch();
  if (!clock.ok) return { ok: false as const, reason: "uncertain" as const };
  if (clock.value !== input.epoch) return { ok: false as const, reason: "stale" as const };
  const written = await commitStoryFirst(input.epoch, {
    hash: input.hash,
    row: input.row,
    photo: input.photo,
    progress: input.progress ?? (input.row as { pkg?: { progress?: unknown } })?.pkg?.progress,
  });
  if (!written.ok) return { ok: false as const, reason: written.reason };
  const stored = writeStoryFirstSave({
    packageHash: input.hash,
    sceneId: input.sceneId ?? "start",
    savedAt: new Date().toISOString(),
    tabId: tabId(),
  });
  if (!stored) return { ok: false as const, reason: "access" as const };
  const gateAfter = await packageGate(input.hash);
  if (gateAfter !== "ok" && gateAfter !== "absent") return { ok: false as const, reason: gateAfter };
  return { ok: true as const, hash: input.hash };
}

export async function loadStoryFirstPackage(hash: string) {
  const gate = await packageGate(hash);
  if (gate !== "ok") return { ok: false as const, reason: gate };
  const row = await readPackage(hash);
  if (!row.ok) return { ok: false as const, reason: "uncertain" as const };
  if (!row.value) return { ok: false as const, reason: "absent" as const };
  const progress = await readStoryFirstProgress(hash);
  return { ok: true as const, row: row.value, progress };
}

export async function resumeStoryFirst() {
  const saved = readStoryFirstSave();
  if (!saved.ok) return { ok: false as const, reason: saved.reason };
  if (!saved.value) return { ok: false as const, reason: "empty" as const };
  return loadStoryFirstPackage(saved.value.packageHash);
}

export async function sweepOrphanDisplays() {
  return cleanupOrphanStoryFirstPhotos();
}

export async function listStoryFirstPackages() {
  const listed = await listPackages();
  if (!listed.ok) return [];
  return listed.value.filter(item => (item as { schemaKind?: string }).schemaKind === "story-first");
}
