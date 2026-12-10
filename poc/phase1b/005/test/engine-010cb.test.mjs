import assert from "node:assert/strict";
import test from "node:test";
import { datasetFrom } from "../engine/life.mjs";
import { buildProfile } from "../engine/profile.mjs";
import { DEFAULT_REVIEW_LIMIT, photoForAssembly, playableEdit } from "../engine/play-facts.mjs";

const life = {
  id: "local-user", birthDate: "1990-05-02", name: "처음", honorific: null, address: null,
  marriage: { state: "not_provided", year: null, name: null },
  children: { state: "not_provided", people: [] },
  places: [], jobs: [], interests: [],
  declined: {}, consent: { parents: "refused", partner: "refused", children: "refused", separation: "refused" },
  relationships: [],
};

test("review offers at most three photos before the user asks for more", () => {
  assert.equal(DEFAULT_REVIEW_LIMIT, 3);
});

test("a stored model estimate is not a fact for a new assembly", () => {
  const edit = playableEdit({
    placeType: "cafe", placeLabel: "카페", placeSource: "model_estimate", decided: true, modelVersion: "old",
    tags: [{ tag: "meal", source: "model_estimate" }, { tag: "night", source: "user_confirmed" }],
    objects: [{ value: "컵", source: "model_estimate" }, { value: "책", source: "user_confirmed" }],
    note: "창가", excluded: false, dismissedTags: ["rain"], dismissedObjects: ["가방"],
  });
  assert.equal(edit.placeType, "unspecified");
  assert.equal(edit.placeSource, "unknown");
  assert.equal(edit.decided, false);
  assert.deepEqual(edit.tags.map(tag => tag.tag), ["night"]);
  assert.deepEqual(edit.objects.map(item => item.value), ["책"]);
  assert.equal(edit.note, "창가");
  assert.deepEqual(edit.dismissedTags, ["rain"]);
  const photo = photoForAssembly({
    id: "p1", capturedAt: "2015-06-01", dateSource: "photo_metadata", placeType: "cafe", explicitTags: ["meal"], objects: [{ value: "컵", source: "model_estimate" }],
  }, {
    placeType: "cafe", placeLabel: "카페", placeSource: "model_estimate",
    tags: [{ tag: "meal", source: "model_estimate" }], objects: [{ value: "컵", source: "model_estimate" }],
  });
  const dataset = datasetFrom({ life, photos: [photo], today: "2026-12-10" });
  const memory = dataset.memories[0];
  assert.equal(memory.placeType, "unspecified");
  assert.equal(memory.fieldSources.placeType, "unknown");
  assert.deepEqual(memory.explicitTags, []);
  assert.deepEqual(memory.objects, []);
  const profile = buildProfile(dataset);
  const record = profile.records.find(item => item.photoRef === "p1");
  assert.equal(record.placeType, "unspecified");
});

test("a place the user confirmed stays a fact, and an empty choice does not invent one", () => {
  const kept = photoForAssembly({ id: "p1", capturedAt: "2015-06-01", dateSource: "user_confirmed" }, {
    placeType: "library", placeLabel: "도서관", placeSource: "user_confirmed",
    tags: [{ tag: "night", source: "user_confirmed" }], objects: [{ value: "책", source: "user_confirmed" }], note: "야간",
  });
  const dataset = datasetFrom({ life, photos: [kept], today: "2026-12-10" });
  assert.equal(dataset.memories[0].placeType, "library");
  assert.equal(dataset.memories[0].fieldSources.placeType, "user_confirmed");
  assert.deepEqual(dataset.memories[0].explicitTags, ["night"]);
  assert.equal(dataset.memories[0].userStatement, "야간");
  const empty = photoForAssembly({ id: "p2", capturedAt: "2015-06-01", dateSource: "photo_metadata" }, {
    placeType: "unspecified", placeLabel: "미분류", placeSource: "user_confirmed",
  });
  const blank = datasetFrom({ life, photos: [empty], today: "2026-12-10" });
  assert.equal(blank.memories[0].placeType, "unspecified");
  assert.equal(blank.memories[0].fieldSources.placeType, "unknown");
});
