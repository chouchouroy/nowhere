// NOWHERE-010 coverage. Reuses the frozen 009 cohort generator and does not rewrite FREEZE.json or older run folders.
//   node poc/phase1b/010/run-010.mjs
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadLibrary } from "../005/engine/library.mjs";
import { datasetFrom } from "../005/engine/life.mjs";
import { buildProfile, usableRecords } from "../005/engine/profile.mjs";
import { rankStories } from "../005/engine/match.mjs";
import { assemble, assignmentCovers } from "../005/engine/assemble.mjs";
import { verifyPackage } from "../005/engine/verify.mjs";
import { renderPackage } from "../005/engine/render.mjs";
import { personalize } from "../005/engine/personalize.mjs";
import { depthOf, profileFacts } from "../009/run-009.mjs";
import { COHORT_SEED, makeCohort } from "../009/cohort-009.mjs";
import { TODAY } from "../009a/personas.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const LIB = join(HERE, "..", "005", "library");
const OUT = join(HERE, "runs", "v0.5.0");
const SEED = "nowhere-010-seed-0";
const YEAR = 2026;
const FAMILY = {
  MS25: "children", MS16: "children", MS17: "children",
  MS24: "parents", MS15: "parents",
  MS26: "partner", MS18: "partner", MS19: "partner",
};

const library = loadLibrary(LIB);
const stories = new Map(library.stories.map(story => [story.id, story]));

function cover(story, profile) {
  return bindings => assignmentCovers({ story, variantsDoc: library.variants[story.id], profile, bindings, presentYear: YEAR });
}

function kidFits(profile, story) {
  const ranges = (story.slots ?? []).map(slot => slot.accepts?.kidAge).filter(Boolean);
  if (!ranges.length) return true;
  const dated = usableRecords(profile, story.sensitivePolicy ?? "avoid");
  return dated.some(record => (record.kidAges ?? []).some(kid => ranges.some(range =>
    (range.gte == null || kid.age >= range.gte) && (range.lte == null || kid.age <= range.lte))));
}

function dropOf(life, profile, story, row) {
  if (row.verified) return "assembled";
  const theme = FAMILY[story.id];
  const people = life.children?.state === "provided" ? (life.children.people ?? []) : [];
  if (theme === "children") {
    if (!people.length) return "no_child_info";
    if (life.consent?.children !== "granted") return "no_children_consent";
    if (!people.some(person => person.birthYear != null)) return "no_child_birth_year";
    if (!usableRecords(profile, story.sensitivePolicy ?? "avoid").length) return "insufficient_dates";
    if (!kidFits(profile, story)) return "child_age";
  }
  if (theme === "parents") {
    if (!life.birthDate) return "no_birth_date";
    if (life.consent?.parents !== "granted") return "no_parents_consent";
    if (!usableRecords(profile, story.sensitivePolicy ?? "avoid").length) return "insufficient_dates";
  }
  if (theme === "partner") {
    if (life.marriage?.year == null) return "no_marriage_year";
    if (life.consent?.partner !== "granted") return "no_partner_consent";
    if (!usableRecords(profile, story.sensitivePolicy ?? "avoid").length) return "insufficient_dates";
  }
  const codes = new Set(row.exclusions ?? []);
  if (codes.has("no_playable_assignment")) return "variant_gap";
  if (codes.has("required_slot_unfilled") || codes.has("too_few_stages")) return "place_or_slot";
  if (codes.has("superseded")) return "superseded";
  return [...codes][0] ?? "other";
}

function usage(pkg) {
  const uses = pkg.factUses ?? [];
  const chapters = (pkg.chapters ?? []).filter(chapter => !chapter.withdrawn);
  return {
    photos: new Set(pkg.records ?? []).size,
    variants: (pkg.selections ?? []).length,
    chapters: chapters.length,
    confirmedFacts: uses.filter(fact => fact.source === "user_confirmed" || fact.source === "user_stated").map(fact => fact.id),
    estimatedFacts: uses.filter(fact => fact.source === "model_estimate").map(fact => fact.id),
  };
}

function tally(list) {
  const counts = {};
  for (const item of list) counts[item] = (counts[item] ?? 0) + 1;
  return counts;
}

const users = [];
const scripts = {};
for (const user of makeCohort()) {
  const dataset = datasetFrom({ life: user.life, photos: user.photos, today: TODAY });
  const profile = buildProfile(dataset);
  const facts = profileFacts(profile, dataset);
  const ranked = rankStories(library.stories, profile, {
    presentYear: YEAR, variants: library.variants, supersede: false,
    coverStory: (story, bindings) => cover(story, profile)(bindings),
  });
  const offered = rankStories(library.stories, profile, {
    presentYear: YEAR, variants: library.variants,
    coverStory: (story, bindings) => cover(story, profile)(bindings),
  });
  const rows = {};
  for (const row of ranked) {
    const story = stories.get(row.storyId);
    const item = { exclusions: row.exclusions.map(entry => entry.code), assemblable: row.assemblable, verified: false };
    if (row.assemblable) {
      try {
        const pkg = assemble({ story, variantsDoc: library.variants[story.id], profile, match: row, seed: SEED, presentYear: YEAR, library, today: TODAY });
        const verification = verifyPackage(pkg, story, profile, { presentYear: YEAR });
        item.verified = verification.ok;
        if (verification.ok) {
          item.depth = depthOf(pkg, library.variants[story.id]).kind;
          item.usage = usage(pkg);
          const text = renderPackage(pkg, story, profile, verification);
          const hash = createHash("sha256").update(text).digest("hex").slice(0, 12);
          scripts[story.id] ??= new Set();
          scripts[story.id].add(hash);
          item.script = hash;
        }
      } catch (error) {
        item.failure = String(error.message ?? error);
      }
    }
    item.drop = FAMILY[story.id] ? dropOf(user.life, profile, story, item) : (item.verified ? "assembled" : item.exclusions[0] ?? "other");
    rows[story.id] = item;
  }
  const chosen = personalize({ library, profile, presentYear: YEAR, seed: SEED, today: TODAY });
  users.push({
    label: user.label,
    facts,
    consent: user.life.consent,
    children: user.life.children?.state === "provided" ? (user.life.children.people ?? []).length : 0,
    childYears: (user.life.children?.people ?? []).filter(person => person.birthYear != null).length,
    marriageYear: user.life.marriage?.year ?? null,
    playable: Object.entries(rows).filter(([, row]) => row.verified).map(([id]) => id),
    offered: offered.filter(row => row.assemblable).map(row => row.storyId),
    recommended: chosen.story?.id ?? null,
    rows,
  });
}

const family = {};
for (const [id, theme] of Object.entries(FAMILY)) {
  const eligible = users.filter(user => {
    if (theme === "children") return user.children > 0 && user.childYears > 0 && user.consent.children === "granted";
    if (theme === "parents") return Boolean(user.facts) && user.consent.parents === "granted";
    return user.marriageYear != null && user.consent.partner === "granted";
  });
  family[id] = {
    theme,
    assembledAll: users.filter(user => user.rows[id].verified).length,
    of: users.length,
    dropsAll: tally(users.filter(user => !user.rows[id].verified).map(user => user.rows[id].drop)),
    consenting: eligible.length,
    assembledConsenting: eligible.filter(user => user.rows[id].verified).length,
    dropsConsenting: tally(eligible.filter(user => !user.rows[id].verified).map(user => user.rows[id].drop)),
  };
}

const recommended = tally(users.map(user => user.recommended ?? "none"));
const playableCounts = {};
for (const user of users) for (const id of user.offered) playableCounts[id] = (playableCounts[id] ?? 0) + 1;
const depths = tally(users.flatMap(user => user.playable.map(id => user.rows[id].depth)));
const scriptSpread = Object.fromEntries(Object.entries(scripts).map(([id, set]) => [id, { users: users.filter(user => user.rows[id].verified).length, distinctScripts: set.size }]));
const devices = tally(users.flatMap(user => user.recommended ? (stories.get(user.recommended).taxonomy?.devices ?? []) : []));

const result = {
  cohortSeed: COHORT_SEED, assemblySeed: SEED, size: users.length, libraryHash: library.hash,
  disclosure: "009 코호트 생성기와 시드를 재사용했다. FREEZE.json과 v0.3.0, v0.4.0은 바꾸지 않았다. 문장 수정 뒤의 라이브러리 해시이므로 009-A 동결 해시와 다르다. 블라인드 검증이 아니다.",
  family, recommended, offered: playableCounts, depths, scriptSpread, devices,
  users: users.map(user => ({
    label: user.label, photos: user.facts.photos, undated: user.facts.undated, consent: user.consent,
    children: user.children, marriageYear: user.marriageYear, recommended: user.recommended,
    offered: user.offered, playable: user.playable,
    drops: Object.fromEntries(Object.keys(FAMILY).map(id => [id, user.rows[id].drop])),
  })),
};

mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, "results.json"), JSON.stringify(result, null, 2) + "\n");

const line = (id, bucket) => {
  const row = family[id];
  const drops = Object.entries(row[bucket]).sort((a, b) => b[1] - a[1]).map(([key, count]) => `${key} ${count}`).join(", ") || "-";
  const assembled = bucket === "dropsAll" ? row.assembledAll : row.assembledConsenting;
  const total = bucket === "dropsAll" ? row.of : row.consenting;
  return `| ${id} | ${row.theme} | ${assembled}/${total} | ${drops} |`;
};
const md = [
  "# NOWHERE-010 적용 범위", "",
  result.disclosure, "",
  `코호트 시드 \`${COHORT_SEED}\`, 조립 시드 \`${SEED}\`, 라이브러리 \`${library.hash}\`, 사용자 ${users.length}명.`, "",
  "전체 60명에서의 탈락은 작품 품질이 아니다. 자녀·배우자·부모 정보가 없거나 주제를 허용하지 않은 사용자가 대부분이다. 동의 집단은 그 정보를 제공하고 해당 주제를 허용한 사용자만 센다.", "",
  "## 전체", "",
  "| 작품 | 주제 | 조립 | 탈락 |", "|---|---|---|---|",
  ...Object.keys(FAMILY).map(id => line(id, "dropsAll")), "",
  "## 해당 주제를 허용한 집단", "",
  "| 작품 | 주제 | 조립 | 탈락 |", "|---|---|---|---|",
  ...Object.keys(FAMILY).map(id => line(id, "dropsConsenting")), "",
  "## 추천", "",
  "한 사용자에게 실제로 고른 작품 한 편이다. 대표작 검증이 실패하면 이전 작품으로 돌아간다.", "",
  ...Object.entries(recommended).sort((a, b) => b[1] - a[1]).map(([id, count]) => `- ${id}: ${count}`), "",
  "수치는 [results.json](results.json)에 있다. 문장이 달라졌다는 사실만으로 개인화 체감을 성공으로 보지 않는다.", "",
].join("\n");
writeFileSync(join(OUT, "README.md"), md);
console.log(md);
