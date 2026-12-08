// NOWHERE-010: withdrawal races, per-field sources, relationship history, and flagship fallback.
import test from "node:test";
import assert from "node:assert/strict";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { allowWrite, bumpEpoch, classifyList, commitIfCurrent, localResume, readRetired } from "../engine/guard.mjs";
import { CONSENT_THEMES, blankLife, changedLifeRefs, datasetFrom, lifeFactMap } from "../engine/life.mjs";
import { buildProfile } from "../engine/profile.mjs";
import { loadLibrary } from "../engine/library.mjs";
import { personalize } from "../engine/personalize.mjs";
import { verifyPackage } from "../engine/verify.mjs";
import { rankStories } from "../engine/match.mjs";

const TODAY = "2026-12-08";
const library = loadLibrary(join(dirname(fileURLToPath(import.meta.url)), "..", "library"));

test("a failed package list is not an empty vault", () => {
  assert.equal(classifyList({ ok: false, reason: "access" }), "failed");
  assert.equal(classifyList(undefined), "failed");
  assert.equal(classifyList({ ok: true, value: [] }), "empty");
  assert.equal(classifyList({ ok: true, value: [{ hash: "p" }] }), "rows");
});

test("an unreadable retirement list blocks every local resume", () => {
  assert.equal(localResume(readRetired(null), "h"), "ok");
  assert.equal(localResume(readRetired("[\"h\"]"), "h"), "retired");
  assert.equal(localResume(readRetired("nope"), "h"), "uncertain");
  assert.equal(localResume(readRetired("{"), "h"), "uncertain");
  assert.equal(localResume(readRetired(null, true), "other"), "uncertain");
  assert.equal(allowWrite(4, 4), true);
  assert.equal(allowWrite(4, 5), false);
});

test("a write that started before withdrawal does not land afterward", async () => {
  const state = { epoch: 3, photos: new Map(), writes: 0 };
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const seen = state.epoch;
  const pending = (async () => {
    await gate;
    return commitIfCurrent(state, seen, next => next.photos.set("p", "blob"));
  })();
  bumpEpoch(state);
  release();
  const result = await pending;
  assert.equal(result.ok, false);
  assert.equal(result.reason, "stale");
  assert.equal(state.photos.size, 0);
  assert.equal(commitIfCurrent(state, state.epoch, next => next.photos.set("q", "blob")).ok, true);
});

test("confirming a place does not confirm the model's objects or other tags", () => {
  const life = { ...blankLife("u"), birthDate: "1990-05-02" };
  const profile = buildProfile(datasetFrom({ life, today: TODAY, photos: [{
    id: "p", capturedAt: "2015-01-15", dateSource: "user_confirmed",
    placeType: "street", placeLabel: "거리", placeSource: "user_confirmed", placeConfirmed: true,
    explicitTags: ["snow", "night"], tagSources: { snow: "user_confirmed", night: "model_estimate" },
    objects: [{ value: "자전거", source: "model_estimate" }, { value: "우산", source: "user_confirmed" }],
    visual: "거리", userStatement: "눈 오는 길",
  }] }));
  assert.equal(profile.facts["p.placeType"].source, "user_confirmed");
  assert.equal(profile.facts["p.tag.snow"].source, "user_confirmed");
  assert.equal(profile.facts["p.tag.night"].source, "model_estimate");
  assert.equal(profile.facts["p.objects[0]"].source, "model_estimate");
  assert.equal(profile.facts["p.objects[1]"].source, "user_confirmed");
  assert.equal(profile.facts["p.userStatement"].source, "user_stated");
  assert.equal(profile.facts["p.tag.snow"].confirmed, true);
  assert.equal(profile.facts["p.tag.night"].confirmed, false);
});

test("a relationship is stored only when the user grants it, and absence is not a divorce", () => {
  const life = { ...blankLife("u"), birthDate: "1980-01-01" };
  assert.equal(Object.keys(lifeFactMap(life, TODAY)).some(id => id.includes("relationship")), false);
  const granted = { ...life, relationships: [
    { id: "r1", name: "가", kind: "partner", status: "divorced", use: "granted", startedYear: null, marriedYear: 2005, endedYear: 2014 },
    { id: "r2", name: null, kind: "partner", status: "current", use: "not_asked", startedYear: null, marriedYear: null, endedYear: null },
  ] };
  const facts = lifeFactMap(granted, TODAY);
  assert.equal(facts["life.relationship[r1].status"], "divorced");
  assert.equal(facts["life.relationship[r1].marriedYear"], 2005);
  assert.equal(facts["life.relationship[r2].status"], undefined);
  const withdrawn = { ...granted, relationships: granted.relationships.map(item => item.id === "r1" ? { ...item, use: "withdrawn" } : item) };
  assert.ok(changedLifeRefs(granted, withdrawn, TODAY).includes("life.relationship[r1].status"));
  assert.equal(changedLifeRefs(life, granted, TODAY).length, 0);
});

test("a flagship that fails verification leaves the older work playable", () => {
  const life = { ...blankLife("d"), birthDate: "1988-01-01", marriage: { state: "provided", year: 2017, name: "민" }, consent: { ...blankLife().consent, partner: "granted" } };
  const profile = buildProfile(datasetFrom({ life, today: TODAY, photos: [{ id: "c", capturedAt: "2012-02-02", placeType: "cafe", placeLabel: "카페", visual: "카페", explicitTags: [], objects: [] }] }));
  const result = personalize({
    library, profile, presentYear: 2026, today: TODAY, only: ["MS26", "MS18"],
    verify: (pkg, story, built, options) => story.id === "MS26" ? { ok: false, errors: [{ code: "forced" }] } : verifyPackage(pkg, story, built, options),
  });
  assert.equal(result.story?.id, "MS18");
  assert.ok(result.attempts.some(item => item.storyId === "MS26" && item.ok === false));
});

test("active stories name known themes, requirements, and beats, and a held story stays out", () => {
  const problems = [];
  const knownRequires = new Set(["kids", "marriageYear", "birthDate"]);
  for (const story of library.stories) {
    for (const theme of story.consent ?? []) if (!CONSENT_THEMES.includes(theme)) problems.push(story.id + ":consent:" + theme);
    for (const key of Object.keys(story.requires ?? {})) if (!knownRequires.has(key)) problems.push(story.id + ":requires:" + key);
    if ((story.activation ?? "active") !== "active") continue;
    const doc = library.variants[story.id];
    for (const slot of story.slots ?? []) {
      for (const beat of slot.beats ?? []) if (!doc?.variants?.some(variant => variant.beat === beat)) problems.push(story.id + ":beat:" + beat);
    }
  }
  assert.deepEqual(problems, []);
  const life = { ...blankLife("u"), birthDate: "1980-02-02", consent: { ...blankLife().consent, separation: "granted" } };
  const profile = buildProfile(datasetFrom({ life, today: TODAY, photos: [{ id: "h", capturedAt: "2019-03-03", placeType: "home", placeLabel: "집", visual: "집", explicitTags: [], objects: [] }] }));
  const ranked = rankStories(library.stories, profile, { presentYear: 2026 });
  assert.equal(ranked.find(item => item.storyId === "MS20").eligible, false);
});
