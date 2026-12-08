// NOWHERE-009-A flagship runner. Everything here is assembled by the real engine from the authored library.
// Nothing is written for a particular user. The personas FA1–FD2 were written by the same author as the works.
//   node run-009a.mjs            writes runs/v0.4.0/{coverage,flagships}
//   node run-009a.mjs --freeze   also rewrites ../009/FREEZE.json (keeping the previous hash) for the cohorts
import { mkdirSync, writeFileSync, rmSync, existsSync, readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { compileLibrary, loadUsers } from "../005/run.mjs";
import { loadLibrary } from "../005/engine/library.mjs";
import { buildProfile } from "../005/engine/profile.mjs";
import { matchStory } from "../005/engine/match.mjs";
import { assemble, assignmentCovers } from "../005/engine/assemble.mjs";
import { verifyPackage } from "../005/engine/verify.mjs";
import { renderPackage } from "../005/engine/render.mjs";
import { createSession, openChapter, openFinale, choose } from "../005/engine/play.mjs";
import { sceneSourceHash } from "../005/generalize.mjs";
import { COHORT } from "../005/memories/cohort.mjs";
import { PERSONAS, personaProfile } from "../009/personas.mjs";
import { evaluate, summarize, profileFacts } from "../009/run-009.mjs";
import { FLAGSHIP_PERSONAS, ALL_PERSONAS, profileOf, TODAY } from "./personas.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
export const LIB = join(HERE, "..", "005", "library");
export const OUT = join(HERE, "runs", "v0.4.0");
export const SEED = "nowhere-009-seed-0";
const PRESENT_YEAR = 2026;
export const FLAGSHIPS = ["MS23", "MS24", "MS25", "MS26"];
const OLD_005 = new Set(["MS01", "MS02", "MS03", "MS04", "MS05", "MS06", "MS07", "MS08", "MS09", "MS10"]);

export function views(library) {
  const without = ids => ({ ...library, stories: library.stories.filter(s => !ids.has(s.id)) });
  return {
    v005: { ...library, stories: library.stories.filter(s => OLD_005.has(s.id)) },
    v009: without(new Set(FLAGSHIPS)),
    v009a: library,
  };
}

// Representative paths. Unlisted choices take the first option. Same path on two users shows what the photo and profile change;
// two paths on one user show what the choices change.
const PATHS = {
  MS23: [
    { user: "FA1", name: "lend-tell", picks: "kid=loud,dream=lend,lent=make,became=no,eraser=let,truth=tell,listen=eyes,say=well" },
    { user: "FA1", name: "admit-keep", picks: "kid=quiet,dream=admit,days=ordinary,eraser=hold,truth=keep,listen=back,say=quiet" },
    { user: "FA2", name: "lend-tell", picks: "kid=loud,dream=lend,lent=make,became=no,eraser=let,truth=tell,listen=eyes,still=fine,walk=side,say=well" },
    { user: "FA2", name: "search-half", picks: "kid=unsure,dream=search,found=one,eraser=first,truth=half,listen=look,still=same,walk=ahead,say=later" },
    { user: "P8", name: "lend-tell", picks: "kid=loud,dream=lend,lent=make,became=no,eraser=let,truth=tell,listen=eyes,say=well" },
  ],
  MS24: [
    { user: "FB1", name: "meal-give", picks: "phrase=meal,lens=mom,wish=music,work=gave,money=give,night=friend" },
    { user: "FB1", name: "none-keep", picks: "phrase=none,lens=none,wish=camera,work=firm,money=keep,night=wish" },
    { user: "FB2", name: "meal-give", picks: "phrase=meal,lens=mom,wish=music,work=gave,money=give,night=friend" },
    { user: "FB2", name: "slow-sea", picks: "phrase=slow,lens=dad,wish=sea,work=laugh,money=half,night=nothing" },
    { user: "P11", name: "meal-give", picks: "phrase=meal,lens=mom,wish=music,work=gave,money=give,night=friend" },
  ],
  MS25: [
    { user: "FC1", name: "let-up", picks: "first=game,hold=let,look=up,mark=swap,tiptoe=up" },
    { user: "FC1", name: "hold-mine-first", picks: "first=near,hold=hold,look=around,mark=date,tiptoe=down", order: "mine,photo" },
    { user: "FC2", name: "let-up", picks: "first=game,hold=let,look=up,mark=swap" },
    { user: "FC3", name: "let-up", picks: "first=game,hold=let,look=up,mark=swap" },
    { user: "FC3", name: "follow-date", picks: "first=snack,hold=follow,look=ahead,mark=date" },
  ],
  MS26: [
    { user: "FD1", name: "quit-light", picks: "you=work,them=quit,theirs=light,line=name,answer=who" },
    { user: "FD1", name: "care-bold", picks: "you=wait,them=care,theirs=bold,line=sorry,answer=fine" },
    { user: "FD2", name: "quit-light", picks: "you=work,them=quit,theirs=light,line=name,answer=who" },
    { user: "FD2", name: "learn-laugh", picks: "you=wait,them=learn,theirs=bold,line=laugh,answer=laugh" },
    { user: "P14", name: "quit-light", picks: "you=work,them=quit,theirs=light,line=name,answer=who" },
  ],
};

export function profileFor(key) {
  const persona = ALL_PERSONAS.find(p => p.key === key);
  return profileOf(persona);
}

export function assembleFor(library, id, profile) {
  const story = library.stories.find(s => s.id === id);
  const variantsDoc = library.variants[id];
  const match = matchStory(story, profile, { presentYear: PRESENT_YEAR, variantsPresent: true,
    covers: b => assignmentCovers({ story, variantsDoc, profile, bindings: b, presentYear: PRESENT_YEAR }) });
  if (!match.assemblable) return { story, match, pkg: null };
  const pkg = assemble({ story, variantsDoc, profile, match, seed: SEED, presentYear: PRESENT_YEAR, library, today: TODAY });
  return { story, match, pkg, verification: verifyPackage(pkg, story, profile, { presentYear: PRESENT_YEAR }) };
}

// Plays a package with the real play engine. Returns the log as readable lines.
export function playLines(pkg, story, picksText, orderText = "") {
  const picks = Object.fromEntries(picksText.split(",").filter(Boolean).map(s => s.split("=")));
  const s = createSession(pkg, story);
  const taken = [];
  const drive = () => { let guard = 0; while (s.pendingChoice && guard++ < 200) { const c = s.pendingChoice; const o = picks[c.id] ?? c.options[0].id; taken.push(`${c.id}=${o}`); choose(s, o); } };
  drive();
  const order = orderText ? orderText.split(",").map(slot => pkg.chapters.find(c => c.slot === slot)).filter(Boolean) : pkg.chapters;
  for (const ch of order) { openChapter(s, ch.slot); drive(); }
  openFinale(s); drive();
  const lines = s.log.map(e => (e.kind === "dialogue" ? `${e.speaker}: ${e.text}` : e.kind === "chosen" ? `▶ ${e.label}` : e.kind === "narration" ? e.text
    : e.kind === "cue" ? `~ ${e.text}` : e.kind === "choice" ? `[선택] ${e.prompt}` : e.kind === "record" ? `[실제 사진 ${e.record ?? ""}]`
    : e.kind === "credits" ? `[크레디트] ${typeof e.credits === "object" ? JSON.stringify(e.credits) : e.credits}` : e.kind === "title" ? "[제목]" : `[${e.kind}]`).replace(/[⟨⟩]/g, ""));
  return { lines, taken };
}

function diffCount(a, b) {
  const sa = new Set(a), sb = new Set(b);
  return { onlyA: a.filter(x => !sb.has(x)).length, onlyB: b.filter(x => !sa.has(x)).length, total: Math.max(a.length, b.length) };
}

function flagshipRuns(library) {
  const dir = join(OUT, "flagships");
  mkdirSync(dir, { recursive: true });
  const index = [];
  for (const id of FLAGSHIPS) {
    const users = [...new Set([...FLAGSHIP_PERSONAS.filter(p => p.work === id).map(p => p.key), ...PATHS[id].map(p => p.user)])];
    const packages = {};
    for (const key of users) {
      const persona = ALL_PERSONAS.find(p => p.key === key);
      const profile = profileOf(persona);
      const r = assembleFor(library, id, profile);
      if (!r.pkg) { index.push({ id, user: key, assembled: false, exclusions: r.match.exclusions.map(e => e.code) }); continue; }
      packages[key] = r;
      const base = `${id}-${key}`;
      writeFileSync(join(dir, base + ".json"), JSON.stringify(r.pkg, null, 1) + "\n");
      const script = renderPackage(r.pkg, r.story, profile, r.verification).replace(/[ \t]+$/gm, "").trimEnd();
      writeFileSync(join(dir, base + ".md"), script + "\n");
      index.push({ id, user: key, note: persona.note ?? null, assembled: true, verified: r.verification.ok, leaves: r.verification.stats.playLeaves,
        bindings: Object.fromEntries(r.pkg.chapters.map(c => [c.slot, c.memoryId ?? null])), variants: r.pkg.selections.map(s => s.variant), lifeRefs: r.pkg.lifeRefs, package: base + ".json", script: base + ".md" });
    }
    const played = [];
    for (const path of PATHS[id]) {
      const r = packages[path.user];
      if (!r) continue;
      const { lines, taken } = playLines(r.pkg, r.story, path.picks, path.order);
      const file = `${id}-${path.user}-play-${path.name}.md`;
      writeFileSync(join(dir, file), [`# ${r.story.title} — ${path.user}, 경로 ${path.name}`, "",
        "> 실제 재생 엔진(createSession, openChapter, choose, openFinale)으로 재생한 기록이다. 문장은 개발 단계에 모든 사용자를 위해 미리 쓴 것이고, 이 사용자를 위해 새로 쓰지 않았다.", "",
        `선택: \`${taken.join(", ")}\`${path.order ? `\n\n장 순서: \`${path.order}\`` : ""}`, "", "```text", ...lines, "```", ""].join("\n"));
      played.push({ ...path, file, lines });
    }
    const pairs = [];
    for (let i = 0; i < played.length; i++) for (let j = i + 1; j < played.length; j++) {
      const a = played[i], b = played[j];
      if (a.user === b.user || a.name === b.name) pairs.push({ a: `${a.user}/${a.name}`, b: `${b.user}/${b.name}`, kind: a.user === b.user ? "같은 사용자, 다른 선택" : "같은 선택, 다른 사용자", ...diffCount(a.lines, b.lines) });
    }
    writeFileSync(join(dir, `${id}-paths.json`), JSON.stringify({ id, paths: played.map(({ lines, ...p }) => ({ ...p, lineCount: lines.length })), pairs }, null, 1) + "\n");
    index.push({ id, paths: played.map(p => ({ user: p.user, name: p.name, file: p.file, lines: p.lines.length })), pairs });
  }
  writeFileSync(join(dir, "index.json"), JSON.stringify(index, null, 1) + "\n");
  const md = ["# 009-A 대표작 조립·재생 묶음", "",
    "> 모든 대본은 런타임 엔진이 저작 라이브러리에서 골라 조립했고, 재생 기록은 실제 재생 엔진으로 만들었다. 특정 사용자를 위해 새로 쓴 글이 없다.",
    "> FA1–FD2는 작품과 같은 저자가 쓴 저작용 사용자다. 독립 검증이 아니다. 작품성은 REVIEW REQUIRED.", ""];
  for (const id of FLAGSHIPS) {
    md.push(`## ${id} ${library.stories.find(s => s.id === id).title}`, "", "| 사용자 | 조건 | 결과 | 경우의 수 | 장면 변형 | 생애 정보 | 대본 |", "|---|---|---|---|---|---|---|");
    for (const row of index.filter(r => r.id === id && r.user)) md.push(row.assembled
      ? `| ${row.user} | ${row.note ?? "009 저작용"} | ${row.verified ? "검증 통과" : "검증 실패"} | ${row.leaves} | ${row.variants.join(" ")} | ${row.lifeRefs.join(", ") || "-"} | [대본](${row.script}) |`
      : `| ${row.user} | - | 조립 안 됨: ${row.exclusions.join(", ")} | - | - | - | - |`);
    const p = index.find(r => r.id === id && r.paths);
    md.push("", "| 재생 경로 | 사용자 | 줄 수 | 기록 |", "|---|---|---|---|", ...p.paths.map(x => `| ${x.name} | ${x.user} | ${x.lines} | [재생](${x.file}) |`), "",
      "| 비교 | 종류 | A에만 있는 줄 | B에만 있는 줄 | 더 긴 쪽 줄 수 |", "|---|---|---|---|---|", ...p.pairs.map(x => `| ${x.a} ↔ ${x.b} | ${x.kind} | ${x.onlyA} | ${x.onlyB} | ${x.total} |`), "");
  }
  md.push("줄 비교는 문장 단위 집합 차이다. 다른 줄이 많다고 경험이 다르다는 증거는 아니다. 같은 문장을 다른 맥락에서 읽는 차이도 세지 않는다.", "");
  writeFileSync(join(dir, "README.md"), md.join("\n"));
  return index;
}

function coverage(library) {
  const v = views(library);
  const users = [];
  for (const u of loadUsers()) users.push({ label: u.key, group: "A/B/C (005 기준)", profile: u.profile, dataset: u.dataset });
  for (const d of COHORT) users.push({ label: d.label, group: "D01–D20 (005-A)", profile: buildProfile(d), dataset: d });
  for (const p of PERSONAS) users.push({ label: p.key, group: "P1–P14 (009 저작용)", profile: personaProfile(p) });
  for (const p of FLAGSHIP_PERSONAS) users.push({ label: p.key, group: "FA1–FD2 (009-A 저작용)", profile: profileOf(p) });
  for (const u of users) {
    u.facts = profileFacts(u.profile, u.dataset);
    for (const k of ["v005", "v009", "v009a"]) u[k] = evaluate(u.profile, v[k], { seed: SEED, today: TODAY });
    u.superseded = u.v009a.rows.filter(r => r.exclusions.includes("superseded")).map(r => r.storyId);
    u.flagships = u.v009a.playable.filter(id => FLAGSHIPS.includes(id));
  }
  const groups = [...new Set(users.map(u => u.group))];
  const pct = x => `${x.count}/${x.of}`;
  const summary = Object.fromEntries(groups.map(g => {
    const list = users.filter(u => u.group === g);
    return [g, Object.fromEntries(["v005", "v009", "v009a"].map(k => [k, summarize(list, k)]))];
  }));
  const lost = users.filter(u => u.v009.playable.length && !u.v009a.playable.length).map(u => u.label);
  const md = ["# 009-A 커버리지: 005, 009, 009-A 라이브러리", "",
    "> 아래 사용자는 모두 저자가 작성 중에 볼 수 있었다. 독립 검증이 아니다. 독립 코호트는 [cohort](cohort/README.md)에 있다.",
    "> 대표작이 조립되는 사용자에게는 그 대표작이 대신하는 옛 작품을 새로 권하지 않는다. 옛 작품은 라이브러리에 남는다.",
    "> 009 열은 현재 엔진과 MS01–MS22 정의를 사용한다. 009-A에서 수정한 MS14–MS18과 MS22의 버전을 포함한다. 009 당시 결과는 `poc/phase1b/009/runs/v0.3.0`에 있다.", "",
    `라이브러리 해시 \`${library.hash}\`, 시드 \`${SEED}\`.`, ""];
  for (const g of groups) {
    const s = summary[g];
    md.push(`## ${g}`, "", "| 지표 | 005 | 009 | 009-A |", "|---|---|---|---|",
      `| 플레이 커버리지 | ${pct(s.v005.playCoverage)} | ${pct(s.v009.playCoverage)} | ${pct(s.v009a.playCoverage)} |`,
      `| 개인화 플레이 커버리지 | ${pct(s.v005.personalizedPlayCoverage)} | ${pct(s.v009.personalizedPlayCoverage)} | ${pct(s.v009a.personalizedPlayCoverage)} |`,
      `| 사용자당 작품 수 (최소/평균/최대) | ${s.v005.playablePerUser.min}/${s.v005.playablePerUser.mean}/${s.v005.playablePerUser.max} | ${s.v009.playablePerUser.min}/${s.v009.playablePerUser.mean}/${s.v009.playablePerUser.max} | ${s.v009a.playablePerUser.min}/${s.v009a.playablePerUser.mean}/${s.v009a.playablePerUser.max} |`, "");
  }
  md.push("## 사용자별", "", "| 사용자 | 집단 | 009 | 009-A | 대표작 | 대신 권하지 않는 작품 |", "|---|---|---|---|---|---|",
    ...users.map(u => `| ${u.label} | ${u.group} | ${u.v009.playable.join(" ") || "-"} | ${u.v009a.playable.join(" ") || "-"} | ${u.flagships.join(" ") || "-"} | ${u.superseded.join(" ") || "-"} |`), "",
    `009에서는 플레이할 수 있었는데 009-A에서 아무것도 못 하게 된 사용자: ${lost.length ? lost.join(", ") : "없음"}.`, "");
  writeFileSync(join(OUT, "coverage.md"), md.join("\n"));
  writeFileSync(join(OUT, "coverage.json"), JSON.stringify({ libraryHash: library.hash, seed: SEED, today: TODAY, summary, lost,
    users: users.map(u => ({ label: u.label, group: u.group, facts: u.facts, v005: u.v005.playable, v009: u.v009.playable, v009a: u.v009a.playable, flagships: u.flagships, superseded: u.superseded,
      depth: u.v009a.rows.filter(r => r.verified).map(r => ({ storyId: r.storyId, kind: r.depth.kind })) })) }, null, 1) + "\n");
  return { summary, lost };
}

function main() {
  compileLibrary(LIB);
  const library = loadLibrary(LIB);
  const scenes = sceneSourceHash(LIB);
  const stale = join(OUT, "flagships");
  if (existsSync(stale)) for (const f of readdirSync(stale)) rmSync(join(stale, f), { force: true });
  mkdirSync(OUT, { recursive: true });
  const index = flagshipRuns(library);
  const cov = coverage(library);
  if (process.argv.includes("--freeze")) {
    const path = join(HERE, "..", "009", "FREEZE.json");
    const old = JSON.parse(readFileSync(path, "utf8"));
    if (old.libraryHash !== library.hash) {
      const previous = { libraryHash: old.libraryHash, sceneSourceHash: old.sceneSourceHash, frozenAt: old.frozenAt,
        reason: "NOWHERE-009-A: 대표작 MS23–MS26 추가, MS15·MS16 문장 수정, MS14·MS17·MS18·MS22의 장 사이 선택 분기 수정.", results: "poc/phase1b/009/runs/v0.3.0/cohort" };
      writeFileSync(path, JSON.stringify({ frozenAt: TODAY, libraryHash: library.hash, sceneSourceHash: scenes.hash, scenes: scenes.files,
        outDir: "../009a/runs/v0.4.0/cohort-009", previous,
        note: "cohort-009.mjs와 009a/cohort-009a.mjs는 이 해시가 맞을 때만 실행한다. 이 파일을 쓴 뒤 라이브러리를 고치면 독립 검증을 다시 해야 한다. 009의 원래 결과는 previous.results에 그대로 있다." }, null, 1) + "\n");
    }
  }
  console.log(JSON.stringify({ hash: library.hash, flagships: index.filter(r => r.user).map(r => `${r.id}:${r.user}:${r.assembled ? (r.verified ? "ok" : "FAIL") : "-"}`).join(" "),
    coverage: Object.fromEntries(Object.entries(cov.summary).map(([g, s]) => [g, ["v005", "v009", "v009a"].map(k => s[k].playCoverage.count + "/" + s[k].playCoverage.of).join(" ")])), lost: cov.lost }));
}

if (process.argv[1]?.endsWith("run-009a.mjs")) main();
