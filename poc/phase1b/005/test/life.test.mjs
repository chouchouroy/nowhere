import assert from "node:assert/strict";
import { test } from "node:test";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { sha256 } from "../engine/sha256.mjs";
import { loadLibrary } from "../engine/library.mjs";
import { buildProfile } from "../engine/profile.mjs";
import { blankLife, datasetFrom, ageOn, interpretCapture, lifeSignals, validateBirth, validateYear } from "../engine/life.mjs";
import { chooseRepresentatives, dHash, groupPhotos, hamming } from "../engine/select.mjs";
import { resumeDecision } from "../engine/resume.mjs";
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

test("several life entries keep their own fact ids, and a refused field stays unstated", () => {
  const life = blankLife("u4");
  life.birthDate = "1990-05-02";
  life.honorific = "너";
  life.jobs = [{ id: "edit", label: "편집", year: 2011 }, { id: "drive", label: "운전", year: 2016 }];
  life.places = [{ id: "busan", label: "부산" }, { id: "suwon", label: "수원" }];
  life.interests = [{ id: "walk", label: "산책" }, { id: "read", label: "독서" }];
  life.children = { state: "declined", people: [] };
  const profile = buildProfile(datasetFrom({ life, today }));
  assert.equal(profile.facts["life.job[edit].label"].value, "편집");
  assert.equal(profile.facts["life.job[drive].year"].value, 2016);
  assert.equal(profile.facts["life.place[busan]"].value, "부산");
  assert.equal(profile.facts["life.place[suwon]"].value, "수원");
  assert.equal(profile.facts["life.interest[walk]"].value, "산책");
  assert.equal(profile.facts["life.honorific"].value, "너");
  assert.equal(profile.facts["life.job"], undefined);
  assert.equal(Object.values(profile.facts).some(fact => String(fact.value).includes("자녀")), false);
  assert.equal(validateYear(2031, today).ok, false);
  assert.equal(validateYear(1989, today, { notBefore: 1990 }).ok, false);
  assert.equal(validateYear(2015, today, { notBefore: 1990 }).year, 2015);
  const signals = lifeSignals(life);
  assert.equal(signals.childrenDeclined, true);
  assert.equal(signals.childCount, null);
  assert.equal(signals.childrenNotApplicable, false);
});

test("a shared calendar day without a clock is not a ten-minute burst", () => {
  const same = { phash: "ab", stage: "twenties", sharpness: 1, timePrecision: "day" };
  const groups = groupPhotos([
    { ...same, id: "morning", hash: "a", capturedAt: "2010-06-15" },
    { ...same, id: "evening", hash: "b", capturedAt: "2010-06-15" },
    { id: "burst", hash: "c", phash: "ab", capturedAt: "2010-06-15T09:00:00", timePrecision: "instant", sharpness: 2 },
    { id: "burst2", hash: "d", phash: "ab", capturedAt: "2010-06-15T09:04:00", timePrecision: "instant", sharpness: 3 },
    { id: "later-year", hash: "e", phash: "ab", capturedAt: "2019-06-15T09:00:00", timePrecision: "instant", sharpness: 4 },
  ]);
  assert.equal(groups.find(group => group.items.some(item => item.id === "morning")).items.length, 1);
  assert.equal(groups.find(group => group.items.some(item => item.id === "burst")).items.length, 2);
  assert.equal(groups.find(group => group.items.some(item => item.id === "later-year")).items.length, 1);
});

test("adding another story does not retire a saved package of an unchanged story", () => {
  assert.equal(resumeDecision({
    storyVersion: "0.1.0", storedStoryVersion: "0.1.0", storyHash: "abc", storedStoryHash: "abc",
    engineVersion: "0.2.0", storedEngineVersion: "0.2.0",
  }), "ok");
  assert.equal(resumeDecision({
    storyVersion: "0.1.0", storedStoryVersion: "0.1.0", storyHash: "abc", storedStoryHash: null,
    engineVersion: "0.2.0", storedEngineVersion: "0.2.0",
  }), "ok");
  assert.equal(resumeDecision({
    storyVersion: "0.2.0", storedStoryVersion: "0.1.0", storyHash: "abc", storedStoryHash: "abc",
    engineVersion: "0.2.0", storedEngineVersion: "0.2.0",
  }), "ok");
  assert.equal(resumeDecision({
    storyVersion: "0.1.0", storedStoryVersion: "0.1.0", storyHash: "changed", storedStoryHash: "abc",
    engineVersion: "0.2.0", storedEngineVersion: "0.2.0",
  }), "ok");
  assert.equal(resumeDecision({
    storyVersion: "0.1.0", storedStoryVersion: "0.1.0", storyHash: "abc", storedStoryHash: "abc",
    engineVersion: "0.3.0", storedEngineVersion: "0.2.0",
  }), "mismatch");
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
  // The 005 library has no work for two ordinary photos, and it still forces none.
  const baseline = { ...library, stories: library.stories.filter(s => Number(s.id.slice(2)) <= 10) };
  const none = personalize({ library: baseline, profile: ordinary, presentYear: 2026 });
  assert.equal(none.pkg, null);
  // NOWHERE-009 added works written for ordinary photos. One of those may play; nothing else is forced.
  const ordinaryWorks = new Set(["MS11", "MS13", "MS22"]);
  const some = personalize({ library, profile: ordinary, presentYear: 2026 });
  assert.ok(some.pkg === null || ordinaryWorks.has(some.story.id), some.story?.id);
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
