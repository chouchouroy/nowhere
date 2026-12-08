import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { buildProfile } from "../engine/profile.mjs";
import { COHORT, COHORT_META } from "../memories/cohort.mjs";
import { matchStory, pickPlayable } from "../engine/match.mjs";
import { auditPackage, compareChoicePlay, createSession, openChapter, choose, serialize, restore, PLAY_LIMITS } from "../engine/play.mjs";
import { loadLibrary } from "../engine/library.mjs";
import { compileLibrary } from "../run.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const root = join(HERE, "..", "..", "..", "..");
compileLibrary(join(HERE, "..", "library"));

function memory(id, stage, tags, extra = {}) {
  return { memoryId: id, stage: "s" + stage, stageIndex: stage, date: "200" + stage + "-01-01", year: 2000 + stage,
    family: "home", workFamily: null, tags: Object.fromEntries(tags.map(tag => [tag, ["fact"]])), ...extra };
}
function profile(records) {
  return { records, sensitivePolicy: "avoid" };
}
const story = {
  id: "T", version: "0", title: "t", taxonomy: { twist: "x" }, minStages: 1, characters: {},
  slots: [
    { id: "early", required: true, accepts: { tagsAny: ["shared", "only"] }, strong: { tagsAll: ["shared"] } },
    { id: "late", required: true, accepts: { tagsAll: ["shared"] } },
  ],
};

test("sequential fill misses a required slot that backtracking keeps", () => {
  const records = [memory("shared", 1, ["shared"]), memory("only", 0, ["only"])];
  const result = matchStory(story, profile(records), { presentYear: 2026 });
  assert.equal(result.eligible, true);
  assert.equal(result.bindings.early, "only");
  assert.equal(result.bindings.late, "shared");
  assert.equal(result.search.complete, true);
});

test("a binding without a scene variant is replaced, and an unassemblable top story is skipped", () => {
  const records = [memory("strong", 0, ["shared"]), memory("weak", 1, ["shared", "only"])];
  const covered = matchStory(story, profile(records), { presentYear: 2026, variantsPresent: true,
    covers: bindings => bindings.early?.memoryId === "weak" });
  assert.equal(covered.bindings.early, "weak");
  assert.equal(covered.assemblable, true);
  const absent = matchStory(story, profile(records), { presentYear: 2026, variantsPresent: false, covers: () => false });
  assert.ok(absent.exclusions.some(e => e.code === "variants_absent"));
  const uncovered = matchStory(story, profile(records), { presentYear: 2026, variantsPresent: true, covers: () => false });
  assert.ok(uncovered.exclusions.some(e => e.code === "no_playable_assignment"));
  const picked = pickPlayable([
    { storyId: "planned-only", eligible: true, assemblable: false, score: 0.99, status: { conditionsMet: true } },
    { storyId: "playable", eligible: true, assemblable: true, score: 0.4, status: { conditionsMet: true } },
  ]);
  assert.equal(picked.chosen.storyId, "playable");
  assert.deepEqual(picked.skippedUnassemblable, ["planned-only"]);
});

test("the same profile and seed return the same binding", () => {
  const library = loadLibrary(join(HERE, "..", "library"));
  const dataset = JSON.parse(readFileSync(join(HERE, "..", "..", "..", "phase1a", "memories", "dataset-a.json"), "utf8"));
  const built = buildProfile(dataset);
  const ms = library.stories.find(item => item.id === "MS01");
  const a = matchStory(ms, built, { presentYear: 2026 });
  const b = matchStory(ms, built, { presentYear: 2026 });
  assert.deepEqual(a.bindings, b.bindings);
  assert.equal(a.score, b.score);
});

test("incomplete, empty, excluded, and unknown memories do not invent facts", () => {
  const empty = buildProfile({ synthetic: true, id: "empty", label: "E", subject: { name: "무", birthDate: "1990-01-01", userStatements: [] }, lifeStages: [], gaps: [], memories: [] });
  assert.equal(empty.records.length, 0);
  const odd = buildProfile({
    synthetic: true, id: "odd", label: "O",
    subject: { name: "홀", birthDate: "1990-01-01", userStatements: [] },
    lifeStages: [{ id: "thirties", label: "30대", ageStart: 30, ageEnd: 39 }],
    gaps: [], forbiddenInferences: [],
    memories: [
      { id: "photo-out", capturedAt: "2020-01-01", ageAtCapture: 30, placeType: "home", placeLabel: "집", visual: "의자", objects: [], sensitivity: { kind: "user_excluded", allowed: false, photoExcluded: true }, photoRef: "p0" },
      { id: "unknown-place", capturedAt: "2020-05-01", dateUncertainty: "approximate", ageAtCapture: 30, placeType: "spaceship", placeLabel: "선실", visual: null, objects: [], userStatement: null, photoRef: "p1" },
      { id: "no-stage", capturedAt: "2020-06-01", ageAtCapture: 4, placeType: "home", placeLabel: "집", visual: "컵", objects: ["컵"], photoRef: "p2" },
    ],
  });
  assert.equal(odd.records.find(r => r.memoryId === "photo-out").matchable, false);
  assert.equal(odd.records.find(r => r.memoryId === "unknown-place").features.family, "unknown");
  assert.equal(odd.records.find(r => r.memoryId === "unknown-place").dateExact, false);
  assert.equal(odd.records.find(r => r.memoryId === "no-stage").matchable, false);
  assert.equal(odd.records.find(r => r.memoryId === "unknown-place").matchable, true);
});

function chapter(slot, blocks, extra = {}) {
  return { slot, withdrawn: false, beats: [{ variant: slot + ".v", blocks }], ...extra };
}
const bareStory = { id: "B", hiddenUnlock: { clue: "K" }, slots: [{ id: "a", required: true }, { id: "b", required: true }], characters: {} };

test("play audit catches an unearned clue, an unvisited chapter, and a finale without its clue", () => {
  const unearned = auditPackage({ chapters: [chapter("a", [{ payoff: "K" }])], frame: { prologue: [], finale: [{ blocks: [{ title: true }] }] }, records: [] }, bareStory);
  assert.ok(unearned.errors.some(e => e.code === "payoff_before_plant" && e.scene === "a.v"));
  const unvisited = auditPackage({ chapters: [chapter("a", [{ n: "먼저", readsChapter: "b" }]), chapter("b", [{ clue: "K" }])], frame: { prologue: [], finale: [{ blocks: [{ title: true }] }] }, records: [] }, bareStory);
  assert.ok(unvisited.errors.some(e => e.code === "unvisited_chapter_ref" && e.order?.[0] === "a"));
  const earlyReveal = auditPackage({ chapters: [chapter("a", [{ n: "단서 없음" }])], frame: { prologue: [], finale: [{ blocks: [{ payoff: "K" }, { title: true }] }] }, records: [] }, bareStory);
  assert.ok(earlyReveal.errors.some(e => e.code === "payoff_before_plant"));
});

test("hidden is not required for an ending, and a withdrawn chapter does not stay in play", () => {
  const needsHidden = auditPackage({
    chapters: [chapter("a", [{ clue: "K" }])],
    frame: { prologue: [], finale: [{ blocks: [{ if: { hidden: true }, then: [{ title: true }], else: [] }] }] },
    records: [],
  }, { ...bareStory, hiddenUnlock: null, slots: [{ id: "a", required: true }] });
  assert.ok(needsHidden.errors.some(e => e.code === "ending_requires_hidden"));
  const leaked = auditPackage({
    chapters: [chapter("a", [{ n: "남음", readsChapter: "old" }]), { slot: "old", withdrawn: true, beats: [{ variant: "old.v", blocks: [{ n: "철회" }] }] }],
    frame: { prologue: [], finale: [{ blocks: [{ title: true }] }] }, records: [],
  }, { ...bareStory, hiddenUnlock: null, slots: [{ id: "a", required: true }] });
  assert.ok(leaked.errors.some(e => e.code === "withdrawn_state_leaked"));
});

test("identical play text is caught, and a tiny leaf budget is not called complete", () => {
  const pkg = { chapters: [chapter("a", [{ choice: { id: "door", prompt: "문", options: [
    { id: "left", label: "왼쪽", set: { door: "left" }, then: [{ n: "같은 방" }] },
    { id: "right", label: "오른쪽", set: { door: "right" }, then: [{ n: "같은 방" }] },
  ] } }])], frame: { prologue: [], finale: [{ blocks: [{ title: true }] }] }, records: [] };
  assert.ok(compareChoicePlay(pkg, bareStory).some(e => e.code === "choice_without_play_difference"));
  const limited = auditPackage(pkg, { ...bareStory, hiddenUnlock: null, slots: [{ id: "a", required: true }] }, { maxLeaves: 0 });
  assert.equal(limited.complete, false);
  assert.ok(limited.errors.some(e => e.code === "verification_incomplete"));
  assert.equal(PLAY_LIMITS.maxLeaves > 0, true);
});

test("a session can open a chapter, choose, and round-trip its state", () => {
  const pkg = { chapters: [chapter("a", [{ n: "시작" }, { choice: { id: "door", prompt: "문", options: [
    { id: "left", label: "왼쪽", set: { door: "left" }, then: [{ clue: "K" }, { n: "열림" }] },
  ] } }])], frame: { prologue: [], hidden: [], finale: [{ blocks: [{ title: true }] }] }, records: [], storyId: "B" };
  const story = { ...bareStory, hiddenUnlock: { clue: "K" }, slots: [{ id: "a", required: true }] };
  const session = createSession(pkg, story);
  openChapter(session, "a");
  choose(session, "left");
  const saved = serialize(session);
  const again = restore(pkg, story, saved);
  assert.equal(again.chapters.a.flags.door, "left");
  assert.ok(again.chapters.a.clues.has("K"));
});

test("the generalization cohort is frozen synthetic data, not a slot key", () => {
  assert.equal(COHORT.length, 20);
  assert.equal(COHORT_META.frozenBeforeMatching, true);
  assert.equal(COHORT_META.writtenAt, "2026-12-08");
  const ids = new Set();
  for (const dataset of COHORT) {
    assert.equal(dataset.synthetic, true);
    assert.equal(ids.has(dataset.label), false);
    ids.add(dataset.label);
    const profile = buildProfile(dataset);
    assert.equal(profile.records.length, dataset.memories.length);
  }
});

test("runtime sources do not call a model or the network", () => {
  const engine = join(HERE, "..", "engine");
  const files = ["match.mjs", "assemble.mjs", "verify.mjs", "play.mjs", "profile.mjs", "lexicon.mjs"];
  const source = files.map(name => readFileSync(join(engine, name), "utf8")).join("\n");
  assert.equal(/fetch\(|ollama|https?:\/\//.test(source), false);
});

test("packaged proof sentences do not treat a photo as a timed alibi", () => {
  const library = loadLibrary(join(HERE, "..", "library"));
  const text = JSON.stringify(library.variants.MS07) + JSON.stringify(library.variants.MS01);
  assert.equal(text.includes("그 시간에 당신은 기기 앞에 없었다"), false);
  assert.equal(text.includes("당신은 그때 기기 앞에 없었다"), false);
  assert.equal(text.includes("마른 길이 아니었어요"), false);
  assert.equal(text.includes("라디오는 버스에 타기 전에 이미 젖었다"), false);
});
