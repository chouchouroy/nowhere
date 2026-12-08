import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { compileScene } from "../engine/scene.mjs";
import { loadLibrary, readText, sha256 } from "../engine/library.mjs";
import { buildProfile, usableRecords } from "../engine/profile.mjs";
import { matchStory, rankStories } from "../engine/match.mjs";
import { assemble } from "../engine/assemble.mjs";
import { verifyPackage } from "../engine/verify.mjs";
import { josa, fillText } from "../engine/text.mjs";
import { similarityReport } from "../engine/similarity.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const LIB = join(HERE, "..", "library");
const DATA = join(HERE, "..", "..", "..", "phase1a", "memories");
const library = loadLibrary(LIB);
test("compiled scene fixtures match the checked-in sources", () => {
  for (const file of readdirSync(join(LIB, "variants")).filter(name => name.endsWith(".scene"))) {
    const source = readText(join(LIB, "variants", file));
    const doc = library.variants[file.slice(0, -6)];
    assert.equal(doc?.sourceSha256, sha256(source), file);
    assert.deepEqual(doc.variants, JSON.parse(JSON.stringify(compileScene(source, file))), file);
  }
});
const story = id => library.stories.find(s => s.id === id);
const dataset = k => JSON.parse(readFileSync(join(DATA, `dataset-${k}.json`), "utf8"));
const P = { A: buildProfile(dataset("a")), B: buildProfile(dataset("b")), C: buildProfile(dataset("c")) };

function build(storyId, profile, opts = {}) {
  const s = story(storyId);
  const match = matchStory(s, profile, { presentYear: 2026, pins: opts.pins ?? {} });
  const variantsDoc = opts.variantsDoc ?? library.variants[storyId];
  const pkg = assemble({ story: s, variantsDoc, profile, match, seed: opts.seed ?? "t", library, frozen: opts.frozen, played: opts.played });
  return { s, match, pkg, v: verifyPackage(pkg, s, profile, { frozen: opts.frozen, played: opts.played }) };
}

const PLAYABLE = [["A", "MS01"], ["A", "MS07"], ["B", "MS07"], ["C", "MS04"]];

test("every playable pairing assembles and passes structural verification", () => {
  for (const [u, id] of PLAYABLE) {
    const { v, match } = build(id, P[u]);
    assert.equal(match.eligible, true, u + id);
    assert.deepEqual(v.errors, [], u + id);
    assert.deepEqual(v.warnings, [], u + id);
  }
});

test("assembly is deterministic and independent of seed when no tie exists", () => {
  for (const [u, id] of PLAYABLE) {
    assert.equal(build(id, P[u]).pkg.hash, build(id, P[u]).pkg.hash);
    const a = build(id, P[u], { seed: "x" }).pkg, b = build(id, P[u], { seed: "y" }).pkg;
    assert.deepEqual(a.chapters, b.chapters);
  }
});

test("restricted and avoided sensitive memories are never bound", () => {
  for (const s of library.stories) {
    for (const [u, banned] of [["A", ["mem-a-09", "mem-a-05"]], ["B", ["mem-b-03"]], ["C", ["mem-c-03"]]]) {
      const m = matchStory(s, P[u], { presentYear: 2026 });
      for (const id of banned) assert.ok(!Object.values(m.bindings).includes(id), `${s.id} bound ${id}`);
    }
  }
  for (const [u, id] of PLAYABLE) {
    const { pkg } = build(id, P[u]);
    const usable = new Set(usableRecords(P[u], "avoid").map(r => r.memoryId));
    for (const m of pkg.records) assert.ok(usable.has(m));
  }
});

test("no chapter is placed inside a recorded gap", () => {
  for (const [u, id] of PLAYABLE) {
    const { pkg } = build(id, P[u]);
    for (const c of pkg.chapters) for (const g of P[u].gaps)
      assert.ok(!(c.date >= g.startDate && c.date <= g.endDate), `${u}${id} ${c.slot} in ${g.id}`);
  }
});

test("record values are copied verbatim and every record card is a usable memory", () => {
  const { pkg } = build("MS07", P.B);
  const text = JSON.stringify(pkg);
  assert.ok(text.includes("⟨반사 조끼⟩와 ⟨종이컵 라면⟩"));
  assert.ok(text.includes("⟨물류창고⟩"));
  const cards = [...text.matchAll(/"record":"(mem-[a-z0-9-]+)"/g)].map(m => m[1]);
  assert.ok(cards.length >= 2);
  for (const c of cards) assert.ok(P.B.records.some(r => r.memoryId === c && !r.restricted));
});

test("the same story differs by record across users: variant, evidence type and chapter count", () => {
  const a = build("MS07", P.A).pkg, b = build("MS07", P.B).pkg;
  const pick = (p, beat) => p.chapters.flatMap(c => c.beats).find(x => x.beat === beat).variant;
  assert.equal(pick(a, "shift.open"), "shift.open.library");
  assert.equal(pick(b, "shift.open"), "shift.open.warehouse");
  assert.equal(pick(a, "shift.evidence"), "shift.evidence.after");
  assert.equal(pick(b, "shift.evidence"), "shift.evidence.direct");
  assert.equal(pick(a, "before.evidence"), "before.evidence.paper");
  assert.equal(pick(b, "before.evidence"), "before.evidence.cloth");
  assert.equal(a.chapters.length, 3);
  assert.equal(b.chapters.length, 2);
  assert.equal(a.chapters.find(c => c.slot === "before").ages.jin, 11);
  assert.equal(b.chapters.find(c => c.slot === "before").ages.jin, 16);
});

test("a played chapter stays frozen when memories are added", () => {
  const first = build("MS01", P.A).pkg;
  const ds = dataset("a");
  ds.memories.push({ ...ds.memories.find(m => m.id === "mem-a-04"), id: "mem-a-90", capturedAt: "1997-07-02", ageAtCapture: 9,
    placeLabel: "마을버스", visual: "비 오는 창문에 붙은 손바닥 자국.", objects: ["창문"], userStatement: null, photoRef: "photo-a-90" });
  const grown = buildProfile(ds);
  const played = ["d1", "d2"];
  const pins = { d1: "mem-a-04", d2: "mem-a-08" };
  const { pkg, v } = build("MS01", grown, { frozen: first, played, pins });
  for (const s of played) assert.equal(pkg.chapters.find(c => c.slot === s).hash, first.chapters.find(c => c.slot === s).hash);
  assert.ok(pkg.records.includes("mem-a-90"), "the new memory joins an unplayed slot");
  assert.equal(pkg.chapters.length, 4);
  assert.deepEqual(v.errors, []);
});

test("a played chapter stays frozen when the library text changes", () => {
  const first = build("MS07", P.B).pkg;
  const edited = structuredClone(library.variants.MS07);
  for (const v of edited.variants) if (v.id === "shift.open.warehouse" || v.id === "before.count") v.body.unshift({ n: "개정 문장." });
  const frozen = build("MS07", P.B, { frozen: first, played: ["shift"], variantsDoc: edited });
  const loose = build("MS07", P.B, { variantsDoc: edited });
  const shift = p => p.chapters.find(c => c.slot === "shift").hash;
  const before = p => p.chapters.find(c => c.slot === "before").hash;
  assert.equal(shift(frozen.pkg), shift(first));
  assert.notEqual(shift(loose.pkg), shift(first));
  assert.notEqual(before(frozen.pkg), before(first));
  assert.deepEqual(frozen.v.errors, []);
});

test("a played chapter whose memory is withdrawn is marked withdrawn, never rewritten", () => {
  const first = build("MS01", P.A).pkg;
  const reduced = buildProfile(dataset("a"), { exclude: ["mem-a-04"] });
  const { pkg } = build("MS01", reduced, { frozen: first, played: ["d1"], pins: { d1: "mem-a-04" } });
  const d1 = pkg.chapters.find(c => c.slot === "d1");
  assert.equal(d1.withdrawn, true);
  assert.equal(d1.reason, "memory_no_longer_usable");
  assert.ok(!pkg.records.includes("mem-a-04"));
  const credits = JSON.stringify(pkg.frame.finale);
  assert.ok(!credits.includes("mem-a-04"));
});

test("a story needing a missing memory type is excluded with a reason", () => {
  const b = Object.fromEntries(rankStories(library.stories, P.B, { presentYear: 2026 }).map(r => [r.storyId, r]));
  assert.equal(b.MS01.eligible, false);
  assert.equal(b.MS04.eligible, false);
  assert.ok(b.MS04.exclusions.some(e => e.code === "required_slot_unfilled"));
  const c = Object.fromEntries(rankStories(library.stories, P.C, { presentYear: 2026 }).map(r => [r.storyId, r]));
  assert.equal(c.MS07.eligible, false);
});

test("repeat prevention excludes a played story and penalizes the same twist", () => {
  const s = story("MS01");
  const r = rankStories(library.stories, P.A, { presentYear: 2026, history: [{ storyId: "MS01", twist: s.taxonomy.twist }] });
  assert.equal(r.find(x => x.storyId === "MS01").eligible, false);
  assert.ok(r.find(x => x.storyId === "MS01").exclusions.some(e => e.code === "already_played"));
});

test("title words outside the finale are caught", () => {
  const { s, pkg } = build("MS07", P.B);
  const bad = structuredClone(pkg);
  bad.chapters[0].beats[0].blocks.push({ n: "어디에도 없는 곳이었다." });
  assert.ok(verifyPackage(bad, s, P.B).errors.some(e => e.code === "title_leak"));
  const early = structuredClone(pkg);
  early.chapters[0].beats[0].blocks.push({ title: true });
  assert.ok(verifyPackage(early, s, P.B).errors.some(e => e.code === "title_outside_finale"));
});

test("a payoff before its plant is caught, a guarded payoff is not", () => {
  const { s, pkg } = build("MS07", P.B);
  const bad = structuredClone(pkg);
  bad.chapters.find(c => c.slot === "before").beats[0].blocks.unshift({ payoff: "K-repair-tag" });
  assert.ok(verifyPackage(bad, s, P.B).errors.some(e => e.code === "payoff_before_plant" && e.clue === "K-repair-tag"));
  const ok = structuredClone(pkg);
  ok.chapters.find(c => c.slot === "before").beats[0].blocks.unshift({ if: { clue: "K-repair-tag" }, then: [{ payoff: "K-repair-tag" }], else: [] });
  assert.ok(!verifyPackage(ok, s, P.B).errors.some(e => e.code === "payoff_before_plant"));
});

test("a choice with identical options is caught", () => {
  const { s, pkg } = build("MS07", P.B);
  const bad = structuredClone(pkg);
  const beat = bad.chapters.find(c => c.slot === "before").beats.find(b => b.beat === "before.choice");
  const ch = beat.blocks.find(b => b.choice).choice;
  ch.options[1].set = { ...ch.options[0].set };
  assert.ok(verifyPackage(bad, s, P.B).errors.some(e => e.code === "indistinct_options"));
});

test("hidden stage is reachable but not automatic for every playable pairing", () => {
  for (const [u, id] of PLAYABLE) {
    const { v } = build(id, P[u]);
    assert.equal(v.stats.hiddenReachable, true, u + id);
    assert.ok(!v.warnings.some(w => w.code === "hidden_trivial"), u + id);
  }
});

test("stories without authored variants are not assembled", () => {
  const s = story("MS10");
  const match = matchStory(s, P.A, { presentYear: 2026 });
  assert.throws(() => assemble({ story: s, variantsDoc: library.variants.MS10, profile: P.A, match, library }), /No authored variants/);
});

test("Korean particles follow the final consonant", () => {
  assert.equal(josa("물류창고", "을"), "물류창고를");
  assert.equal(josa("도서관", "을"), "도서관을");
  assert.equal(josa("손목띠", "이"), "손목띠가");
  assert.equal(josa("삼각김밥", "과"), "삼각김밥과");
  assert.equal(josa("반사 조끼", "과"), "반사 조끼와");
  assert.equal(josa("도서관", "으로"), "도서관으로");
  assert.equal(josa("교실", "으로"), "교실로");
  assert.equal(josa("2016", "은"), "2016은");
  const r = fillText("{{rec.placeLabel|은}}", { refs: { rec: P.B.records.find(x => x.memoryId === "mem-b-02") }, facts: P.B.facts, ages: {} });
  assert.equal(r.text, "⟨물류창고⟩는");
  assert.deepEqual(r.refs, ["mem-b-02.placeLabel"]);
});

test("scene compiler parses nesting and rejects bad indentation", () => {
  const ok = compileScene(["=== x", "beat: b", "---", ". 하나", "@choice c | 고른다", "  - p | 가 | {\"k\": 1}", "    . 둘", "  - q | 나 | {\"k\": 2}", "    @if {\"flag\": \"k\", \"eq\": 2}", "      . 셋"].join("\n"));
  assert.equal(ok[0].body[1].choice.options.length, 2);
  assert.equal(ok[0].body[1].choice.options[1].then[0].if.flag, "k");
  assert.throws(() => compileScene(["=== x", "beat: b", "---", "   . 들여쓰기 오류"].join("\n")), /unexpected indent/);
});

test("similarity screening reports no duplicate twist across the library", () => {
  const r = similarityReport(library.stories);
  assert.equal(r.pairs.filter(p => p.sameTwist).length, 0);
  assert.equal(Object.keys(r.distribution.twist).length, library.stories.length);
});
