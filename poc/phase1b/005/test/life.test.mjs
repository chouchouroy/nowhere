import assert from "node:assert/strict";
import { test } from "node:test";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { sha256 } from "../engine/sha256.mjs";
import { loadLibrary } from "../engine/library.mjs";
import { buildProfile } from "../engine/profile.mjs";
import { blankLife, datasetFrom, ageOn, interpretCapture, lifeSignals, validateBirth } from "../engine/life.mjs";
import { chooseRepresentatives, dHash, hamming } from "../engine/select.mjs";
import { readObservation } from "../engine/labels.mjs";
import { personalize } from "../engine/personalize.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const library = loadLibrary(join(root, "library"));
const today = "2026-12-08";

test("browser sha256 matches node crypto", () => {
  assert.equal(sha256(""), createHash("sha256").update("").digest("hex"));
  assert.equal(sha256("비가 온 쪽"), createHash("sha256").update("비가 온 쪽").digest("hex"));
});

test("a birth date and optional life facts stay in their own states", () => {
  assert.equal(validateBirth("1990-02-31", today).ok, false);
  assert.equal(ageOn("1990-12-20", "2026-12-08"), 35);
  assert.equal(ageOn("1990-12-20", "2026-12-20"), 36);
  const life = blankLife("u1");
  life.birthDate = "1990-05-02";
  life.name = "민수";
  life.children = { state: "provided", people: [{ name: "하나", birthYear: 2016 }, { name: null, birthYear: 2019 }] };
  life.marriage = { state: "provided", year: 2015, name: "가을" };
  const signals = lifeSignals(life);
  assert.equal(signals.childCount, 2);
  assert.equal(lifeSignals(blankLife()).childCount, null);
  const profile = buildProfile(datasetFrom({ life, today }));
  assert.equal(profile.life.children.people.length, 2);
  assert.equal(profile.facts["life.child[0].birthYear"].source, "user_stated");
  assert.equal(profile.facts["life.marriage.year"].value, 2015);
  assert.equal(Object.values(profile.facts).some(fact => fact.value === "자녀 없음"), false);
});

test("a photo does not become a relative, a job, or a birthday before the user was born", () => {
  const early = interpretCapture({ exifDate: "1980-01-01", birthDate: "1990-05-02", today, mtime: "2024-01-01" });
  assert.equal(early.ownLife, false);
  assert.equal(early.age, null);
  const year = interpretCapture({ exifDate: "2001", birthDate: "1990-05-02", today });
  assert.equal(year.dateUncertainty, "year");
  assert.equal(year.capturedAt, "2001");
  const life = blankLife("u2");
  life.birthDate = "1990-05-02";
  const dataset = datasetFrom({
    life, today, photos: [
      { id: "sha256:early", capturedAt: "1980-01-01", mtime: "2024-04-01", placeType: "home", placeLabel: "집" },
      { id: "sha256:rain", capturedAt: "2005-06-01", placeType: "library", placeLabel: "도서관", explicitTags: ["rain"], visual: "도서관" },
      { id: "sha256:ward", capturedAt: "2010-01-02", placeType: "hospital_corridor", placeLabel: "병원으로 보이는 복도", sensitivity: { kind: "medical", allowed: false } },
    ],
  });
  const profile = buildProfile(dataset);
  const before = profile.records.find(record => record.memoryId === "sha256:early");
  assert.equal(before.matchable, false);
  assert.equal(before.age, null);
  const rain = profile.records.find(record => record.memoryId === "sha256:rain");
  assert.equal(rain.tags.rain[0], "sha256:rain.tag.rain");
  assert.equal(profile.facts["sha256:rain.tag.rain"].source, "model_estimate");
  assert.equal(profile.facts["sha256:rain.visual"].source, "model_estimate");
  assert.notEqual(profile.facts["sha256:rain.visual"].source, "visual_observation");
  assert.equal(rain.workFamily, null);
  assert.equal(profile.records.find(record => record.memoryId === "sha256:ward").matchable, false);
});

test("selection keeps a later visit and spends the budget across stages", () => {
  const gray = new Uint8Array(9 * 8).fill(10);
  gray[0] = 20;
  const hash = dHash(gray);
  assert.equal(hamming(hash, hash), 0);
  const items = [];
  for (let index = 0; index < 80; index++) {
    const stage = index < 70 ? "twenties" : "childhood";
    const day = String((index % 27) + 1).padStart(2, "0");
    items.push({ id: "p" + index, hash: "h" + index, phash: hash, stage, capturedAt: `20${String(10 + (index % 9)).padStart(2, "0")}-${String((index % 12) + 1).padStart(2, "0")}-${day}`, sharpness: index });
  }
  items[0].capturedAt = "2010-06-15T00:00:00Z";
  items.push({ id: "dup", hash: "h0", phash: hash, stage: "twenties", capturedAt: "2010-06-15T00:02:00Z", sharpness: 1 });
  items.push({ id: "later", hash: "later", phash: hash, stage: "thirties", capturedAt: "2020-01-02", sharpness: 3 });
  const picked = chooseRepresentatives(items);
  assert.ok(picked.analyzed.length <= 24);
  assert.ok(picked.analyzed.includes("later"));
  assert.equal(picked.groups.find(group => group.items.some(item => item.id === "dup")).items.length, 2);
  assert.ok(picked.held.includes("dup") || picked.analyzed.includes("dup"));
  assert.ok(picked.analyzed.some(id => items.find(item => item.id === id).stage === "childhood"));
});

test("ordinary photos are not forced into a story, and a real match can assemble", () => {
  const life = blankLife("u3");
  life.birthDate = "1990-05-02";
  const ordinary = buildProfile(datasetFrom({
    life, today, photos: [
      { id: "sha256:home", capturedAt: "2010-04-04", placeType: "home", placeLabel: "집" },
      { id: "sha256:park", capturedAt: "2018-04-04", placeType: "park", placeLabel: "공원" },
    ],
  }));
  const none = personalize({ library, profile: ordinary, presentYear: 2026 });
  assert.equal(none.pkg, null);
  const matched = buildProfile(datasetFrom({
    life, today, photos: [
      { id: "sha256:a", capturedAt: "2005-06-01", placeType: "library", placeLabel: "도서관", explicitTags: ["rain"], visual: "도서관" },
      { id: "sha256:b", capturedAt: "2015-06-01", placeType: "library", placeLabel: "도서관", explicitTags: ["rain"], visual: "도서관" },
    ],
  }));
  const play = personalize({ library, profile: matched, presentYear: 2026 });
  assert.equal(play.story.id, "MS01");
  assert.equal(play.verification.ok, true);
  assert.equal(play.pkg.records.includes("sha256:a") || play.pkg.records.includes("sha256:b"), true);
  const again = personalize({ library, profile: matched, presentYear: 2026 });
  assert.equal(again.pkg.hash, play.pkg.hash);
  const observation = readObservation(
    [{ id: "library", score: 4 }, { id: "home", score: 0.2 }, { id: "unspecified", score: 0.1 }],
    [{ id: "book", score: 3 }, { id: "none", score: 0.2 }],
    [{ id: "rain", score: 3 }, { id: "ordinary", score: 0.2 }, { id: "day", score: 0.1 }],
  );
  assert.equal(observation.scoreKind, "similarity");
  assert.equal(observation.placeType, "library");
  assert.ok(observation.explicitTags.includes("rain"));
  assert.equal(observation.objects[0].source, "model_estimate");
});
