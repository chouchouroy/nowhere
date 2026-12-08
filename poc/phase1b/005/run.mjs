// NOWHERE-005 experiment run. Deterministic. No network, no model call.
//   node run.mjs            compile scenes, match, assemble, verify, render into runs/v0.2.0/
import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { compileScene } from "./engine/scene.mjs";
import { loadLibrary, sha256, hashOf, readText } from "./engine/library.mjs";
import { buildProfile } from "./engine/profile.mjs";
import { rankStories, matchStory, pickPlayable, MATCH_VERSION, WEIGHTS, SCORE_KIND } from "./engine/match.mjs";
import { assemble, assignmentCovers, ENGINE_VERSION } from "./engine/assemble.mjs";
import { verifyPackage } from "./engine/verify.mjs";
import { renderPackage, renderTemplate } from "./engine/render.mjs";
import { similarityReport } from "./engine/similarity.mjs";
import { LEXICON_VERSION } from "./engine/lexicon.mjs";
import { runGeneralization } from "./generalize.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const LIB = join(HERE, "library");
const OUT = join(HERE, "runs", "v0.2.0");
const DATA = join(HERE, "..", "..", "phase1a", "memories");
const SEED = "nowhere-005-seed-0";
const PRESENT_YEAR = 2026;

export function compileLibrary(libDir = LIB) {
  const dir = join(libDir, "variants");
  const compiled = [];
  for (const f of readdirSync(dir).filter(f => f.endsWith(".scene")).sort()) {
    const source = readText(join(dir, f));
    const storyId = f.replace(/\.scene$/, "");
    const doc = { schema: "nowhere.scene-variants/0.1", storyId, source: "variants/" + f, sourceSha256: sha256(source),
      variants: compileScene(source, f) };
    const output = join(dir, storyId + ".json");
    const compiledText = JSON.stringify(doc, null, 1) + "\n";
    if (!existsSync(output) || readText(output) !== compiledText) writeFileSync(output, compiledText);
    compiled.push({ storyId, variants: doc.variants.length });
  }
  return compiled;
}

export function loadUsers() {
  return ["a", "b", "c"].map(k => {
    const raw = readText(join(DATA, `dataset-${k}.json`));
    const dataset = JSON.parse(raw);
    return { key: k.toUpperCase(), dataset, sha256: sha256(raw), profile: buildProfile(dataset) };
  });
}

const write = (rel, data) => {
  const file = join(OUT, rel);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, typeof data === "string" ? data : JSON.stringify(data, null, 1) + "\n");
  return { path: rel, sha256: sha256(readText(file)) };
};

function lines(pkg) {
  const out = [];
  const walk = bs => bs.forEach(b => {
    if (b.n != null) out.push(b.n); if (b.t != null) out.push(b.s + ": " + b.t); if (b.cue != null) out.push("~" + b.cue);
    if (b.record) out.push("RECORD " + b.record);
    if (b.choice) b.choice.options.forEach(o => walk(o.then));
    if (b.if) { walk(b.then); walk(b.else ?? []); }
  });
  pkg.chapters.filter(c => !c.withdrawn).forEach(c => c.beats.forEach(b => walk(b.blocks)));
  return out;
}

function compare(pa, pb, story, ua, ub) {
  const la = new Set(lines(pa)), lb = new Set(lines(pb));
  const shared = [...la].filter(x => lb.has(x)).length;
  const beats = [];
  for (const slot of story.slots) for (const beat of slot.beats) {
    const a = pa.chapters.find(c => c.slot === slot.id)?.beats.find(b => b.beat === beat);
    const b = pb.chapters.find(c => c.slot === slot.id)?.beats.find(b => b.beat === beat);
    beats.push({ slot: slot.id, beat, a: a?.variant ?? null, b: b?.variant ?? null, sameVariant: !!a && a?.variant === b?.variant });
  }
  const chapters = story.slots.map(s => {
    const a = pa.chapters.find(c => c.slot === s.id), b = pb.chapters.find(c => c.slot === s.id);
    const side = (c, u) => c ? { memoryId: c.memoryId, date: c.date, stage: c.stage, place: u.profile.facts[c.memoryId + ".placeLabel"].value, ages: c.ages } : null;
    return { slot: s.id, a: side(a, ua), b: side(b, ub) };
  });
  return { storyId: story.id, users: [ua.key, ub.key], lineCount: { a: la.size, b: lb.size }, sharedLines: shared,
    sharedLineRatio: Math.round(shared / Math.max(la.size, lb.size) * 1000) / 1000,
    sameVariantBeats: beats.filter(b => b.sameVariant).length, beats, chapters,
    frameShared: "프롤로그, 히든, 엔딩의 저작 문장은 두 사용자에게 같다. 크레딧 항목과 사건 목록은 각자의 기록으로 채워진다." };
}

function compareMd(cmp, pa, pb, story, ua, ub) {
  const L = [`# ${story.title} · 같은 작품, 두 사용자 (${cmp.users.join(" / ")})`, "",
    "> 자동 생성 비교표. 두 조립본은 같은 작품 정의와 같은 변형 라이브러리, 같은 시드에서 나왔다. 차이는 전부 사용자 기록에서 왔다.", "",
    "## 장과 기억", "", `| 장 | ${ua.key} | ${ub.key} |`, "|---|---|---|"];
  for (const c of cmp.chapters) {
    const cell = s => s ? `${s.memoryId} · ${s.date} · ⟨${s.place}⟩ · ${Object.entries(s.ages).map(([k, v]) => story.characters[k].name + " " + v).join(", ")}` : "장 없음";
    L.push(`| ${c.slot} | ${cell(c.a)} | ${cell(c.b)} |`);
  }
  L.push("", "## 비트별 선택된 변형", "", `| 장 | 비트 | ${ua.key} | ${ub.key} | 같은 변형 |`, "|---|---|---|---|---|");
  for (const b of cmp.beats) L.push(`| ${b.slot} | ${b.beat} | ${b.a ?? "—"} | ${b.b ?? "—"} | ${b.sameVariant ? "예" : "아니오"} |`);
  L.push("", "## 측정", "",
    `- 장 본문의 서로 다른 문장 줄: ${ua.key} ${cmp.lineCount.a}줄, ${ub.key} ${cmp.lineCount.b}줄`,
    `- 두 조립본에 똑같이 나오는 줄: ${cmp.sharedLines}줄 (긴 쪽 대비 ${(cmp.sharedLineRatio * 100).toFixed(1)}%)`,
    `- 같은 변형이 쓰인 비트: ${cmp.sameVariantBeats} / ${cmp.beats.filter(b => b.a && b.b).length} (두 사람 모두 있는 비트 기준)`,
    `- ${cmp.frameShared}`, "",
    "줄이 같다는 것은 문장이 같다는 뜻이다. 같은 변형이라도 토큰과 조립 조건 블록 때문에 줄이 달라질 수 있다. 이 수치는 차이의 양을 보여 줄 뿐 차이의 질을 말하지 않는다.", "");
  return L.join("\n");
}

export function run() {
  rmSync(OUT, { recursive: true, force: true });
  const compiled = compileLibrary();
  const library = loadLibrary(LIB);
  const users = loadUsers();
  const files = [];
  const storyById = Object.fromEntries(library.stories.map(s => [s.id, s]));

  // 1. matching matrix with reasons
  const matrix = {};
  for (const u of users) {
    const ranked = rankStories(library.stories, u.profile, { presentYear: PRESENT_YEAR, variants: library.variants,
      coverStory: (story, bindings) => assignmentCovers({ story, variantsDoc: library.variants[story.id], profile: u.profile, bindings, presentYear: PRESENT_YEAR }) });
    matrix[u.key] = ranked.map(r => ({ ...r, authoredVariants: !!library.variants[r.storyId] }));
  }
  files.push(write("matching.json", { matchVersion: MATCH_VERSION, weights: WEIGHTS, scoreKind: SCORE_KIND, lexiconVersion: LEXICON_VERSION,
    scoreMeaning: "규칙 기반 상대 적합도다. 개인화 성공 확률이나 정확도가 아니다.",
    libraryHash: library.hash, presentYear: PRESENT_YEAR, users: Object.fromEntries(users.map(u => [u.key, { userId: u.profile.userId, datasetSha256: u.sha256 }])), matrix }));

  // 2. selection: a high condition score does not assemble a story that has no covering variants.
  const selection = {};
  for (const u of users) {
    const picked = pickPlayable(matrix[u.key]);
    selection[u.key] = {
      bestConditions: picked.bestConditions?.storyId ?? null,
      conditionScore: picked.bestConditions?.score ?? null,
      playable: picked.chosen?.storyId ?? null,
      playScore: picked.chosen?.score ?? null,
      scoreKind: SCORE_KIND,
      skippedUnassemblable: picked.skippedUnassemblable,
      runnerUp: matrix[u.key].filter(r => r.assemblable && r.storyId !== picked.chosen?.storyId)[0]?.storyId ?? null,
      excluded: matrix[u.key].filter(r => !r.eligible).map(r => ({ storyId: r.storyId, exclusions: r.exclusions })),
      releasable: false, releaseBlock: "REVIEW REQUIRED",
    };
  }
  for (const u of users) {
    const firstId = selection[u.key].playable;
    if (!firstId) { selection[u.key].afterFirst = []; continue; }
    const first = storyById[firstId];
    const next = rankStories(library.stories, u.profile, { presentYear: PRESENT_YEAR, variants: library.variants,
      coverStory: (story, bindings) => assignmentCovers({ story, variantsDoc: library.variants[story.id], profile: u.profile, bindings, presentYear: PRESENT_YEAR }),
      history: [{ storyId: first.id, twist: first.taxonomy.twist }] });
    selection[u.key].afterFirst = next.filter(r => r.assemblable).slice(0, 3).map(r => ({ storyId: r.storyId, score: r.score, repeatPenalty: r.components.repeatPenalty }));
  }
  files.push(write("selection.json", selection));

  // 3. assemble, verify, render
  const jobs = users.filter(u => selection[u.key].playable).map(u => ({ user: u, storyId: selection[u.key].playable, purpose: "best" }));
  jobs.push({ user: users[0], storyId: "MS07", purpose: "comparison" });
  const packages = {};
  const summary = [];
  for (const job of jobs) {
    const story = storyById[job.storyId];
    const match = matchStory(story, job.user.profile, { presentYear: PRESENT_YEAR, variantsPresent: true,
      covers: bindings => assignmentCovers({ story, variantsDoc: library.variants[story.id], profile: job.user.profile, bindings, presentYear: PRESENT_YEAR }) });
    const args = { story, variantsDoc: library.variants[story.id], profile: job.user.profile, match, seed: SEED, presentYear: PRESENT_YEAR, library };
    const pkg = assemble(args);
    const again = assemble(args);
    const otherSeed = assemble({ ...args, seed: "nowhere-005-seed-1" });
    const verification = verifyPackage(pkg, story, job.user.profile, { presentYear: PRESENT_YEAR });
    const name = `${job.user.key}-${story.id}`;
    packages[name] = { pkg, story, user: job.user };
    files.push(write(`packages/${name}.json`, pkg));
    files.push(write(`verification/${name}.json`, verification));
    files.push(write(`rendered/${name}.play.md`, renderPackage(pkg, story, job.user.profile, verification)));
    summary.push({ package: name, purpose: job.purpose, score: match.score, hash: pkg.hash, deterministic: pkg.hash === again.hash,
      otherSeedSameContent: hashOf([pkg.chapters, pkg.frame]) === hashOf([otherSeed.chapters, otherSeed.frame]), ok: verification.ok, errors: verification.errors.length,
      warnings: verification.warnings.map(w => w.code), stats: verification.stats,
      chapters: pkg.chapters.map(c => c.slot + ":" + c.memoryId + (c.secondary ? "+" + c.secondary : "")) });
  }
  for (const id of Object.keys(library.variants).filter(k => library.variants[k]))
    files.push(write(`rendered/${id}.template.md`, renderTemplate(storyById[id], library.variants[id])));

  // 4. same work, two users
  const a = packages["A-MS07"], b = packages["B-MS07"];
  const cmp = compare(a.pkg, b.pkg, storyById.MS07, a.user, b.user);
  files.push(write("comparison/MS07-A-vs-B.json", cmp));
  files.push(write("comparison/MS07-A-vs-B.md", compareMd(cmp, a.pkg, b.pkg, storyById.MS07, a.user, b.user)));

  // 5. library: similarity and size
  files.push(write("similarity.json", similarityReport(library.stories)));
  const size = {};
  for (const [rel] of Object.entries(library.files)) {
    const buf = readFileSync(join(LIB, rel));
    size[rel] = { bytes: buf.length, gzip: gzipSync(buf).length };
  }
  const variantCounts = Object.fromEntries(Object.entries(library.variants).map(([k, v]) => [k, v ? v.variants.length : 0]));
  const total = Object.values(size).reduce((n, x) => ({ bytes: n.bytes + x.bytes, gzip: n.gzip + x.gzip }), { bytes: 0, gzip: 0 });
  files.push(write("library-size.json", { files: size, total, variantCounts }));

  const generalization = runGeneralization({ library, presentYear: PRESENT_YEAR, seed: SEED, libDir: LIB });
  if (!generalization.sceneSourcesUnchanged) throw new Error("scene sources changed during generalization");
  files.push(write("generalization.json", generalization));

  const manifest = { experiment: "NOWHERE-005", engineVersion: ENGINE_VERSION, matchVersion: MATCH_VERSION, lexiconVersion: LEXICON_VERSION,
    node: process.version, seed: SEED, presentYear: PRESENT_YEAR, libraryHash: library.hash, libraryFiles: library.files,
    datasets: Object.fromEntries(users.map(u => [u.key, u.sha256])), compiled, modelCalls: 0, network: false,
    summary, outputs: files };
  write("manifest.json", manifest);
  return manifest;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const m = run();
  for (const s of m.summary) console.log(s.package, s.purpose, "score", s.score, "ok", s.ok, "errors", s.errors, "warn", s.warnings.join(",") || "-",
    "det", s.deterministic, "seedStable", s.otherSeedSameContent, s.chapters.join(" "));
  console.log("library", m.libraryHash.slice(0, 16), "outputs", m.outputs.length);
  const g = JSON.parse(readFileSync(join(OUT, "generalization.json"), "utf8"));
  console.log("cohort", g.cohortSize, "plan", g.planCoverage.count, "play", g.playCoverage.count, "gap", g.contentGap.count, "none", g.noSuitableStory.count,
    "scene", g.sceneSourcesUnchanged, "matchMs", g.matchMs, "assembleMs", g.assembleMs, "verifyMs", g.verifyMs);
}
