import { present, restore, serialize } from "../../poc/phase1b/005/engine/play.mjs";
import { hashOf } from "../../poc/phase1b/005/engine/content.mjs";
import { resumeDecision } from "../../poc/phase1b/005/engine/resume.mjs";
import { localEntry, type Entry } from "./catalog";
import { legacyPackageGate as packageGate } from "./privacy";
import { readEpoch, vaultGate } from "./vault";

const SAVE_KEY = "nowhere.play.v1";
const SETTINGS_KEY = "nowhere.settings.v1";

export type Settings = { mute: boolean; volume: number; textScale: number; reduceMotion: boolean };
export const DEFAULT_SETTINGS: Settings = { mute: true, volume: 0.4, textScale: 1, reduceMotion: false };

type StorageFailure = "access" | "quota" | "conflict" | "retired" | "uncertain" | "stale" | "absent";
type WriteResult = { ok: true; raw: string } | { ok: false; reason: StorageFailure };
type ReadResult = { ok: true; raw: string | null } | { ok: false; reason: "access" };
type Data = Record<string, unknown>;

function object(value: unknown): value is Data {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function strings(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(item => typeof item === "string");
}
function flags(value: unknown) {
  return object(value) && Object.values(value).every(item => item === null || ["string", "boolean", "number"].includes(typeof item));
}
function local(value: unknown) {
  return object(value) && flags(value.flags) && strings(value.clues)
    && object(value.choices) && Object.values(value.choices).every(item => typeof item === "string");
}
function option(value: unknown): value is Data {
  return object(value) && typeof value.id === "string" && typeof value.label === "string"
    && flags(value.set) && Array.isArray(value.then) && value.then.every(block);
}
function choice(value: unknown): value is Data {
  return object(value) && typeof value.id === "string" && typeof value.prompt === "string"
    && Array.isArray(value.options) && value.options.length > 0 && value.options.every(option);
}
function optionalStrings(value: Data, fields: string[]) {
  return fields.every(key => value[key] === undefined || typeof value[key] === "string");
}
function condition(value: unknown): boolean {
  if (!object(value)) return false;
  for (const key of ["all", "any"]) {
    const list = value[key];
    if (list !== undefined) return Array.isArray(list) && list.every(condition);
  }
  if (value.not !== undefined) return condition(value.not);
  if (value.in !== undefined && !Array.isArray(value.in)) return false;
  if (value.count !== undefined) return object(value.count) && typeof value.count.flag === "string"
    && (value.count.in === undefined || Array.isArray(value.count.in));
  return value.hidden === true || ["flag", "of", "clue", "played", "clueCount"].some(key => typeof value[key] === "string");
}
function cases(value: unknown) {
  return Array.isArray(value) && value.every(item => object(item) && optionalStrings(item, ["date", "place", "label"]));
}
function credits(value: unknown) {
  return object(value) && Array.isArray(value.entries) && value.entries.every(item => object(item)
    && typeof item.memoryId === "string" && optionalStrings(item, ["date", "place", "visual", "photoRef", "photoUrl"])
    && (item.age == null || typeof item.age === "number"));
}
function block(value: unknown): value is Data {
  if (!object(value) || !optionalStrings(value, ["s", "n", "t", "cue", "clue", "payoff", "record", "caption", "readsChapter"])) return false;
  if (value.choice !== undefined) return choice(value.choice);
  if (value.if !== undefined) return condition(value.if) && Array.isArray(value.then)
    && value.then.every(block) && (value.else === undefined || (Array.isArray(value.else) && value.else.every(block)));
  if (value.caselist !== undefined) return cases(value.caselist);
  if (value.credits !== undefined) return credits(value.credits);
  return [value.n, value.t, value.cue, value.clue, value.payoff, value.record, value.readsChapter].some(item => typeof item === "string")
    || value.title === true;
}
function beat(value: unknown): value is Data {
  if (!object(value)) return false;
  switch (value.kind) {
    case "cue": case "narration": return typeof value.text === "string";
    case "dialogue": return typeof value.speaker === "string" && typeof value.text === "string";
    case "chosen": return typeof value.label === "string" && typeof value.optionId === "string";
    case "choice": return typeof value.choiceId === "string" && typeof value.prompt === "string";
    case "clue": return typeof value.clue === "string";
    case "record": return typeof value.record === "string" && typeof value.caption === "string";
    case "caselist": return cases(value.cases);
    case "credits": return credits(value.credits);
    case "title": return true;
    default: return false;
  }
}

function validSession(value: unknown, entry: Entry): value is ReturnType<typeof serialize> {
  if (!object(value) || value.version !== 2 || value.paced !== true) return false;
  const stages = ["map", "prologue", "chapter", "hidden", "finale", "ended"];
  const slots = new Set(entry.pkg.chapters.filter(chapter => !chapter.withdrawn).map(chapter => chapter.slot));
  if (typeof value.phase !== "string" || !stages.includes(value.phase)
      || value.ended !== (value.phase === "ended") || typeof value.hiddenPlayed !== "boolean"
      || !strings(value.visited) || new Set(value.visited).size !== value.visited.length
      || !object(value.chapters) || !local(value.local) || !flags(value.carriedFlags)
      || !strings(value.prologueClues) || !strings(value.carriedClues)
      || !Array.isArray(value.queue) || !value.queue.every(block)
      || !Array.isArray(value.log) || !value.log.every(beat)) return false;
  if (Object.keys(value.chapters).length !== value.visited.length
      || !value.visited.every(slot => slots.has(slot) && local((value.chapters as Data)[slot]))) return false;
  if (value.phase === "chapter" ? typeof value.slot !== "string" || !slots.has(value.slot) || value.visited.includes(value.slot) : value.slot !== null) return false;
  if (value.hiddenPlayed ? !local(value.hiddenRecord) || !entry.story.hiddenUnlock : value.hiddenRecord !== null) return false;
  if (value.phase === "hidden" && (!entry.story.hiddenUnlock || value.hiddenPlayed)) return false;
  if ((value.phase === "finale" || value.phase === "ended") && value.visited.length !== slots.size) return false;
  if (value.phase === "map" || value.phase === "ended") return value.presented === null && value.pendingChoice === null && value.queue.length === 0;
  if (!beat(value.presented) || JSON.stringify(value.presented) !== JSON.stringify(value.log.at(-1))) return false;
  if (value.presented.kind === "title" && value.phase !== "finale") return false;
  return value.pendingChoice === null
    ? value.presented.kind !== "choice"
    : value.presented.kind === "choice" && choice(value.pendingChoice) && value.pendingChoice.id === value.presented.choiceId;
}

// Detect accidental edits to new v1 envelopes. Legacy envelopes have no checksum.
function checksum(value: unknown) {
  let hash = 2166136261;
  const payload = JSON.stringify(value);
  for (let index = 0; index < payload.length; index++) hash = Math.imul(hash ^ payload.charCodeAt(index), 16777619);
  return (hash >>> 0).toString(16);
}

export function loadSettings(): Settings {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "null");
    if (object(value)) return {
      mute: typeof value.mute === "boolean" ? value.mute : DEFAULT_SETTINGS.mute,
      volume: typeof value.volume === "number" && value.volume >= 0 && value.volume <= 1 ? value.volume : DEFAULT_SETTINGS.volume,
      textScale: typeof value.textScale === "number" && value.textScale >= 0.85 && value.textScale <= 1.35 ? value.textScale : DEFAULT_SETTINGS.textScale,
      reduceMotion: typeof value.reduceMotion === "boolean" ? value.reduceMotion : DEFAULT_SETTINGS.reduceMotion,
    };
  } catch { /* Defaults also work when storage is disabled. */ }
  return { ...DEFAULT_SETTINGS };
}

function errorReason(error: unknown) {
  return error instanceof DOMException && error.name === "QuotaExceededError" ? "quota" : "access";
}

export function storeSettings(settings: Settings): boolean {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    return true;
  } catch { return false; }
}

export function readSave(): ReadResult {
  try { return { ok: true, raw: localStorage.getItem(SAVE_KEY) }; }
  catch { return { ok: false, reason: "access" }; }
}

async function stories() {
  const { library } = await import("./bundle");
  return library;
}

export async function saveProgress(entry: Entry, session: Parameters<typeof serialize>[0], expected: string | null): Promise<WriteResult> {
  try {
    let epoch: number | null = null;
    if (entry.local) {
      const clock = await readEpoch();
      if (!clock.ok) return { ok: false, reason: "uncertain" };
      epoch = clock.value;
      const gate = await packageGate(entry.pkg.hash);
      if (gate !== "ok") return { ok: false, reason: gate };
    }
    if (localStorage.getItem(SAVE_KEY) !== expected) return { ok: false, reason: "conflict" };
    await vaultGate("saveProgress");
    const library = entry.local ? await stories() : null;
    if (entry.local) {
      const clock = await readEpoch();
      if (!clock.ok) return { ok: false, reason: "uncertain" };
      if (clock.value !== epoch) return { ok: false, reason: "stale" };
      const gate = await packageGate(entry.pkg.hash);
      if (gate !== "ok") return { ok: false, reason: gate };
      if (localStorage.getItem(SAVE_KEY) !== expected) return { ok: false, reason: "conflict" };
    }
    const state = serialize(session);
    const raw = JSON.stringify({
      entryId: entry.id, packageHash: entry.pkg.hash, storyId: entry.pkg.storyId,
      storyVersion: entry.pkg.storyVersion, engineVersion: entry.pkg.engineVersion,
      savedAt: new Date().toISOString(), session: state, checksum: checksum(state),
      ...(entry.local && library ? { kind: "local", libraryHash: library.hash, storyHash: hashOf(entry.story), pkg: entry.pkg } : {}),
    });
    localStorage.setItem(SAVE_KEY, raw);
    return { ok: true, raw };
  } catch (error) { return { ok: false, reason: errorReason(error) }; }
}

export function deleteSave(expected: string): boolean {
  try {
    if (localStorage.getItem(SAVE_KEY) !== expected) return false;
    localStorage.removeItem(SAVE_KEY);
    return true;
  } catch { return false; }
}

async function localPackage(file: Data): Promise<Entry | "mismatch" | null> {
  if (!object(file.pkg) || typeof file.pkg.hash !== "string" || typeof file.storyId !== "string") return null;
  const library = await stories();
  const story = library.stories.find((item: { id: string }) => item.id === file.storyId);
  if (!story) return "mismatch";
  try {
    if (hashOf({ ...file.pkg, hash: undefined }) !== file.pkg.hash) return null;
  } catch { return null; }
  const storyVersion = (story as { version?: string }).version;
  const engineVersion = file.pkg.engineVersion;
  const storedEngine = file.engineVersion;
  if (typeof storyVersion !== "string" || typeof file.storyVersion !== "string" || typeof engineVersion !== "string" || typeof storedEngine !== "string") return "mismatch";
  const decision = resumeDecision({
    storyVersion, storedStoryVersion: file.storyVersion, storyHash: hashOf(story),
    storedStoryHash: typeof file.storyHash === "string" ? file.storyHash : null,
    engineVersion, storedEngineVersion: storedEngine,
  });
  if (decision !== "ok") return "mismatch";
  return localEntry(file.pkg as Entry["pkg"], story as Entry["story"]);
}

export async function resumeSave(read = readSave()): Promise<
  { ok: true; entry: Entry; session: ReturnType<typeof restore>; raw: string }
  | { ok: false; reason: "empty" | "mismatch" | "corrupt" | "access" | "retired" | "uncertain" | "absent" }> {
  if (!read.ok) return read;
  if (!read.raw) return { ok: false, reason: read.raw === null ? "empty" : "corrupt" };
  try {
    const file: unknown = JSON.parse(read.raw);
    if (!object(file) || typeof file.entryId !== "string") return { ok: false, reason: "corrupt" };
    if (file.kind === "local" && typeof file.packageHash === "string") {
      const gate = await packageGate(file.packageHash);
      if (gate !== "ok") return { ok: false, reason: gate };
      await vaultGate("resumeLoad");
    }
    const entry = file.kind === "local" ? await localPackage(file) : (await import("./catalog-samples")).findEntry(file.entryId);
    if (file.kind === "local" && typeof file.packageHash === "string") {
      const again = await packageGate(file.packageHash);
      if (again !== "ok") return { ok: false, reason: again };
    }
    if (entry === "mismatch" || !entry) return { ok: false, reason: file.kind === "local" && entry !== "mismatch" ? "corrupt" : "mismatch" };
    if (file.packageHash !== entry.pkg.hash || file.storyId !== entry.pkg.storyId
        || file.storyVersion !== entry.pkg.storyVersion || file.engineVersion !== entry.pkg.engineVersion) return { ok: false, reason: "mismatch" };
    if (!validSession(file.session, entry) || (file.checksum !== undefined && file.checksum !== checksum(file.session))) {
      return { ok: false, reason: "corrupt" };
    }
    const session = restore(entry.pkg, entry.story, file.session);
    present(session);
    return { ok: true, entry, session, raw: read.raw };
  } catch { return { ok: false, reason: "corrupt" }; }
}
