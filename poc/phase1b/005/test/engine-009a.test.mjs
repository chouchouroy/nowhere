// NOWHERE-009-A engine compatibility: prologue flags reach later sections, the two new life tokens,
// flagships that supersede older works only when they can be assembled, child slots, and a lint that
// every play-time flag a scene reads can be set where that scene is played.
import test from "node:test";
import assert from "node:assert/strict";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { blankLife, datasetFrom } from "../engine/life.mjs";
import { buildProfile } from "../engine/profile.mjs";
import { loadLibrary } from "../engine/library.mjs";
import { matchStory, applySupersedes, rankStories } from "../engine/match.mjs";
import { assemble, assignmentCovers, needsKid } from "../engine/assemble.mjs";
import { verifyPackage } from "../engine/verify.mjs";
import { createSession, openChapter, openFinale, choose } from "../engine/play.mjs";

const TODAY = "2026-12-08";
const LIB = join(dirname(fileURLToPath(import.meta.url)), "..", "library");
const library = loadLibrary(LIB);
const story = id => library.stories.find(s => s.id === id);

function life(id, patch = {}) {
  const base = blankLife(id);
  return { ...base, ...patch, consent: { ...base.consent, ...(patch.consent ?? {}) } };
}
const photo = (id, capturedAt, placeType) => ({ id, capturedAt, placeType, placeLabel: placeType, visual: placeType,
  dateSource: capturedAt ? "photo_metadata" : "missing", explicitTags: [], objects: [] });
const profileOf = (l, photos) => buildProfile(datasetFrom({ life: l, photos, today: TODAY }));

function run(id, profile) {
  const s = story(id);
  const match = matchStory(s, profile, { presentYear: 2026, variantsPresent: true,
    covers: b => assignmentCovers({ story: s, variantsDoc: library.variants[id], profile, bindings: b, presentYear: 2026 }) });
  if (!match.assemblable) return { match };
  const pkg = assemble({ story: s, variantsDoc: library.variants[id], profile, match, seed: "t", presentYear: 2026, library, today: TODAY });
  return { match, pkg, verdict: verifyPackage(pkg, s, profile, { presentYear: 2026 }) };
}

function play(pkg, s, picks) {
  const session = createSession(pkg, s);
  const drive = () => { let g = 0; while (session.pendingChoice && g++ < 200) choose(session, picks[session.pendingChoice.id] ?? session.pendingChoice.options[0].id); };
  drive();
  for (const ch of pkg.chapters) { openChapter(session, ch.slot); drive(); }
  openFinale(session); drive();
  return session.log.filter(e => e.text).map(e => e.text).join("\n");
}

const textOf = pkg => JSON.stringify(pkg).replace(/[⟨⟩]/g, "");

const parent = profileOf(life("b", { birthDate: "1962-03-03", consent: { parents: "granted" } }), [photo("m", null, "market")]);
const couple = profileOf(life("d", { birthDate: "1988-01-01", marriage: { state: "provided", year: 2017, name: "민" }, consent: { partner: "granted" } }),
  [photo("c", "2012-02-02", "cafe")]);
const kidLife = life("c", { birthDate: "1983-04-04", children: { state: "provided", people: [{ id: "k1", name: "솔", birthYear: 2014 }] }, consent: { children: "granted" } });
const withKid = profileOf(kidLife, [photo("p", "2019-05-05", "park"), photo("me", "1989-09-09", "home")]);

test("a prologue choice is still known in the finale (MS24)", () => {
  const { pkg, verdict } = run("MS24", parent);
  assert.equal(verdict.ok, true);
  const meal = play(pkg, story("MS24"), { phrase: "meal" });
  const none = play(pkg, story("MS24"), { phrase: "none" });
  const tail = t => t.slice(t.lastIndexOf("다시 당신이다."));
  assert.notEqual(tail(meal), tail(none), "the finale reads the prologue's phrase");
  assert.match(tail(none), /가서 편지해/);
});

test("marriage.after counts the years from the photo to the stated marriage year", () => {
  const { pkg, verdict } = run("MS26", couple);
  assert.equal(verdict.ok, true);
  assert.match(textOf(pkg), /2017년까지 5년이 남았다/);
  assert.ok(pkg.lifeRefs.includes("life.marriage.year"));
});

test("kid.myYear is the year the user was the child's age in the photo", () => {
  const { pkg, verdict } = run("MS25", withKid);
  assert.equal(verdict.ok, true);
  assert.match(textOf(pkg), /1988년쯤/, "born 1983, child aged 5 in 2019, so the user was 5 around 1988");
});

test("kidSlots lets a story bind the user's own childhood photo next to a child photo", () => {
  assert.equal(needsKid(story("MS25"), { id: "photo" }), true);
  assert.equal(needsKid(story("MS25"), { id: "mine" }), false);
  assert.equal(needsKid(story("MS23"), { id: "day" }), false);
  const { match } = run("MS25", withKid);
  assert.equal(match.bindings.photo, "p");
  assert.equal(match.bindings.mine, "me");
});

test("an older work is superseded only when its flagship can be assembled", () => {
  const stories = [{ id: "NEW", supersedes: ["OLD"] }, { id: "OLD" }];
  const result = assemblable => [
    { storyId: "NEW", eligible: assemblable, assemblable, exclusions: [], gated: [], status: {} },
    { storyId: "OLD", eligible: true, assemblable: true, exclusions: [], gated: [], score: 3, playScore: 3, status: {} },
  ];
  const kept = applySupersedes(stories, result(false));
  assert.equal(kept[1].assemblable, true);
  const replaced = applySupersedes(stories, result(true));
  assert.equal(replaced[1].assemblable, false);
  assert.deepEqual(replaced[1].exclusions, [{ code: "superseded", by: "NEW" }]);
  const ranked = rankStories(library.stories, couple, { presentYear: 2026, variants: library.variants,
    coverStory: (s, b) => assignmentCovers({ story: s, variantsDoc: library.variants[s.id], profile: couple, bindings: b, presentYear: 2026 }) });
  assert.equal(ranked.find(r => r.storyId === "MS26").assemblable, true);
  assert.ok(ranked.find(r => r.storyId === "MS18").exclusions.some(e => e.code === "superseded"));
});

test("a refused partner theme hides the flagship and leaves other works playable", () => {
  const refused = profileOf(life("d", { birthDate: "1988-01-01", marriage: { state: "provided", year: 2017, name: "민" } }), [photo("c", "2012-02-02", "cafe")]);
  assert.equal(run("MS26", refused).match.assemblable, false);
  assert.equal(run("MS22", refused).verdict?.ok ?? run("MS11", refused).verdict?.ok, true);
});

test("choices gated behind a non-first option are still compared (MS23 found and days)", () => {
  const p = profileOf(life("a", { birthDate: "1987-01-01" }), [photo("y", "1998-06-14", "park")]);
  const { verdict } = run("MS23", p);
  assert.equal(verdict.ok, true);
  assert.deepEqual(verdict.errors.filter(e => e.code === "choice_without_play_difference"), []);
  assert.deepEqual(verdict.warnings.filter(w => w.code === "choice_without_downstream_effect"), []);
});

test("MS22 reads the choices from all three chapters in their downstream scenes", () => {
  const profile = profileOf(life("archive", { birthDate: "1987-01-01" }),
    [photo("first", "1998-06-14", "park"), photo("second", "2010-03-21", "street"), photo("lost", null, "home")]);
  const { pkg, verdict } = run("MS22", profile);
  assert.equal(verdict.ok, true);
  const transcript = play(pkg, story("MS22"), { first: "blank", second: "detail", lost: "keep" });
  assert.match(transcript, /이번에도 기억나지 않으셔도 됩니다/);
  assert.match(transcript, /기억나지 않음 칸에 하나 들어갔습니다/);
  assert.match(transcript, /비닐에 넣은 작은 것도 같이 들어갔습니다/);
  assert.match(transcript, /그 방은 시계가 없습니다/);
});

// Lint. A play-time condition on a local flag must be readable where it is played: the flag must be set by a choice in
// the same slot's beats or in the prologue (prologue flags are carried); the finale also sees the hidden section's flags. MS15 0.1.1 read a flag no choice set; this would have caught it.
function walk(blocks, visit) {
  for (const b of blocks ?? []) {
    visit(b);
    walk(b.then, visit); walk(b.else, visit);
    for (const o of b.choice?.options ?? []) walk(o.then, visit);
  }
}
function condFlags(cond, out) {
  if (!cond || typeof cond !== "object") return out;
  if (cond.flag && !cond.of) out.add(cond.flag);
  for (const v of Object.values(cond)) if (typeof v === "object") condFlags(v, out);
  return out;
}
function scan(variants) {
  const sets = new Set(), reads = new Set();
  for (const v of variants) walk(v.body, b => {
    for (const o of b.choice?.options ?? []) for (const k of Object.keys(o.set ?? {})) sets.add(k);
    if (b.if) condFlags(b.if, reads);
  });
  return { sets, reads };
}

test("every local flag a scene reads is set in the same section or the prologue", () => {
  const problems = [];
  for (const s of library.stories) {
    const doc = library.variants[s.id];
    if (!doc) continue;
    const byBeat = beat => doc.variants.filter(v => v.beat === beat);
    const prologue = scan((s.frame?.prologue ?? []).flatMap(byBeat));
    const hidden = scan((s.frame?.hidden ?? []).flatMap(byBeat));
    const sections = [
      ...s.slots.map(slot => ({ name: slot.id, variants: slot.beats.flatMap(byBeat) })),
      ...["hidden", "finale"].map(k => ({ name: k, variants: (s.frame?.[k] ?? []).flatMap(byBeat) })),
      { name: "prologue", variants: (s.frame?.prologue ?? []).flatMap(byBeat) },
    ];
    for (const section of sections) {
      const { sets, reads } = scan(section.variants);
      const carried = section.name === "finale" ? hidden.sets : new Set();
      for (const f of reads) if (!sets.has(f) && !prologue.sets.has(f) && !carried.has(f)) problems.push(`${s.id}:${section.name}:${f}`);
    }
  }
  // Preserve the versioned 005 baseline and held MS20.
  assert.deepEqual(problems.sort(), ["MS01:finale:outcome", "MS20:finale:evening", "MS20:finale:morning"]);
});
