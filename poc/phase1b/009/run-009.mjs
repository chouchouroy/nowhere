// NOWHERE-009 coverage runner. Compares the 005 library (MS01–MS10) with the 009 library (MS01–MS22)
// on the users the author could see while writing: A/B/C, the 005-A cohort D01–D20, and the authoring personas P1–P14.
// None of these is an independent test. The independent run is cohort-009.mjs, against a frozen library hash.
//   node run-009.mjs            writes runs/v0.3.0/{coverage,compare,similarity}
//   node run-009.mjs --freeze   also writes FREEZE.json (library and scene hashes) for cohort-009.mjs
import { mkdirSync, writeFileSync, rmSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { compileLibrary, loadUsers } from "../005/run.mjs";
import { loadLibrary } from "../005/engine/library.mjs";
import { buildProfile, usableRecords } from "../005/engine/profile.mjs";
import { rankStories } from "../005/engine/match.mjs";
import { assemble, assignmentCovers } from "../005/engine/assemble.mjs";
import { verifyPackage } from "../005/engine/verify.mjs";
import { renderPackage } from "../005/engine/render.mjs";
import { similarityReport } from "../005/engine/similarity.mjs";
import { sceneSourceHash } from "../005/generalize.mjs";
import { COHORT } from "../005/memories/cohort.mjs";
import { PERSONAS, personaProfile, TODAY } from "./personas.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
export const LIB = join(HERE, "..", "005", "library");
export const OUT = join(HERE, "runs", "v0.3.0");
export const SEED = "nowhere-009-seed-0";
export const PRESENT_YEAR = 2026;
const OLD_IDS = new Set(["MS01", "MS02", "MS03", "MS04", "MS05", "MS06", "MS07", "MS08", "MS09", "MS10"]);

export function libraryViews(library) {
  return {
    old: { ...library, stories: library.stories.filter(s => OLD_IDS.has(s.id)) },
    new: library,
  };
}

// How a package uses the user. "life": it prints or depends on a user-stated life fact (consent alone does not count).
// "conditioned": at least one scene variant was chosen by a condition on the photo or the profile rather than the fallback.
// "generic": neither. Only the date and the photo card change. A generic package is not counted as personalization.
// A name or honorific alone is name insertion, not personalization: it does not make a package "life".
// (Tightened after the first cohort run, which had counted name-only packages as "life". Both counts are in the 009 report.)
export function depthOf(pkg, variantsDoc) {
  const byId = Object.fromEntries(variantsDoc.variants.map(v => [v.id, v]));
  const conditioned = pkg.selections.filter(s => byId[s.variant]?.when && Object.keys(byId[s.variant].when).length).map(s => s.variant);
  const life = (pkg.lifeRefs ?? []).filter(r => !r.startsWith("life.consent."));
  const substantive = life.filter(r => r !== "life.name" && r !== "life.honorific");
  const kind = substantive.length ? "life" : conditioned.length ? "conditioned" : life.length ? "name-only" : "generic";
  return { kind, life, conditioned };
}

export function profileFacts(profile, dataset) {
  const info = profile.lifeInfo ?? {};
  const records = profile.records.filter(r => !r.excluded);
  const dated = usableRecords(profile, "avoid");
  const all = usableRecords(profile, "avoid", { undated: true });
  return {
    photos: records.length,
    usable: all.length,
    undated: all.length - dated.length,
    unclassified: records.filter(r => r.placeType === "unspecified" || r.family === "unknown").length,
    stages: new Set(dated.map(r => r.stage)).size,
    family: Boolean(info.spouseName || info.marriageYear || (info.kids ?? []).length),
    consent: Object.entries(info.consent ?? {}).filter(([, v]) => v.value === "granted").map(([k]) => k),
    refusedThemes: dataset?.refusedThemes ?? [],
  };
}

export function evaluate(profile, view, { seed = SEED, today = TODAY } = {}) {
  const ranked = rankStories(view.stories, profile, { presentYear: PRESENT_YEAR, variants: view.variants,
    coverStory: (story, bindings) => assignmentCovers({ story, variantsDoc: view.variants[story.id], profile, bindings, presentYear: PRESENT_YEAR }) });
  const rows = [];
  for (const r of ranked) {
    const story = view.stories.find(s => s.id === r.storyId);
    const row = { storyId: r.storyId, conditionsMet: r.conditionsMet ?? r.eligible, eligible: r.eligible, assemblable: r.assemblable,
      variantsPresent: r.variantsPresent, exclusions: r.exclusions.map(e => e.code), score: r.score };
    if (r.assemblable) {
      try {
        const pkg = assemble({ story, variantsDoc: view.variants[story.id], profile, match: r, seed, presentYear: PRESENT_YEAR, library: view, today });
        const v = verifyPackage(pkg, story, profile, { presentYear: PRESENT_YEAR });
        Object.assign(row, { verified: v.ok, errors: v.errors.map(e => e.code), warnings: v.warnings.map(w => w.code), depth: depthOf(pkg, view.variants[story.id]), pkg });
      } catch (error) {
        Object.assign(row, { verified: false, failure: error.message });
      }
    }
    rows.push(row);
  }
  const playable = rows.filter(r => r.verified);
  return {
    rows,
    plan: rows.filter(r => r.conditionsMet).map(r => r.storyId),
    playable: playable.map(r => r.storyId),
    deep: playable.filter(r => r.depth.kind === "life" || r.depth.kind === "conditioned").map(r => r.storyId),
    generic: playable.filter(r => r.depth.kind === "generic" || r.depth.kind === "name-only").map(r => r.storyId),
    gated: rows.filter(r => r.exclusions.some(c => ["consent_required", "activation_held", "life_missing"].includes(c))).map(r => r.storyId + ":" + r.exclusions.filter(c => ["consent_required", "activation_held", "life_missing"].includes(c)).join("+")),
  };
}

export function summarize(users, viewKey) {
  const n = users.length;
  const pick = f => users.filter(f);
  const rate = list => ({ count: list.length, of: n, labels: list.map(u => u.label) });
  const counts = users.map(u => u[viewKey].playable.length);
  const subset = (name, f) => {
    const s = pick(f);
    return { name, users: s.length, play: s.filter(u => u[viewKey].playable.length).length, deep: s.filter(u => u[viewKey].deep.length).length,
      meanPlayable: s.length ? Math.round(s.reduce((a, u) => a + u[viewKey].playable.length, 0) / s.length * 100) / 100 : 0 };
  };
  return {
    planCoverage: rate(pick(u => u[viewKey].plan.length)),
    playCoverage: rate(pick(u => u[viewKey].playable.length)),
    personalizedPlayCoverage: rate(pick(u => u[viewKey].deep.length)),
    genericOnly: rate(pick(u => u[viewKey].playable.length && !u[viewKey].deep.length)),
    playablePerUser: { min: Math.min(...counts), max: Math.max(...counts), mean: Math.round(counts.reduce((a, b) => a + b, 0) / n * 100) / 100 },
    subsets: [
      subset("가족 정보 없음", u => !u.facts.family),
      subset("사진 1–2장", u => u.facts.photos <= 2),
      subset("생애 구간 1개 이하", u => u.facts.stages <= 1),
      subset("민감 주제 동의 없음", u => u.facts.consent.length === 0),
      subset("미분류 사진 포함", u => u.facts.unclassified > 0),
      subset("날짜 없는 사진 포함", u => u.facts.undated > 0),
    ],
  };
}

function strip(u) {
  const out = {};
  for (const k of ["old", "new"]) out[k] = { ...u[k], rows: u[k].rows.map(({ pkg, ...rest }) => ({ ...rest, packageHash: pkg?.hash ?? null, lifeRefs: pkg?.lifeRefs ?? [] })) };
  return { label: u.label, group: u.group, facts: u.facts, ...out };
}

function table(title, s) {
  const pct = r => `${r.count}/${r.of}`;
  return [`### ${title}`, "", "| 지표 | 값 |", "|---|---|",
    `| 계획 커버리지 (조건 충족 작품 1편 이상) | ${pct(s.planCoverage)} |`,
    `| 플레이 커버리지 (조립·검증 통과 1편 이상) | ${pct(s.playCoverage)} |`,
    `| 개인화 플레이 커버리지 (life 또는 conditioned 1편 이상) | ${pct(s.personalizedPlayCoverage)} |`,
    `| 일반형만 가능 | ${pct(s.genericOnly)} |`,
    `| 사용자당 플레이 가능 작품 수 | 최소 ${s.playablePerUser.min}, 최대 ${s.playablePerUser.max}, 평균 ${s.playablePerUser.mean} |`, "",
    "| 부분 집단 | 사용자 | 플레이 가능 | 개인화 플레이 | 평균 작품 수 |", "|---|---|---|---|---|",
    ...s.subsets.map(x => `| ${x.name} | ${x.users} | ${x.play} | ${x.deep} | ${x.meanPlayable} |`), ""].join("\n");
}

export function userRows(users) {
  return ["| 사용자 | 집단 | 사진 | 날짜 없음 | 미분류 | 구간 | 가족 정보 | 동의 | 005 라이브러리 | 009 라이브러리 | 개인화 깊이 |", "|---|---|---|---|---|---|---|---|---|---|---|",
    ...users.map(u => `| ${u.label} | ${u.group} | ${u.facts.photos} | ${u.facts.undated} | ${u.facts.unclassified} | ${u.facts.stages} | ${u.facts.family ? "있음" : "없음"} | ${u.facts.consent.join(", ") || "없음"} | ${u.old.playable.join(" ") || "-"} | ${u.new.playable.join(" ") || "-"} | ${u.new.rows.filter(r => r.verified).map(r => r.storyId + ":" + r.depth.kind).join(" ") || "-"} |`)].join("\n");
}

function main() {
  compileLibrary(LIB);
  const library = loadLibrary(LIB);
  const views = libraryViews(library);
  const scenes = sceneSourceHash(LIB);
  const users = [];
  for (const u of loadUsers()) users.push({ label: u.key, group: "A/B/C (005 기준)", profile: u.profile, dataset: u.dataset });
  for (const d of COHORT) users.push({ label: d.label, group: "D01–D20 (005-A)", profile: buildProfile(d), dataset: d });
  for (const p of PERSONAS) users.push({ label: p.key, group: "P1–P14 (009 저작용)", profile: personaProfile(p), persona: p });
  for (const u of users) {
    u.facts = profileFacts(u.profile, u.dataset);
    u.old = evaluate(u.profile, views.old);
    u.new = evaluate(u.profile, views.new);
  }
  if (existsSync(OUT)) rmSync(OUT, { recursive: true });
  mkdirSync(join(OUT, "compare"), { recursive: true });
  const groups = ["A/B/C (005 기준)", "D01–D20 (005-A)", "P1–P14 (009 저작용)"];
  const summary = { libraryHash: library.hash, sceneSourceHash: scenes.hash, seed: SEED, today: TODAY,
    note: "저자가 작성 중에 본 사용자들이다. 독립 검증이 아니다.",
    groups: Object.fromEntries(groups.map(g => [g, { old: summarize(users.filter(u => u.group === g), "old"), new: summarize(users.filter(u => u.group === g), "new") }])) };
  writeFileSync(join(OUT, "coverage.json"), JSON.stringify({ ...summary, users: users.map(strip) }, null, 1) + "\n");
  const md = ["# 009 커버리지: 005 라이브러리 대 009 라이브러리", "",
    "> 아래 사용자는 모두 저자가 작성 중에 볼 수 있었던 자료다. A/B/C와 D01–D20은 009 저작 전부터 있었고, P1–P14는 009 저작 중에 함께 썼다. 이 표는 독립 검증이 아니다. 독립 검증은 [cohort-009](cohort/README.md)에 있다.",
    "> '개인화 플레이'는 구조적 개인화다. 사용자가 실제로 자기 이야기라고 느끼는지는 측정하지 않았다. REVIEW REQUIRED.", "",
    `라이브러리 해시 \`${library.hash}\`, 장면 원문 해시 \`${scenes.hash}\`, 시드 \`${SEED}\`.`, "",
    "005 라이브러리는 MS01–MS10이다. 그중 장면 변형이 있는 작품은 MS01, MS04, MS07뿐이다. 009 라이브러리는 여기에 MS11–MS22를 더했다. MS20은 보류 작품이라 어느 사용자에게도 플레이 가능으로 세지 않는다.", "",
    ...groups.flatMap(g => [`## ${g}`, "", table("005 라이브러리", summary.groups[g].old), table("009 라이브러리", summary.groups[g].new)]),
    "## 사용자별", "", userRows(users), "",
    "개인화 깊이: `life`는 사용자가 적은 생애 정보(취미, 직업, 살아온 곳, 자녀, 결혼 연도, 배우자 이름 등)를 문장이나 선택 조건에 썼다. 이름이나 호칭만 쓴 것은 `name-only`이고 개인화로 세지 않는다. `conditioned`는 사진의 장소군, 연도, 나이, 날짜 유무에 따라 다른 장면 변형을 골랐다. `generic`은 날짜와 사진 카드만 바뀐다.", ""].join("\n");
  writeFileSync(join(OUT, "coverage.md"), md);
  const sim = similarityReport(library.stories);
  writeFileSync(join(OUT, "similarity.json"), JSON.stringify(sim, null, 1) + "\n");
  writeFileSync(join(OUT, "similarity.md"), ["# 009 라이브러리 유사도 점검", "", `임계값 ${sim.threshold}. 같은 반전 유형 쌍 ${sim.pairs.filter(p => p.sameTwist).length}건. 임계값 이상 쌍 ${sim.flagged.length}건.`, "",
    "| 작품 A | 작품 B | 유사도 | 같은 반전 | 공유 특징 |", "|---|---|---|---|---|",
    ...sim.pairs.slice(0, 15).map(p => `| ${p.a} | ${p.b} | ${p.score} | ${p.sameTwist ? "예" : "아니오"} | ${p.shared.join(", ")} |`), "",
    "## 반전 유형 분포", "", ...Object.entries(sim.distribution.twist).map(([k, v]) => `- ${k}: ${v}`), "",
    "## 구조 분포", "", ...Object.entries(sim.distribution.structure).map(([k, v]) => `- ${k}: ${v}`), ""].join("\n"));
  comparisons(users, views.new);
  if (process.argv.includes("--freeze"))
    writeFileSync(join(HERE, "FREEZE.json"), JSON.stringify({ frozenAt: TODAY, libraryHash: library.hash, sceneSourceHash: scenes.hash, scenes: scenes.files,
      note: "cohort-009.mjs는 이 해시가 맞을 때만 실행한다. 이 파일을 쓴 뒤 라이브러리를 고치면 독립 검증을 다시 해야 한다." }, null, 1) + "\n");
  console.log(JSON.stringify(Object.fromEntries(groups.map(g => [g, { old: summary.groups[g].old.playCoverage.count + "/" + summary.groups[g].old.playCoverage.of, new: summary.groups[g].new.playCoverage.count + "/" + summary.groups[g].new.playCoverage.of, deep: summary.groups[g].new.personalizedPlayCoverage.count }]))));
}

// Rendered comparisons the review asked for. Each file is one assembled package, written by the engine, not by the author for that user.
function comparisons(users, view) {
  const get = label => users.find(u => u.label === label);
  const out = [];
  const save = (name, user, storyId, note) => {
    const row = user.new.rows.find(r => r.storyId === storyId && r.verified);
    if (!row) { out.push({ name, user: user.label, storyId, note, missing: true, exclusions: user.new.rows.find(r => r.storyId === storyId)?.exclusions ?? [] }); return; }
    const story = view.stories.find(s => s.id === storyId);
    const file = `${name}-${user.label}-${storyId}.md`;
    writeFileSync(join(OUT, "compare", file), renderPackage(row.pkg, story, user.profile, verifyPackage(row.pkg, story, user.profile, { presentYear: PRESENT_YEAR })));
    writeFileSync(join(OUT, "compare", file.replace(/\.md$/, ".json")), JSON.stringify(row.pkg, null, 1) + "\n");
    out.push({ name, user: user.label, storyId, note, file, depth: row.depth.kind, variants: row.pkg.selections.map(s => s.variant), lifeRefs: row.pkg.lifeRefs });
  };
  save("same-work", get("P1"), "MS11", "날짜 있는 카페 사진 한 장");
  save("same-work", get("P2"), "MS11", "날짜 없는 집 사진, 이름·호칭·취미");
  save("same-work", get("P3"), "MS11", "미분류 사진, 직업·살아온 곳");
  save("same-work", get("P6"), "MS14", "필름 시대 유년 사진");
  save("same-work", get("P12"), "MS14", "휴대전화 시대 유년 사진");
  for (const id of ["MS12", "MS13", "MS21", "MS22"]) save("same-user", get("P4"), id, "생애 구간 여럿, 이름·취미");
  save("family-info", get("P5"), "MS18", "배우자 이름·결혼 연도 있음");
  save("family-info", get("P14"), "MS18", "결혼 연도만 있음, 이름 없음");
  save("family-info", get("P5"), "MS16", "자녀 이름 있음");
  save("family-info", get("P13"), "MS16", "자녀 이름 없음");
  save("theme-refused", get("P7"), "MS16", "자녀 정보 있음, 자녀 주제 동의 없음");
  save("theme-refused", get("P7"), "MS22", "같은 사용자가 할 수 있는 다른 작품");
  save("no-clue-choice", get("P1"), "MS21", "단서 없는 선택형 코미디");
  save("single-photo", get("P1"), "MS13", "사진 한 장");
  save("multi-stage", get("P4"), "MS22", "여러 생애 구간");
  save("undated", get("P8"), "MS22", "날짜 없는 시장 사진이 날짜 없는 창구로");
  writeFileSync(join(OUT, "compare", "index.json"), JSON.stringify(out, null, 1) + "\n");
  writeFileSync(join(OUT, "compare", "README.md"), ["# 009 비교 묶음", "",
    "> 아래 대본은 모두 런타임 엔진이 저작 라이브러리에서 골라 조립했다. 그 사용자를 위해 새로 쓴 글이 아니다. 문장은 개발 단계에 Claude Opus 5.5가 모든 사용자를 위해 미리 썼다.", "",
    "| 비교 | 사용자 | 작품 | 조건 | 개인화 깊이 | 파일 |", "|---|---|---|---|---|---|",
    ...out.map(o => `| ${o.name} | ${o.user} | ${o.storyId} | ${o.note} | ${o.missing ? "조립 안 됨: " + o.exclusions.join(", ") : o.depth} | ${o.file ? `[대본](${o.file})` : "-"} |`), ""].join("\n"));
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, "/")}` || process.argv[1]?.endsWith("run-009.mjs")) main();
