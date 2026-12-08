// NOWHERE-009 generalization cohort. Written AFTER the library hash in FREEZE.json was fixed.
//
// Disclosure. The same author (Claude Opus 5.5) wrote the library and this generator, and had read the library.
// It is not blind. To keep it from being fitted to the works, every user is drawn from a seeded generator whose
// distributions are fixed below and were not tuned after any result was seen. The seed and the code are committed;
// anyone can rerun them, or change the seed, and get a different cohort under the same rules.
// Users pass through datasetFrom, the same path the web player uses. Photos never carry slot-shaped hints.
//   node cohort-009.mjs            refuses to run if the library differs from FREEZE.json
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { loadLibrary } from "../005/engine/library.mjs";
import { blankLife, datasetFrom } from "../005/engine/life.mjs";
import { buildProfile } from "../005/engine/profile.mjs";
import { sceneSourceHash } from "../005/generalize.mjs";
import { LIB, libraryViews, evaluate, summarize, profileFacts, userRows } from "./run-009.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
export const COHORT_SEED = "nowhere-009-cohort-1";
export const COHORT_SIZE = 60;
const TODAY = "2026-12-08";

function rng(seedText) {
  let h = 1779033703 ^ seedText.length;
  for (let i = 0; i < seedText.length; i++) { h = Math.imul(h ^ seedText.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = h >>> 0;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const pickW = (r, table) => { const total = table.reduce((s, [, w]) => s + w, 0); let x = r() * total; for (const [v, w] of table) { if ((x -= w) < 0) return v; } return table[0][0]; };
const int = (r, lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
const pad = n => String(n).padStart(2, "0");

// Place weights: a rough guess at what an ordinary phone gallery holds, plus a large share the model cannot classify.
const PLACES = [["home", 20], ["unspecified", 16], ["street", 12], ["cafe", 8], ["restaurant", 6], ["park", 8], ["office", 5],
  ["classroom", 3], ["schoolyard", 3], ["school_gym", 1], ["bus", 2], ["station", 3], ["beach", 3], ["market", 4], ["library", 2],
  ["convenience_store", 1], ["warehouse", 1], ["print_shop", 1], ["radio_booth", 1], ["hospital_corridor", 1]];
const LABEL = { home: "집", unspecified: "미분류", street: "거리", cafe: "카페", restaurant: "음식점", park: "공원", office: "사무실",
  classroom: "교실", schoolyard: "학교 운동장", school_gym: "체육관", bus: "버스", station: "역", beach: "바닷가", market: "시장",
  library: "도서관", convenience_store: "편의점", warehouse: "창고", print_shop: "인쇄소", radio_booth: "방송 부스", hospital_corridor: "병원 복도" };
const NAMES = ["서연", "민준", "하윤", "지호", "수아", "도윤", "예린", "현", "보람", "정우", "은채", "태오"];
const INTERESTS = ["등산", "뜨개질", "사진", "낚시", "요리", "피아노", "축구", "독서", "정원 가꾸기", "자전거", "그림", "바둑"];
const JOBS = ["간호사", "교사", "개발자", "버스 기사", "요리사", "회계사", "자영업", "학생", "공무원", "디자이너"];
const CITIES = ["부산", "대구", "광주", "전주", "춘천", "제주", "인천", "수원", "목포", "강릉"];

function makeUser(index) {
  const r = rng(COHORT_SEED + ":" + index);
  const id = "g" + pad(index + 1);
  const birthYear = int(r, 1950, 2008);
  const birthDate = `${birthYear}-${pad(int(r, 1, 12))}-${pad(int(r, 1, 28))}`;
  const life = { ...blankLife(id), birthDate };
  if (r() < 0.5) life.name = NAMES[int(r, 0, NAMES.length - 1)];
  if (r() < 0.2) life.honorific = (life.name ?? "당신") + "아";
  if (r() < 0.4) life.interests = [{ id: "i1", label: r() < 0.05 ? "{{rec.date}} 같은 이상한 취미 이름입니다" : INTERESTS[int(r, 0, INTERESTS.length - 1)] }];
  if (r() < 0.3 && birthYear < 2004) life.jobs = [{ id: "j1", label: JOBS[int(r, 0, JOBS.length - 1)], year: null }];
  if (r() < 0.3) life.places = [{ id: "pl1", label: CITIES[int(r, 0, CITIES.length - 1)] }];
  let marriageYear = null;
  const marriageRoll = r();
  if (birthYear <= 2000 && marriageRoll < 0.45) {
    marriageYear = Math.min(2026, birthYear + int(r, 22, 38));
    life.marriage = { state: "provided", year: marriageYear, name: r() < 0.6 ? NAMES[int(r, 0, NAMES.length - 1)] : null };
  } else if (marriageRoll < 0.6) life.marriage = { state: "declined" };
  const kidRoll = r();
  if (kidRoll < (marriageYear ? 0.6 : 0.08)) {
    const base = marriageYear ?? birthYear + 25;
    const n = int(r, 1, 3);
    const people = [];
    for (let k = 0; k < n; k++) { const y = base + int(r, 1, 12); if (y <= 2026) people.push({ id: "c" + (k + 1), name: r() < 0.7 ? NAMES[int(r, 0, NAMES.length - 1)] : null, birthYear: y }); }
    if (people.length) life.children = { state: "provided", people };
  } else if (kidRoll < 0.75) life.children = { state: "declined", people: [] };
  // Consent is asked per theme. Some users refuse a theme even when they gave the related information.
  const ask = p => (r() < p ? "granted" : r() < 0.5 ? "refused" : "not_asked");
  life.consent = { parents: ask(0.3), partner: marriageYear ? ask(0.45) : "not_asked", children: life.children?.state === "provided" ? ask(0.45) : "not_asked", separation: ask(0.05) };
  const count = pickW(r, [[1, 12], [2, 12], [3, 14], [4, 14], [5, 14], [6, 12], [8, 12], [12, 10]]);
  const photos = [];
  for (let p = 0; p < count; p++) {
    const year = int(r, birthYear, 2026);
    const precision = pickW(r, [["full", 70], ["year", 10], ["missing", 20]]);
    const capturedAt = precision === "missing" ? null : precision === "year" ? String(year) : `${year}-${pad(int(r, 1, 12))}-${pad(int(r, 1, 28))}`;
    const placeType = pickW(r, PLACES);
    const tags = [];
    if (["home", "cafe", "restaurant", "market"].includes(placeType) && r() < 0.3) tags.push("meal");
    if (r() < 0.08) tags.push("rain");
    if (r() < 0.1) tags.push("night");
    if (r() < 0.03) tags.push("snow");
    photos.push({ id: `${id}-p${p + 1}`, capturedAt: capturedAt && capturedAt > TODAY ? TODAY : capturedAt, placeType, placeLabel: LABEL[placeType],
      visual: placeType === "unspecified" ? "확인되지 않은 장면" : LABEL[placeType], dateSource: capturedAt ? "photo_metadata" : "missing",
      explicitTags: tags, objects: [], sensitivity: placeType === "hospital_corridor" ? "sensitive" : null });
  }
  return { label: "G" + pad(index + 1), life, photos };
}

export function makeCohort() {
  return Array.from({ length: COHORT_SIZE }, (_, i) => makeUser(i));
}

function main() {
  const freeze = JSON.parse(readFileSync(join(HERE, "FREEZE.json"), "utf8"));
  const library = loadLibrary(LIB);
  const scenes = sceneSourceHash(LIB);
  if (library.hash !== freeze.libraryHash || scenes.hash !== freeze.sceneSourceHash) {
    console.error("Library differs from FREEZE.json. Refusing to run the independent cohort."); process.exit(1);
  }
  const views = libraryViews({ ...library, stories: library.stories.filter(story => !story.flagship) });
  const users = makeCohort().map(u => {
    const dataset = datasetFrom({ life: u.life, photos: u.photos, today: TODAY });
    const profile = buildProfile(dataset);
    const refusedThemes = Object.entries(u.life.consent).filter(([, v]) => v === "refused").map(([k]) => k);
    const row = { label: u.label, group: "G01–G60 (009 독립)", profile, facts: { ...profileFacts(profile, dataset), refusedThemes } };
    row.old = evaluate(profile, views.old);
    row.new = evaluate(profile, views.new);
    return row;
  });
  const out = join(HERE, freeze.outDir ?? "runs/v0.3.0/cohort");
  const generatorLink = relative(out, fileURLToPath(import.meta.url)).replaceAll("\\", "/");
  mkdirSync(out, { recursive: true });
  const s = { old: summarize(users, "old"), new: summarize(users, "new") };
  const refusedAndHasInfo = users.filter(u => u.facts.refusedThemes.length);
  const refusedStillPlay = refusedAndHasInfo.filter(u => u.new.playable.length);
  const leaked = users.filter(u => u.new.rows.some(r => r.verified && (r.pkg.consent ?? []).some(t => !u.facts.consent.includes(t))));
  const heldPlayed = users.filter(u => u.new.playable.includes("MS20"));
  const byStory = {};
  for (const u of users) for (const id of u.new.playable) byStory[id] = (byStory[id] ?? 0) + 1;
  const depth = { life: 0, conditioned: 0, "name-only": 0, generic: 0 };
  for (const u of users) for (const r of u.new.rows.filter(x => x.verified)) depth[r.depth.kind]++;
  const result = { cohortSeed: COHORT_SEED, size: COHORT_SIZE, writtenAfterFreeze: freeze, libraryHash: library.hash,
    disclosure: "같은 저자가 라이브러리와 생성기를 썼다. 블라인드가 아니다. 분포는 결과를 보기 전에 고정했다.",
    summary: s, refusedThemeUsers: refusedAndHasInfo.length, refusedThemeUsersStillPlay: refusedStillPlay.length,
    consentLeaks: leaked.map(u => u.label), heldWorkPlayed: heldPlayed.map(u => u.label), playableByStory: byStory, depth,
    users: users.map(u => ({ label: u.label, facts: u.facts, old: u.old.playable, new: u.new.playable, deep: u.new.deep, gated: u.new.gated,
      depth: u.new.rows.filter(r => r.verified).map(r => ({ storyId: r.storyId, kind: r.depth.kind, life: r.depth.life })) })) };
  writeFileSync(join(out, "results.json"), JSON.stringify(result, null, 1) + "\n");
  writeFileSync(join(out, "cohort.json"), JSON.stringify(makeCohort(), null, 1) + "\n");
  const pct = x => `${x.count}/${x.of}`;
  const md = ["# 009 독립 코호트 G01–G60", "",
    "> 라이브러리 해시를 고정한 뒤 작성한 생성기다. 같은 저자가 라이브러리와 생성기를 썼고 라이브러리를 읽었다. 블라인드 검증이 아니다.",
    `> 분포는 [cohort-009.mjs](${generatorLink})에 고정돼 있고 결과를 본 뒤 바꾸지 않았다. 시드를 바꿔 다시 돌릴 수 있다.`,
    "> 모든 사용자는 웹 플레이어와 같은 datasetFrom 경로를 지난다. 연도만 있는 사진과 날짜 없는 사진은 날짜 없는 기록이 된다.", "",
    `시드 \`${COHORT_SEED}\`, 사용자 ${COHORT_SIZE}명, 라이브러리 \`${library.hash}\` (FREEZE.json과 일치).`, "",
    ...(freeze.outDir ? ["> 009 열은 현재 엔진으로 MS01–MS22를 평가한다. 009-A에서 수정한 기존 작품 버전을 포함한다.", ""] : []),
    ...(freeze.previous ? [`> 다시 고정함: ${freeze.previous.reason} 이전 해시 \`${freeze.previous.libraryHash}\`. 시드와 생성기는 그대로다.`, ""] : []),
    "| 지표 | 005 라이브러리 | 009 라이브러리 |", "|---|---|---|",
    `| 계획 커버리지 | ${pct(s.old.planCoverage)} | ${pct(s.new.planCoverage)} |`,
    `| 플레이 커버리지 | ${pct(s.old.playCoverage)} | ${pct(s.new.playCoverage)} |`,
    `| 개인화 플레이 커버리지 (life 또는 conditioned) | ${pct(s.old.personalizedPlayCoverage)} | ${pct(s.new.personalizedPlayCoverage)} |`,
    `| 일반형만 가능 | ${pct(s.old.genericOnly)} | ${pct(s.new.genericOnly)} |`,
    `| 사용자당 작품 수 (최소/평균/최대) | ${s.old.playablePerUser.min}/${s.old.playablePerUser.mean}/${s.old.playablePerUser.max} | ${s.new.playablePerUser.min}/${s.new.playablePerUser.mean}/${s.new.playablePerUser.max} |`, "",
    "| 부분 집단 | 사용자 | 005 플레이 | 009 플레이 | 009 개인화 플레이 | 009 평균 작품 수 |", "|---|---|---|---|---|---|",
    ...s.new.subsets.map((x, i) => `| ${x.name} | ${x.users} | ${s.old.subsets[i].play} | ${x.play} | ${x.deep} | ${x.meanPlayable} |`), "",
    "## 보호 장치", "",
    `- 주제를 거절한 사용자 ${refusedAndHasInfo.length}명 중 다른 작품을 플레이할 수 있는 사용자 ${refusedStillPlay.length}명.`,
    `- 동의하지 않은 주제의 작품이 조립·검증을 통과한 경우: ${leaked.length ? leaked.map(u => u.label).join(", ") : "없음"}.`,
    `- 보류 작품 MS20이 플레이 가능으로 잡힌 경우: ${heldPlayed.length ? heldPlayed.map(u => u.label).join(", ") : "없음"}.`, "",
    "## 작품별 플레이 가능 사용자 수", "", "| 작품 | 사용자 |", "|---|---|", ...Object.entries(byStory).sort().map(([k, v]) => `| ${k} | ${v} |`), "",
    "## 패키지 개인화 깊이 (플레이 가능한 모든 패키지)", "", `life ${depth.life}, conditioned ${depth.conditioned}, name-only ${depth["name-only"]}, generic ${depth.generic}.`, "",
    "첫 실행은 이름만 쓴 패키지도 life로 셌다(life 176, conditioned 75, generic 21). 이름 삽입은 개인화가 아니므로 분류를 좁혀 다시 실행했다. 라이브러리와 코호트는 바꾸지 않았다.", "",
    "`conditioned`는 사진의 장소군, 연도, 나이, 날짜 유무로 다른 장면 변형을 고른 것이다. 문장이 사용자에게 맞는다는 증거가 아니다. 체감 개인화는 사람 평가가 필요하다. REVIEW REQUIRED.", "",
    "## 사용자별", "", userRows(users), ""].join("\n");
  writeFileSync(join(out, "README.md"), md);
  console.log(JSON.stringify({ old: pct(s.old.playCoverage), new: pct(s.new.playCoverage), deep: pct(s.new.personalizedPlayCoverage), refused: refusedAndHasInfo.length, refusedStillPlay: refusedStillPlay.length, leaks: leaked.length, held: heldPlayed.length, byStory, depth }));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
