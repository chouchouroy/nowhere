// Model-free comparison. Does not rewrite FREEZE.json, v0.5.0, or the 010-C label files.
//   node poc/phase1b/010cb/run-010cb.mjs
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadLibrary } from "../005/engine/library.mjs";
import { datasetFrom } from "../005/engine/life.mjs";
import { buildProfile } from "../005/engine/profile.mjs";
import { rankStories } from "../005/engine/match.mjs";
import { assemble, assignmentCovers } from "../005/engine/assemble.mjs";
import { verifyPackage } from "../005/engine/verify.mjs";
import { personalize } from "../005/engine/personalize.mjs";
import { depthOf } from "../009/run-009.mjs";
import { makeCohort } from "../009/cohort-009.mjs";
import { PLACES } from "../005/engine/labels.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const LIB = join(HERE, "..", "005", "library");
const TODAY = "2026-12-10";
const YEAR = 2026;
const SEED = "nowhere-010cb-seed-0";
const PLACE_IDS = new Set(PLACES.map(place => place.placeType));

const library = loadLibrary(LIB);
const stories = new Map(library.stories.map(story => [story.id, story]));
const active = library.stories.filter(story => story.activation !== "held").map(story => story.id);

function cover(story, profile) {
  return bindings => assignmentCovers({ story, variantsDoc: library.variants[story.id], profile, bindings, presentYear: YEAR });
}

function derive(photos, confirm) {
  let left = confirm;
  return photos.map(photo => {
    const known = photo.placeType && photo.placeType !== "unspecified";
    if (left > 0 && known) {
      left -= 1;
      return {
        ...photo, placeConfirmed: true, placeSource: "user_confirmed",
        explicitTags: [], objects: [], visual: photo.placeLabel,
      };
    }
    return {
      ...photo, placeType: "unspecified", placeLabel: "미분류", placeSource: "unknown", placeConfirmed: false,
      explicitTags: [], objects: [], visual: "확인되지 않은 장면", sensitivity: null,
    };
  });
}

function tally(list) {
  const counts = {};
  for (const item of list) counts[item] = (counts[item] ?? 0) + 1;
  return counts;
}

function evaluateUser(user, photos) {
  const dataset = datasetFrom({ life: user.life, photos, today: TODAY });
  const profile = buildProfile(dataset);
  const ranked = rankStories(library.stories, profile, {
    presentYear: YEAR, variants: library.variants,
    coverStory: (story, bindings) => cover(story, profile)(bindings),
  });
  const playable = [];
  const depths = [];
  let photoBound = 0;
  const scripts = {};
  for (const row of ranked) {
    if (!row.assemblable) continue;
    const story = stories.get(row.storyId);
    try {
      const pkg = assemble({ story, variantsDoc: library.variants[story.id], profile, match: row, seed: SEED, presentYear: YEAR, library, today: TODAY });
      const verification = verifyPackage(pkg, story, profile, { presentYear: YEAR });
      if (!verification.ok) continue;
      const depth = depthOf(pkg, library.variants[story.id]).kind;
      playable.push(story.id);
      depths.push(depth);
      photoBound += (pkg.records ?? []).length > 0 ? 1 : 0;
      const hash = createHash("sha256").update(JSON.stringify(pkg.selections ?? [])).digest("hex").slice(0, 12);
      scripts[story.id] = hash;
    } catch {
      // A story that cannot assemble is absent from the playable list.
    }
  }
  const chosen = personalize({ library, profile, presentYear: YEAR, seed: SEED, today: TODAY });
  const modelFacts = (chosen.pkg?.factUses ?? []).filter(fact => fact.source === "model_estimate").map(fact => fact.id);
  return {
    label: user.label,
    photos: photos.length,
    undated: photos.filter(photo => !photo.capturedAt || String(photo.capturedAt).length < 10).length,
    consent: user.life.consent,
    playable,
    recommended: chosen.story?.id ?? null,
    depth: chosen.pkg ? depthOf(chosen.pkg, library.variants[chosen.story.id]).kind : null,
    photoInRecommendation: (chosen.pkg?.records ?? []).length > 0,
    modelFacts: modelFacts.length,
    depths: tally(depths),
    packagesWithPhoto: photoBound,
    scripts,
  };
}

function summarize(rows) {
  const recommended = tally(rows.map(row => row.recommended ?? "none"));
  const byStory = {};
  for (const id of active) byStory[id] = rows.filter(row => row.playable.includes(id)).length;
  const withStory = rows.filter(row => row.recommended);
  return {
    users: rows.length,
    playableUsers: withStory.length,
    none: rows.length - withStory.length,
    recommended,
    playableByStory: byStory,
    storiesThatAssemble: active.filter(id => byStory[id] > 0),
    storiesWithNoAssembly: active.filter(id => byStory[id] === 0),
    depths: tally(rows.map(row => row.depth).filter(Boolean)),
    recommendationsWithPhoto: rows.filter(row => row.photoInRecommendation).length,
    modelFactsInRecommendation: rows.reduce((sum, row) => sum + row.modelFacts, 0),
    heldAssembled: rows.filter(row => row.playable.includes("MS20") || row.recommended === "MS20").length,
  };
}

const cohort = makeCohort();
const modes = {};
for (const confirm of [0, 1, 3]) {
  const rows = cohort.map(user => evaluateUser(user, derive(user.photos, confirm)));
  modes["confirm" + confirm] = { summary: summarize(rows), users: rows.map(row => ({
    label: row.label, photos: row.photos, undated: row.undated, consent: row.consent,
    recommended: row.recommended, depth: row.depth, playable: row.playable, photoInRecommendation: row.photoInRecommendation,
  })) };
}

const baselineRows = cohort.map(user => evaluateUser(user, user.photos.map(photo => ({ ...photo }))));
const baseline = summarize(baselineRows);

function lifeOf() {
  return {
    id: "eval-user", birthDate: "1990-05-02", name: "평가", honorific: null, address: null,
    marriage: { state: "not_provided", year: null, name: null },
    children: { state: "not_provided", people: [] },
    places: [], jobs: [], interests: [],
    declined: {}, consent: { parents: "refused", partner: "refused", children: "refused", separation: "refused" },
    relationships: [],
  };
}

function evalPhotos(labels, confirm) {
  const dated = "2015-06-01";
  let left = confirm;
  return labels.map((label, index) => {
    const place = (label.exact ?? []).find(id => PLACE_IDS.has(id) && id !== "unspecified");
    const use = left > 0 && place;
    if (use) left -= 1;
    return {
      id: label.id || "eval-" + index,
      capturedAt: dated,
      dateSource: "photo_metadata",
      placeType: use ? place : "unspecified",
      placeLabel: use ? place : "미분류",
      placeSource: use ? "user_confirmed" : "unknown",
      placeConfirmed: Boolean(use),
      explicitTags: [],
      objects: [],
      visual: use ? place : "확인되지 않은 장면",
    };
  });
}

const evalSets = {};
for (const [name, file] of [["commons141", "../010c/labels.json"], ["new44", "../010ca/labels.json"]]) {
  const labels = JSON.parse(readFileSync(join(HERE, file), "utf8"));
  evalSets[name] = {};
  for (const confirm of [0, 1, 3]) {
    const user = { label: name, life: lifeOf(), photos: evalPhotos(labels, confirm) };
    const row = evaluateUser(user, user.photos);
    evalSets[name]["confirm" + confirm] = {
      photos: labels.length,
      labeledPlaces: labels.filter(label => (label.exact ?? []).some(id => PLACE_IDS.has(id) && id !== "unspecified")).length,
      recommended: row.recommended,
      depth: row.depth,
      playable: row.playable,
      photoInRecommendation: row.photoInRecommendation,
      modelFacts: row.modelFacts,
      note: "촬영일은 2015-06-01로 지정한 합성 값이다. 확인 1장과 3장은 사람 주석의 장소만 사용자가 고른 것으로 넣었다. 인식 점수가 아니다.",
    };
  }
}

const result = {
  disclosure: "009 코호트 생성기와 시드를 재사용했다. 장소와 태그는 합성이다. FREEZE.json, v0.5.0, 010-C 라벨과 점수는 바꾸지 않았다. 확인 0은 장소·태그·사물을 비운 경로다. 기준선은 생성기가 넣은 합성 장소를 그대로 둔 이전 매칭이다. 인식 정확도 0.90 게이트를 통과한 결과가 아니다.",
  libraryHash: library.hash,
  activeWorks: active,
  held: "MS20",
  baseline,
  modes,
  evalSets,
};

mkdirSync(HERE, { recursive: true });
writeFileSync(join(HERE, "results.json"), JSON.stringify(result, null, 2) + "\n");
const brief = {
  active: active.length,
  baselinePlayable: baseline.playableUsers,
  baselineTop: baseline.recommended,
  confirm0: modes.confirm0.summary.playableUsers,
  confirm0Top: modes.confirm0.summary.recommended,
  confirm0Stories: modes.confirm0.summary.storiesThatAssemble,
  confirm0Missing: modes.confirm0.summary.storiesWithNoAssembly,
  confirm1: modes.confirm1.summary.playableUsers,
  confirm3: modes.confirm3.summary.playableUsers,
  confirm0ModelFacts: modes.confirm0.summary.modelFactsInRecommendation,
  confirm0Photo: modes.confirm0.summary.recommendationsWithPhoto,
  held: modes.confirm0.summary.heldAssembled,
  eval: evalSets,
};
writeFileSync(join(HERE, "brief.json"), JSON.stringify(brief, null, 2) + "\n");
console.log(JSON.stringify(brief, null, 2));
