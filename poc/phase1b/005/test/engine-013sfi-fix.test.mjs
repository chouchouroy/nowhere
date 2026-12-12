import assert from "node:assert/strict";
import { test } from "node:test";
import { blankLife, missingRequiredFields, normalizeLife } from "../engine/life.mjs";
import { acceptPackageWrite, completeGate, confirmationComplete, storyFirstGateDecision } from "../engine/photo-slots.mjs";
import { assemblePartial, bindSlot, canAdvanceFrom, evaluateStoryFirst, pauseRequired, reachSlot, setProgress } from "../engine/story-first.mjs";

const today = "2026-12-12";

function completeLife(overrides = {}) {
  const life = blankLife("u-sf-fix");
  life.birthDate = "1988-04-12";
  life.presentation = "feminine";
  life.marriage = { state: "not_applicable", year: null, name: null, status: "never" };
  life.romance = { current: "no", past: "unknown" };
  life.parents = "present";
  life.siblings = "none";
  life.children = {
    state: "provided",
    count: 1,
    twinRelation: "unanswered",
    people: [{ id: "child-a", name: null, birthYear: 2021, ageBand: "preschool", presentation: "neutral", focus: true }],
  };
  life.consent = { parents: "granted", partner: "refused", children: "granted", separation: "refused" };
  return { ...life, ...overrides };
}

test("legacy marriage record does not become current married status", () => {
  const next = normalizeLife({
    birthDate: "1990-05-02",
    marriage: { state: "provided", year: 2015, name: "가을" },
    children: { state: "none", people: [] },
  });
  assert.equal(next.marriage.status, "unanswered");
  assert.equal(next.marriage.year, 2015);
  assert.ok(missingRequiredFields(next).includes("marriage"));
});

test("unknown twins stay distinct from no", () => {
  const life = completeLife({
    children: {
      state: "provided",
      count: 2,
      twinRelation: "unknown",
      people: [
        { id: "child-a", ageBand: "preschool", presentation: "neutral", focus: true, twinOrSameClass: false },
        { id: "child-b", ageBand: "preschool", presentation: "neutral", focus: false, twinOrSameClass: false },
      ],
    },
  });
  assert.equal(normalizeLife(life).children.twinRelation, "unknown");
  assert.equal(evaluateStoryFirst(life, { today }).reason, "twins_unconfirmed");
  assert.equal(evaluateStoryFirst(life, { today }).supported, false);
});

test("reached unbound required slot waits and cannot advance", () => {
  const row = assemblePartial({ life: completeLife(), today, packageId: "wait-1" });
  const reached = reachSlot(row.pkg, "slot.homework");
  assert.equal(storyFirstGateDecision({ ...row, pkg: reached }, new Set()), "waiting");
  assert.equal(canAdvanceFrom(reached, "slot.homework"), false);
  const paused = pauseRequired(reached, "slot.homework");
  assert.equal(storyFirstGateDecision({ ...row, pkg: paused }, new Set()), "waiting");
  const bound = bindSlot(reached, {
    slotId: "slot.homework",
    photoId: "photo-1",
    confirmation: { "q.hw": "byMe", "q.album": "many", "q.face": "lensSmile" },
  });
  assert.equal(bound.ok, true);
  assert.equal(storyFirstGateDecision({ ...row, pkg: bound.pkg, slotBindings: bound.pkg.slotBindings }, new Set(["photo-1"])), "ok");
  assert.equal(storyFirstGateDecision({ ...row, pkg: bound.pkg, slotBindings: bound.pkg.slotBindings }, new Set()), "absent");
});

test("together confirmation and bad slots cannot complete", () => {
  const row = assemblePartial({ life: completeLife(), today, packageId: "done-1" });
  const together = bindSlot(row.pkg, {
    slotId: "slot.homework",
    photoId: "photo-1",
    confirmation: { "q.hw": "together", "q.shooter": "unknown", "q.album": "uncounted", "q.face": "other" },
  });
  assert.equal(together.ok, false);
  const ready = bindSlot(row.pkg, {
    slotId: "slot.homework",
    photoId: "photo-1",
    confirmation: { "q.hw": "together", "q.shooter": "unknown", "togetherBoth": "unknown", "q.album": "uncounted", "q.face": "other" },
  });
  assert.equal(ready.ok, true);
  const ended = setProgress(ready.pkg, { sceneId: "E1" });
  assert.equal(completeGate(ended, ["photo-1"]).ok, true);
  assert.equal(completeGate({ ...ended, slotBindings: [...ended.slotBindings, { slotId: "slot.missing", photoId: "photo-1", status: "bound" }] }, ["photo-1"]).reason, "bad_slot");
  assert.equal(completeGate({ ...ended, engineVersion: "nope" }, ["photo-1"]).reason, "engine");
  const slot = ended.slots.find(item => item.id === "slot.homework");
  assert.equal(confirmationComplete(slot, ended.slotBindings.find(item => item.slotId === "slot.homework"), { childCount: 1 }), true);
});

test("package revision rejects an older write", () => {
  assert.equal(acceptPackageWrite({ revision: 2 }, 1).ok, false);
  assert.equal(acceptPackageWrite({ revision: 2 }, 2).revision, 3);
  assert.equal(acceptPackageWrite(null, 0).ok, true);
});

test("child count and birth year must agree with the profile", () => {
  const life = completeLife({
    children: {
      state: "provided",
      count: 2,
      people: [{ id: "child-a", birthYear: 2021, ageBand: "preschool", presentation: "neutral", focus: true }],
    },
  });
  assert.ok(missingRequiredFields(life).includes("children.count"));
  const future = completeLife({
    children: {
      state: "provided",
      count: 1,
      people: [{ id: "child-a", birthYear: 2099, ageBand: "preschool", presentation: "neutral", focus: true }],
    },
  });
  assert.ok(missingRequiredFields(future).some(item => item.endsWith(".age")));
});
