// Reuse the frozen 009 cohort generator and evaluate three story sets on the same profiles.
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { loadLibrary } from "../005/engine/library.mjs";
import { datasetFrom } from "../005/engine/life.mjs";
import { buildProfile } from "../005/engine/profile.mjs";
import { sceneSourceHash } from "../005/generalize.mjs";
import { COHORT_SEED, makeCohort } from "../009/cohort-009.mjs";
import { evaluate, profileFacts, summarize } from "../009/run-009.mjs";
import { LIB, OUT, SEED, views } from "./run-009a.mjs";
import { TODAY } from "./personas.mjs";

const freeze = JSON.parse(readFileSync(new URL("../009/FREEZE.json", import.meta.url), "utf8"));
const library = loadLibrary(LIB);
assert.equal(library.hash, freeze.libraryHash, "Library differs from FREEZE.json");
assert.equal(sceneSourceHash(LIB).hash, freeze.sceneSourceHash, "Scene sources differ from FREEZE.json");

const libraries = views(library);
const keys = Object.keys(libraries);
const stories = new Map(library.stories.map(story => [story.id, story]));
const cohort = makeCohort();
const users = cohort.map(user => {
  const dataset = datasetFrom({ life: user.life, photos: user.photos, today: TODAY });
  const profile = buildProfile(dataset);
  const refusedThemes = Object.entries(user.life.consent).filter(([, value]) => value === "refused").map(([theme]) => theme);
  return {
    label: user.label,
    facts: { ...profileFacts(profile, dataset), refusedThemes },
    ...Object.fromEntries(keys.map(key => [key, evaluate(profile, libraries[key], { seed: SEED, today: TODAY })])),
  };
});

const summary = Object.fromEntries(keys.map(key => [key, summarize(users, key)]));
const refused = users.filter(user => user.facts.refusedThemes.length);
const safeguards = Object.fromEntries(keys.map(key => [key, {
  refusedStillPlay: refused.filter(user => user[key].playable.length).length,
  consentLeaks: users.flatMap(user => user[key].rows.filter(row => {
    const required = stories.get(row.storyId).consent ?? [];
    return row.pkg && [...required, ...(row.pkg.consent ?? [])].some(theme => !user.facts.consent.includes(theme));
  }).map(row => ({ user: user.label, story: row.storyId }))),
  heldWorkAssembled: users.filter(user => user[key].rows.some(row => row.storyId === "MS20" && row.pkg)).map(user => user.label),
}]));
const lost = users.filter(user => user.v009.playable.length && !user.v009a.playable.length).map(user => user.label);
const playableByStory = {};
for (const user of users) {
  for (const id of user.v009a.playable) playableByStory[id] = (playableByStory[id] ?? 0) + 1;
}

const disclosure = "009의 고정 시드와 생성기를 재사용했다. 대표작 저작용 FA1–FD2는 포함하지 않았다. 생성기 작성자가 009 라이브러리를 읽었으므로 블라인드 검증이 아니다.";
const result = {
  cohortSeed: COHORT_SEED, assemblySeed: SEED, size: users.length, libraryHash: library.hash, disclosure,
  summary, refusedThemeUsers: refused.length, safeguards, lost, playableByStory,
  users: users.map(user => ({
    label: user.label, facts: user.facts,
    ...Object.fromEntries(keys.map(key => [key, { playable: user[key].playable, deep: user[key].deep, gated: user[key].gated }])),
  })),
};
const count = metric => `${metric.count}/${metric.of}`;
const row = (label, metric) => `| ${label} | ${keys.map(key => metric(key)).join(" | ")} |`;
const md = [
  "# 009-A 일반화 코호트 G01–G60", "", disclosure, "",
  `생성 시드 \`${COHORT_SEED}\`, 조립 시드 \`${SEED}\`, 라이브러리 \`${library.hash}\`.`, "",
  "세 열 모두 현재 엔진과 같은 사진 입력 경로를 사용한다. 005는 MS01–MS10, 009는 MS01–MS22, 009-A는 MS01–MS26이다. 009 열에는 009-A에서 수정한 기존 작품 버전이 포함된다. [009 당시 결과](../../../../009/runs/v0.3.0/cohort/README.md)", "",
  "| 지표 | 005 | 009 | 009-A |", "|---|---|---|---|",
  row("계획 커버리지", key => count(summary[key].planCoverage)),
  row("플레이 커버리지", key => count(summary[key].playCoverage)),
  row("개인화 플레이 커버리지 (life 또는 conditioned)", key => count(summary[key].personalizedPlayCoverage)),
  row("일반형만 가능", key => count(summary[key].genericOnly)),
  row("사용자당 작품 수 (최소/평균/최대)", key => {
    const { min, mean, max } = summary[key].playablePerUser;
    return `${min}/${mean}/${max}`;
  }),
  row("주제 거절 후 다른 작품 가능", key => `${safeguards[key].refusedStillPlay}/${refused.length}`),
  row("필수 동의 없이 조립된 패키지", key => safeguards[key].consentLeaks.length),
  row("MS20 조립 사용자", key => safeguards[key].heldWorkAssembled.length), "",
  `009에서 가능했으나 009-A에서 플레이할 작품이 0편인 사용자 ${lost.length}명.`, "",
  "세부 집단, 작품별 수치와 사용자별 결과는 [results.json](results.json)에 있다. 작품성과 개인화 체감은 REVIEW REQUIRED다.", "",
].join("\n");
const out = join(OUT, "cohort");
mkdirSync(out, { recursive: true });
writeFileSync(join(out, "README.md"), md);
writeFileSync(join(out, "results.json"), JSON.stringify(result, null, 1) + "\n");
console.log(JSON.stringify({ play: keys.map(key => count(summary[key].playCoverage)), lost, refused: refused.length, safeguards }));
for (const key of keys) {
  assert.deepEqual(safeguards[key].consentLeaks, [], key);
  assert.deepEqual(safeguards[key].heldWorkAssembled, [], key);
}
assert.deepEqual(lost, []);
