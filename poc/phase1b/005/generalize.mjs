// Generalization run for the frozen 20-user cohort. Does not edit the library or the cohort.
import { performance } from "node:perf_hooks";
import { COHORT, COHORT_META } from "./memories/cohort.mjs";
import { buildProfile, usableRecords } from "./engine/profile.mjs";
import { rankStories, pickPlayable, SCORE_KIND, SEARCH_LIMIT } from "./engine/match.mjs";
import { assemble, assignmentCovers } from "./engine/assemble.mjs";
import { verifyPackage } from "./engine/verify.mjs";
import { sha256, hashOf, readText } from "./engine/library.mjs";
import { readdirSync } from "node:fs";
import { join } from "node:path";

const AUTHORED = new Set(["MS01", "MS04", "MS07"]);

export function sceneSourceHash(libDir) {
  const dir = join(libDir, "variants");
  const files = {};
  for (const name of readdirSync(dir).filter(f => f.endsWith(".scene")).sort())
    files[name] = sha256(readText(join(dir, name)));
  return { files, hash: hashOf(files) };
}

function round(ms) {
  return Math.round(ms * 100) / 100;
}

export function runGeneralization({ library, presentYear, seed, libDir }) {
  const before = sceneSourceHash(libDir);
  const users = [];
  for (const dataset of COHORT) {
    const raw = JSON.stringify(dataset);
    const profile = buildProfile(dataset);
    const usable = usableRecords(profile, "avoid");
    const t0 = performance.now();
    const ranked = rankStories(library.stories, profile, { presentYear, variants: library.variants,
      coverStory: (story, bindings) => assignmentCovers({ story, variantsDoc: library.variants[story.id], profile, bindings, presentYear }) });
    const matchMs = performance.now() - t0;
    const picked = pickPlayable(ranked);
    const attempts = [];
    for (const row of ranked.filter(r => r.assemblable)) {
      const story = library.stories.find(s => s.id === row.storyId);
      const t1 = performance.now();
      try {
        const pkg = assemble({ story, variantsDoc: library.variants[story.id], profile, match: row, seed, presentYear, library });
        const assembleMs = performance.now() - t1;
        const t2 = performance.now();
        const verification = verifyPackage(pkg, story, profile, { presentYear });
        const verifyMs = performance.now() - t2;
        attempts.push({
          storyId: story.id, assembled: true, verified: verification.ok,
          errors: verification.errors, warnings: verification.warnings.map(w => w.code),
          variants: pkg.selections.map(s => s.variant), memories: pkg.records,
          issues: pkg.issues, assembleMs: round(assembleMs), verifyMs: round(verifyMs),
          orderings: verification.stats?.orderings ?? null, playLeaves: verification.stats?.playLeaves ?? null,
          verificationComplete: verification.stats?.verificationComplete ?? null,
        });
      } catch (error) {
        attempts.push({ storyId: story.id, assembled: false, verified: false, failure: error.message, assembleMs: round(performance.now() - t1) });
      }
    }
    const playableAttempts = attempts.filter(a => AUTHORED.has(a.storyId) && a.assembled && a.verified);
    users.push({
      label: dataset.label, userId: dataset.id, name: dataset.subject.name,
      datasetSha256: sha256(raw),
      memories: dataset.memories.length,
      usable: usable.length,
      stages: profile.stages.length,
      usableStages: new Set(usable.map(r => r.stage)).size,
      matchMs: round(matchMs),
      stories: ranked.map(r => ({
        storyId: r.storyId, eligible: r.eligible, assemblable: r.assemblable,
        variantsPresent: r.variantsPresent, score: r.score, scoreKind: r.scoreKind,
        exclusions: r.exclusions.map(e => e.code), searchComplete: r.search.complete, searchNodes: r.search.nodes,
      })),
      conditionsMet: ranked.filter(r => r.eligible).map(r => r.storyId),
      assemblable: ranked.filter(r => r.assemblable).map(r => r.storyId),
      chosen: picked.chosen?.storyId ?? null,
      chosenScore: picked.chosen?.score ?? null,
      skippedUnassemblable: picked.skippedUnassemblable,
      attempts,
      playableAuthored: playableAttempts.map(a => a.storyId),
    });
  }
  const after = sceneSourceHash(libDir);
  const n = users.length;
  const plan = users.filter(u => u.conditionsMet.length > 0);
  const play = users.filter(u => u.playableAuthored.length > 0);
  const noFit = users.filter(u => u.conditionsMet.length === 0);
  const contentGap = users.filter(u => u.conditionsMet.length > 0 && u.playableAuthored.length === 0);
  const rate = list => ({ count: list.length, ratio: n ? Math.round(list.length / n * 1000) / 1000 : 0, labels: list.map(u => u.label) });
  return {
    meta: COHORT_META,
    scoreKind: SCORE_KIND,
    scoreMeaning: "규칙 기반 상대 적합도다. 개인화 성공 확률이나 정확도가 아니다.",
    searchLimit: SEARCH_LIMIT,
    libraryHash: library.hash,
    sceneSourceHashBefore: before.hash,
    sceneSourceHashAfter: after.hash,
    sceneSourcesUnchanged: before.hash === after.hash,
    cohortSize: n,
    planCoverage: rate(plan),
    playCoverage: rate(play),
    contentGap: rate(contentGap),
    noSuitableStory: rate(noFit),
    matchMs: round(users.reduce((s, u) => s + u.matchMs, 0)),
    assembleMs: round(users.reduce((s, u) => s + u.attempts.reduce((a, t) => a + (t.assembleMs ?? 0), 0), 0)),
    verifyMs: round(users.reduce((s, u) => s + u.attempts.reduce((a, t) => a + (t.verifyMs ?? 0), 0), 0)),
    users,
  };
}
