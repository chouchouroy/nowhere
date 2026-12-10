import test from "node:test";
import assert from "node:assert/strict";
import { mergeObservation } from "../engine/observation-merge.mjs";

const fresh = {
  placeType: "library", placeLabel: "도서관", placeSource: "model_estimate", decided: true,
  tags: [{ tag: "night", source: "model_estimate" }],
  objects: [{ value: "책", source: "model_estimate" }],
  note: "", excluded: false, modelVersion: "next", dismissedTags: [], dismissedObjects: [],
};

test("a new model keeps a confirmed place and refreshes unconfirmed objects", () => {
  const merged = mergeObservation({
    ...fresh, modelVersion: "old", placeType: "street", placeLabel: "거리", placeSource: "user_confirmed", decided: true,
    tags: [{ tag: "snow", source: "user_confirmed" }, { tag: "rain", source: "model_estimate" }],
    objects: [{ value: "자전거", source: "model_estimate" }],
    note: "눈 오는 길",
  }, fresh);
  assert.equal(merged.placeType, "street");
  assert.equal(merged.placeSource, "user_confirmed");
  assert.equal(merged.objects[0].value, "책");
  assert.equal(merged.objects.some(item => item.value === "자전거"), false);
  assert.equal(merged.tags.some(item => item.tag === "snow"), true);
  assert.equal(merged.tags.some(item => item.tag === "night"), true);
  assert.equal(merged.note, "눈 오는 길");
  assert.equal(merged.modelVersion, "next");
});

test("a dismissed model tag and exclusion survive the next model", () => {
  const merged = mergeObservation({
    ...fresh, modelVersion: "old", dismissedTags: ["night"], dismissedObjects: ["책"], excluded: true, note: "",
  }, fresh);
  assert.equal(merged.tags.some(item => item.tag === "night"), false);
  assert.equal(merged.objects.length, 0);
  assert.equal(merged.excluded, true);
});

test("the same model version does not rewrite a stored edit", () => {
  const existing = { ...fresh, placeType: "street", placeSource: "user_confirmed" };
  assert.equal(mergeObservation(existing, fresh), existing);
});
