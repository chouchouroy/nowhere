import assert from "node:assert/strict";
import { test } from "node:test";
import { blankLife, changedLifeRefs, childrenAreSiblings, focusChild, missingRequiredFields, normalizeLife, profileV2Complete } from "../engine/life.mjs";
import { packagePhotoIds, photoStartGap } from "../engine/import-policy.mjs";
import { acceptPickResult, completeGate, storyFirstGateDecision } from "../engine/photo-slots.mjs";
import {
  addConfirmation,
  assemblePartial,
  bindSlot,
  reachSlot,
  canReselect,
  checkComplete,
  childhoodOfferAllowed,
  evaluateStoryFirst,
  freezePlayed,
  pauseRequired,
  playedSceneUnchanged,
  rankStoryFirst,
  reuseSlot,
  skipOptional,
} from "../engine/story-first.mjs";
import { ENGINE_VERSION } from "../engine/assemble.mjs";

const today = "2026-12-12";

function completeLife(overrides = {}) {
  const life = blankLife("u-sf");
  life.birthDate = "1988-04-12";
  life.presentation = "feminine";
  life.marriage = { state: "not_applicable", year: null, name: "보존이름", status: "never" };
  life.romance = { current: "no", past: "unknown" };
  life.parents = "present";
  life.siblings = "none";
  life.children = {
    state: "provided",
    count: 1,
    people: [{ id: "child-a", name: "남은이름", birthYear: 2021, ageBand: "preschool", presentation: "neutral", focus: true }],
  };
  life.consent = { parents: "granted", partner: "refused", children: "granted", separation: "refused" };
  life.jobs = [{ id: "job-1", label: "남은직업", year: 2012 }];
  life.name = "남은이름";
  return { ...life, ...overrides, consent: { ...life.consent, ...(overrides.consent ?? {}) } };
}

test("legacy profiles keep optional fields and unanswered v2 values", () => {
  const legacy = {
    id: "old", birthDate: "1990-05-02", name: "민수", honorific: "님", address: null,
    marriage: { state: "provided", year: 2015, name: "가을" },
    children: { state: "provided", people: [{ id: "c1", name: "하나", birthYear: 2016 }] },
    places: [{ id: "p1", label: "부산" }], jobs: [{ id: "j1", label: "교사", year: 2014 }],
    interests: [{ id: "i1", label: "산책" }],
    declined: { honorific: false, marriage: false, children: false, places: false, jobs: false, interests: false },
    consent: { parents: "granted", partner: "granted", children: "granted", separation: "not_asked" },
    relationships: [],
  };
  const next = normalizeLife(legacy);
  assert.equal(next.name, "민수");
  assert.equal(next.jobs[0].label, "교사");
  assert.equal(next.marriage.name, "가을");
  assert.equal(next.marriage.status, "unanswered");
  assert.equal(next.marriage.state, "provided");
  assert.equal(next.marriage.year, 2015);
  assert.equal(next.presentation, "unanswered");
  assert.equal(next.profileSchema, 1);
  assert.ok(missingRequiredFields(next).includes("presentation"));
  assert.equal(profileV2Complete(completeLife()), true);
});

test("none unknown and undisclosed are valid required answers", () => {
  const life = completeLife({
    marriage: { state: "declined", year: null, name: null, status: "undisclosed" },
    romance: { current: "undisclosed", past: "unknown" },
    parents: "absent",
    siblings: "unknown",
    children: { state: "none", people: [], count: 0 },
    consent: { parents: "refused", partner: "refused", children: "refused", separation: "refused" },
  });
  assert.deepEqual(missingRequiredFields(life), []);
});

test("multiple children need an explicit focus child", () => {
  const life = completeLife({
    children: {
      state: "provided",
      count: 2,
      people: [
        { id: "child-a", name: null, birthYear: 2021, ageBand: "preschool", presentation: "neutral", focus: false },
        { id: "child-b", name: null, birthYear: 2018, ageBand: "elementary", presentation: "feminine", focus: false, grade: 2 },
      ],
    },
  });
  assert.ok(missingRequiredFields(life).includes("children.focus"));
  assert.equal(focusChild(life), null);
  assert.equal(childrenAreSiblings(life), true);
  life.children.people[1].focus = true;
  assert.equal(focusChild(life).id, "child-b");
  assert.equal(missingRequiredFields(life).includes("children.focus"), false);
});

test("rankStoryFirst matches authored preschool parent conditions only", () => {
  const ranked = rankStoryFirst([{ id: "ms-013sf" }], completeLife(), { today });
  assert.equal(ranked.length, 1);
  assert.equal(ranked[0].perspective, "GEN");
  assert.equal(evaluateStoryFirst(completeLife({ consent: { parents: "refused" } }), { today }).perspective, "P");
  assert.equal(evaluateStoryFirst(completeLife({ children: { state: "none", people: [] } }), { today }).reason, "child_view_held");
  assert.equal(evaluateStoryFirst(completeLife({ consent: { children: "refused" } }), { today }).reason, "children_consent");
  assert.equal(evaluateStoryFirst(completeLife({
    children: { state: "provided", people: [{ id: "c", ageBand: "infant", presentation: "neutral", focus: true }] },
  }), { today }).reason, "unsupported_age");
  assert.equal(evaluateStoryFirst(completeLife({
    children: { state: "provided", people: [{ id: "c", ageBand: "elementary", presentation: "neutral", focus: true, grade: 1 }] },
  }), { today }).reason, "elementary_held");
  assert.equal(evaluateStoryFirst(completeLife({
    children: { state: "provided", people: [{ id: "c", ageBand: "preschool", presentation: "neutral", focus: true, twinOrSameClass: true }] },
  }), { today }).reason, "twins_unsupported");
  assert.equal(evaluateStoryFirst(completeLife({
    children: { state: "provided", people: [{ id: "c", ageBand: "unknown", presentation: "neutral", focus: true }] },
  }), { today }).reason, "age_unknown");
});

test("partial packages start with unbound required slots and a stable hash", () => {
  const row = assemblePartial({ life: completeLife(), today, packageId: "pkg-1" });
  assert.equal(row.schemaKind, "story-first");
  assert.equal(row.pkg.engineVersion, "sf-0.1.0");
  assert.equal(ENGINE_VERSION, "0.3.0");
  assert.equal(row.pkg.slotBindings.find(item => item.slotId === "slot.homework").status, "unbound");
  assert.equal(storyFirstGateDecision(row, new Set()), "ok");
  const again = assemblePartial({ life: completeLife(), today, packageId: "pkg-1" });
  assert.equal(again.hash, row.hash);
  const bound = bindSlot(row.pkg, { slotId: "slot.homework", photoId: "photo-1", confirmation: { "q.hw": "byMe", "q.album": "many", "q.face": "lensSmile" }, childIds: ["child-a"] });
  assert.equal(storyFirstGateDecision({ ...row, pkg: reachSlot(row.pkg, "slot.homework") }, new Set()), "waiting");
  assert.equal(bound.ok, true);
  assert.equal(bound.pkg.hash, row.pkg.hash);
  assert.equal(storyFirstGateDecision({ ...row, pkg: bound.pkg, slotBindings: bound.pkg.slotBindings }, new Set(["photo-1"])), "ok");
});

test("required cancel stays unbound and optional skip is explicit", () => {
  const row = assemblePartial({ life: completeLife(), today, packageId: "pkg-2" });
  const paused = pauseRequired(row.pkg, "slot.homework");
  assert.equal(paused.slotBindings.find(item => item.slotId === "slot.homework").status, "paused");
  assert.equal(paused.progress.paused, true);
  const skippedRequired = skipOptional(row.pkg, "slot.homework");
  assert.equal(skippedRequired.ok, false);
  const skipped = skipOptional(row.pkg, "slot.childTook");
  assert.equal(skipped.ok, true);
  assert.equal(skipped.pkg.slotBindings.find(item => item.slotId === "slot.childTook").status, "skipped");
});

test("reuse keeps the same photo and freeze blocks reselection", () => {
  const row = assemblePartial({ life: completeLife(), today, packageId: "pkg-3" });
  const bound = bindSlot(row.pkg, { slotId: "slot.homework", photoId: "photo-1", confirmation: { "q.hw": "byMe", "q.album": "many", "q.face": "lensSmile" }, childIds: ["child-a"] });
  const reused = reuseSlot(bound.pkg, "slot.print", "printFrame");
  assert.equal(reused.ok, true);
  assert.equal(reused.photoId, "photo-1");
  const frozen = freezePlayed(reused.pkg, "S1");
  assert.equal(canReselect(frozen, "slot.homework"), false);
  const again = bindSlot(frozen, { slotId: "slot.homework", photoId: "photo-2" });
  assert.equal(again.ok, false);
  assert.equal(again.reason, "frozen");
  const later = addConfirmation(frozen, "slot.homework", { "q.trace": "shadow" }, { source: "S4", sceneId: "S4" });
  assert.equal(later.ok, true);
  assert.equal(later.pkg.slotBindings.find(item => item.slotId === "slot.homework").photoId, "photo-1");
  const frozenAgain = freezePlayed(later.pkg, "S1");
  assert.equal(playedSceneUnchanged(frozen, frozenAgain, "S1"), true);
});

test("completion needs a real bound photo and reached required binds", () => {
  const row = assemblePartial({ life: completeLife(), today, packageId: "pkg-4" });
  assert.equal(checkComplete(row.pkg, []).ok, false);
  const incomplete = bindSlot(row.pkg, { slotId: "slot.homework", photoId: "photo-1", confirmation: { "q.hw": "byMe" } });
  assert.equal(incomplete.ok, false);
  assert.equal(incomplete.reason, "confirmation");
  const bound = bindSlot(row.pkg, { slotId: "slot.homework", photoId: "photo-1", confirmation: { "q.hw": "byMe", "q.album": "many", "q.face": "lensSmile" } });
  assert.equal(bound.ok, true);
  assert.equal(checkComplete(bound.pkg, ["photo-1"]).reason, "not_ended");
  const ended = { ...bound.pkg, progress: { ...bound.pkg.progress, sceneId: "E1" } };
  assert.equal(checkComplete(ended, ["photo-1"]).ok, true);
  assert.equal(completeGate({ ...ended, synthetic: true }, ["photo-1"]).reason, "synthetic_forbidden");
  assert.equal(checkComplete(ended, []).reason, "photo_missing");
});

test("late pick results and duplicates are rejected", () => {
  const pending = { requestId: "r1", epoch: 3, slotId: "slot.homework", sceneId: "S1" };
  assert.equal(acceptPickResult(pending, { requestId: "r1", epoch: 3, slotId: "slot.homework", sceneId: "S1" }).ok, true);
  assert.equal(acceptPickResult(pending, { requestId: "r2", epoch: 3, slotId: "slot.homework" }).reason, "stale_request");
  assert.equal(acceptPickResult(pending, { requestId: "r1", epoch: 4, slotId: "slot.homework" }).reason, "stale_epoch");
  assert.equal(acceptPickResult({ ...pending, leftScene: true }, { requestId: "r1", epoch: 3, slotId: "slot.homework", sceneId: "S1" }).reason, "scene_left");
  assert.equal(acceptPickResult({ ...pending, frozen: true }, { requestId: "r1", epoch: 3, slotId: "slot.homework" }).reason, "frozen");
  assert.equal(acceptPickResult({ ...pending, withdrawn: true }, { requestId: "r1", epoch: 3, slotId: "slot.homework" }).reason, "withdrawn");
  assert.equal(acceptPickResult({ ...pending, applied: true }, { requestId: "r1", epoch: 3, slotId: "slot.homework" }).reason, "duplicate");
});

test("focus child must appear in a multi-child homework photo", () => {
  const life = completeLife({
    children: {
      state: "provided",
      people: [
        { id: "child-a", ageBand: "preschool", presentation: "neutral", focus: true },
        { id: "child-b", ageBand: "preschool", presentation: "feminine", focus: false },
      ],
    },
  });
  const row = assemblePartial({ life, today, packageId: "pkg-5" });
  const missing = bindSlot(row.pkg, { slotId: "slot.homework", photoId: "photo-1", childIds: ["child-b"], childCount: 2, confirmation: { "q.hw": "byMe", "q.album": "many", "q.face": "lensSmile", "q.childrenInPhoto": "child-b" } });
  assert.equal(missing.ok, false);
  assert.equal(missing.reason, "focus_missing");
  const ok = bindSlot(row.pkg, { slotId: "slot.homework", photoId: "photo-1", childIds: ["child-a", "child-b"], childCount: 2, confirmation: { "q.hw": "byMe", "q.album": "many", "q.face": "lensSmile", "q.childrenInPhoto": "child-a,child-b" } });
  assert.equal(ok.ok, true);
});

test("childhood offer depends on parent consent, not photo presence", () => {
  assert.equal(childhoodOfferAllowed(completeLife(), "P"), true);
  assert.equal(childhoodOfferAllowed(completeLife({ consent: { parents: "refused" } }), "P"), false);
});

test("changing a v2 fact retires packages that recorded it", () => {
  const before = completeLife();
  const after = completeLife({ presentation: "masculine" });
  assert.ok(changedLifeRefs(before, after, today).includes("life.presentation"));
  const named = completeLife();
  assert.equal(changedLifeRefs(before, named, today).length, 0);
});

test("legacy start gap and package photo ids stay compatible", () => {
  assert.equal(photoStartGap({ ready: 0 }), "none");
  assert.equal(photoStartGap({ ready: 1 }), null);
  assert.deepEqual(packagePhotoIds({ boundPhotos: ["a"], pkg: { records: ["b"] }, slotBindings: [{ photoId: "c" }] }), ["a", "b", "c"]);
  assert.deepEqual(packagePhotoIds({ boundPhotos: ["a"], pkg: { records: ["a"] } }), ["a"]);
});

test("user siblings stay separate from sibling children", () => {
  const life = completeLife({ siblings: "more" });
  assert.equal(life.siblings, "more");
  assert.equal(childrenAreSiblings(life), false);
});
