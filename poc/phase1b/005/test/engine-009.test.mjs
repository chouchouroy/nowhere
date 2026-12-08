// NOWHERE-009 engine compatibility: theme consent, held works, undated memories, safe life text,
// per-fact references and the withdrawal that follows them. Fixtures are built through datasetFrom, the product path.
import test from "node:test";
import assert from "node:assert/strict";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { blankLife, datasetFrom, changedLifeRefs, lifeFactMap } from "../engine/life.mjs";
import { buildProfile, safeLabel, usableRecords } from "../engine/profile.mjs";
import { loadLibrary } from "../engine/library.mjs";
import { matchStory, storyGates } from "../engine/match.mjs";
import { assemble, assignmentCovers, kidFor } from "../engine/assemble.mjs";
import { verifyPackage } from "../engine/verify.mjs";
import { compileLibrary } from "../run.mjs";

const TODAY = "2026-12-08";
const LIB = join(dirname(fileURLToPath(import.meta.url)), "..", "library");
compileLibrary(LIB);
const library = loadLibrary(LIB);
const story = id => library.stories.find(s => s.id === id);

function life(id, patch = {}) {
  const base = blankLife(id);
  return { ...base, ...patch, consent: { ...base.consent, ...(patch.consent ?? {}) } };
}
const photo = (id, capturedAt, placeType, extra = {}) => ({ id, capturedAt, placeType, placeLabel: placeType, visual: placeType,
  dateSource: capturedAt ? "photo_metadata" : "missing", explicitTags: [], objects: [], ...extra });
const profileOf = (l, photos) => buildProfile(datasetFrom({ life: l, photos, today: TODAY }));

function run(id, profile, { includeHeld = false } = {}) {
  const s = story(id);
  const match = matchStory(s, profile, { presentYear: 2026, variantsPresent: true, includeHeld,
    covers: b => assignmentCovers({ story: s, variantsDoc: library.variants[id], profile, bindings: b, presentYear: 2026 }) });
  if (!match.assemblable) return { match };
  const pkg = assemble({ story: s, variantsDoc: library.variants[id], profile, match, seed: "t", presentYear: 2026, library, today: TODAY });
  return { match, pkg, verdict: verifyPackage(pkg, s, profile, { presentYear: 2026, includeHeld }) };
}

test("a theme work is not matched until its theme is granted, and other works stay playable", () => {
  const kids = { state: "provided", people: [{ id: "c1", name: "봄", birthYear: 2017 }] };
  const photos = [photo("h", "2022-02-05", "home", { explicitTags: ["meal"] })];
  const refused = profileOf(life("u", { birthDate: "1986-06-09", children: kids }), photos);
  const gates = storyGates(story("MS17"), refused);
  assert.ok(gates.codes.some(c => c.code === "consent_required"));
  assert.equal(run("MS17", refused).match.assemblable, false);
  assert.equal(run("MS21", refused).verdict.ok, true, "a theme refusal leaves the everyday work playable");
  const granted = profileOf(life("u", { birthDate: "1986-06-09", children: kids, consent: { children: "granted" } }), photos);
  const { pkg, verdict } = run("MS17", granted);
  assert.equal(verdict.ok, true);
  assert.ok(pkg.lifeRefs.includes("life.consent.children"));
  assert.ok(pkg.lifeRefs.includes("life.child[c1].birthYear"));
});

test("no family information is never read as 'no family'", () => {
  const p = profileOf(life("u", { birthDate: "1990-01-01", consent: { children: "granted", partner: "granted" } }), [photo("h", "2020-01-01", "home")]);
  const codes = storyGates(story("MS16"), p).codes.map(c => c.code);
  assert.deepEqual(codes, ["life_missing"], "missing children is a missing field, not a claim");
  assert.ok(storyGates(story("MS18"), p).codes.some(c => c.code === "life_missing"));
});

test("a held work is excluded even with consent; only the held fixture assembles it", () => {
  const p = profileOf(life("u", { birthDate: "1980-02-02", consent: { separation: "granted" } }), [photo("h", "2019-03-03", "home")]);
  assert.ok(run("MS20", p).match.exclusions.some(e => e.code === "activation_held"));
  const held = run("MS20", p, { includeHeld: true });
  assert.equal(held.verdict.ok, true);
  const strict = verifyPackage(held.pkg, story("MS20"), p, { presentYear: 2026 });
  assert.ok(strict.errors.some(e => e.code === "activation_held"), "the verifier refuses a held package outside the fixture");
});

test("an undated photo plays only in slots that accept it, and no date or age is printed for it", () => {
  const p = profileOf(life("u", { birthDate: "1984-07-30" }), [photo("x", null, "home")]);
  const rec = p.records.find(r => r.memoryId === "x");
  assert.equal(rec.dated, false);
  assert.equal(usableRecords(p, "avoid").some(r => r.memoryId === "x"), false);
  assert.equal(usableRecords(p, "avoid", { undated: true }).some(r => r.memoryId === "x"), true);
  const { pkg, verdict } = run("MS11", p);
  assert.equal(verdict.ok, true);
  const text = JSON.stringify(pkg.chapters);
  assert.doesNotMatch(text, /\d{4}년 \d+월/);
  assert.equal(run("MS12", p).match.assemblable, false, "an age-bound slot never takes an undated photo");
});

test("life text is bound only when safe, and every printed value leaves a reference", () => {
  assert.equal(safeLabel("뜨개질"), "뜨개질");
  for (const bad of ["{{x}}", "a|b", "https://x.y", "열세 글자가 넘는 아주 긴 취미 이름", "@me", "a\u0000b"]) assert.equal(safeLabel(bad), null, bad);
  const p = profileOf(life("u", { birthDate: "1993-02-11", name: "도하", interests: [{ id: "i1", label: "자전거" }] }),
    [photo("m", "2023-01-08", "restaurant", { explicitTags: ["meal"] })]);
  const { pkg, verdict } = run("MS21", p);
  assert.equal(verdict.ok, true);
  assert.ok(pkg.lifeRefs.includes("life.interest[i1]"));
  const unsafe = profileOf(life("u", { birthDate: "1993-02-11", interests: [{ id: "i1", label: "{{rec.date}}" }] }),
    [photo("m", "2023-01-08", "restaurant", { explicitTags: ["meal"] })]);
  assert.equal(unsafe.lifeInfo.interest ?? null, null);
  const plain = run("MS21", unsafe);
  assert.equal(plain.verdict.ok, true);
  assert.equal(plain.pkg.lifeRefs.some(r => r.startsWith("life.interest")), false);
});

test("a child is bound by age at the photo, and an unnamed child is called 아이", () => {
  const l = life("u", { birthDate: "1988-12-12", children: { state: "provided", people: [{ id: "k1", name: null, birthYear: 2015 }] }, consent: { children: "granted" } });
  const p = profileOf(l, [photo("park", "2024-09-09", "park")]);
  assert.equal(kidFor(story("MS16"), p.lifeInfo, p.records.find(r => r.memoryId === "park")).key, "k1");
  const { pkg, verdict } = run("MS16", p);
  assert.equal(verdict.ok, true);
  assert.match(JSON.stringify(pkg.chapters), /아이는 ⟨9⟩살 무렵이었다/);
  assert.equal(pkg.lifeRefs.some(r => r.endsWith(".name")), false);
});

test("changing or removing a referenced fact retires the package; adding one does not", () => {
  const before = life("u", { birthDate: "1986-06-09", marriage: { state: "provided", year: 2014, name: "지원" }, consent: { partner: "granted" } });
  const p = profileOf(before, [photo("c", "2010-03-03", "cafe")]);
  const { pkg } = run("MS18", p);
  const touches = after => changedLifeRefs(before, after, TODAY).some(id => pkg.lifeRefs.includes(id));
  assert.equal(touches({ ...before, interests: [{ id: "i9", label: "등산" }] }), false, "an addition retires nothing");
  assert.equal(touches({ ...before, marriage: { ...before.marriage, name: "지윤" } }), true, "a renamed spouse retires it");
  assert.equal(touches({ ...before, marriage: { state: "declined" } }), true, "a withdrawn marriage retires it");
  assert.equal(touches({ ...before, consent: { ...before.consent, partner: "refused" } }), true, "a withdrawn consent retires it");
  assert.equal(lifeFactMap(before, TODAY)["life.marriage.year"], 2014);
});

test("several chapters may share one life stage when a work allows it", () => {
  const l = life("u", { birthDate: "1986-06-09", marriage: { state: "provided", year: 2014 }, consent: { partner: "granted" } });
  const p = profileOf(l, [photo("a", "2010-03-03", "cafe"), photo("b", "2012-11-20", "street")]);
  const { match, verdict } = run("MS18", p);
  assert.equal(verdict.ok, true);
  assert.deepEqual(Object.keys(match.bindings).sort(), ["first", "second"]);
  const stages = new Set(Object.values(match.bindings).map(id => p.records.find(r => r.memoryId === id).stage));
  assert.equal(stages.size, 1);
});

test("every new work verifies with zero errors and zero warnings for a profile it accepts", () => {
  const l = life("u", { birthDate: "1993-02-11", name: "도하", marriage: { state: "provided", year: 2020 },
    children: { state: "provided", people: [{ id: "c", name: "새봄", birthYear: 2021 }] },
    consent: { parents: "granted", partner: "granted", children: "granted" } });
  const photos = [photo("y", "2001-05-04", "schoolyard"), photo("h", "1997-12-24", "home"), photo("s", "2009-09-12", "street"),
    photo("c", "2016-10-10", "cafe"), photo("m", "2025-01-08", "home", { explicitTags: ["meal"] }), photo("p", "2026-04-20", "park"), photo("u", null, "market")];
  const p = profileOf(l, photos);
  for (const id of ["MS11", "MS12", "MS13", "MS14", "MS15", "MS16", "MS17", "MS18", "MS19", "MS21", "MS22"]) {
    const { match, verdict } = run(id, p);
    assert.ok(match.assemblable, id + " should assemble: " + JSON.stringify(match.exclusions));
    assert.deepEqual(verdict.errors, [], id);
    assert.deepEqual(verdict.warnings, [], id);
  }
});

test("a partly dated photo prints only the year or month it has, and a missing description does not stop the credits", () => {
  const p = profileOf(life("u", { birthDate: "1983-01-01" }), [photo("y", "2011", "home"), photo("ym", "2016-08", "street"), photo("x", "2021-02-14", "unspecified", { visual: undefined })]);
  for (const id of ["MS11", "MS13", "MS22"]) {
    const { match, pkg, verdict } = run(id, p);
    assert.ok(match.assemblable, id);
    assert.equal(verdict.ok, true, id);
    const text = JSON.stringify(pkg.chapters);
    assert.doesNotMatch(text, /2011년 \d+월|2016년 8월 \d+일/, id + " invents precision");
  }
});
