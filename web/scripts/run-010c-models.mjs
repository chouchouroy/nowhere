// Dev-only comparison. Images stay on disk. Weights may download from Hugging Face.
// This is not the game loader and does not change the product model.
import { mkdirSync, readFileSync, writeFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { env, pipeline } from "@huggingface/transformers";
import { OBJECTS, PLACES, SITUATIONS, readObservation } from "../../poc/phase1b/005/engine/labels.mjs";
import { datasetFrom } from "../../poc/phase1b/005/engine/life.mjs";
import { buildProfile } from "../../poc/phase1b/005/engine/profile.mjs";
import { personalize } from "../../poc/phase1b/005/engine/personalize.mjs";
import { loadLibrary } from "../../poc/phase1b/005/engine/library.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const evalDir = join(root, "poc", "phase1b", "010c");
const imageDir = join(root, "web", ".cache", "010c", "images");
const cacheDir = join(root, "web", ".cache", "transformers");
mkdirSync(cacheDir, { recursive: true });
env.cacheDir = cacheDir;
env.allowLocalModels = false;
env.allowRemoteModels = true;

const labels = JSON.parse(readFileSync(join(evalDir, "labels.json"), "utf8"));
const sources = JSON.parse(readFileSync(join(evalDir, "sources.json"), "utf8"));
const byId = new Map(sources.map(item => [item.id, item]));
const library = loadLibrary(join(root, "poc", "phase1b", "005", "library"));

const models = [
  { name: "clip-vit-base-patch32-q8", id: "Xenova/clip-vit-base-patch32", dtype: "q8" },
  { name: "siglip2-base-patch16-224-q8", id: "onnx-community/siglip2-base-patch16-224-ONNX", dtype: "q8" },
];

function align(rows, list) {
  return list.map(item => ({ id: item.id, score: rows.find(row => row.label === item.prompt)?.score ?? 0 }));
}

async function classify(classifier, file) {
  const options = { hypothesis_template: "{}" };
  const place = await classifier(file, PLACES.map(item => item.prompt), options);
  const objects = await classifier(file, OBJECTS.map(item => item.prompt), options);
  const situations = await classifier(file, SITUATIONS.map(item => item.prompt), options);
  return readObservation(align(place, PLACES), align(objects, OBJECTS), align(situations, SITUATIONS), { alreadyShare: true });
}

function percentile(values, p) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1));
  return sorted[index];
}

function scorePlace(observation, label) {
  if (!observation.decided) return "unclassified";
  if ((label.exact ?? []).includes(observation.placeType)) return "exact";
  if ((label.adjacent ?? []).includes(observation.placeType)) return "adjacent";
  return "wrong";
}

function sets(observation, label) {
  const predictedTags = new Set(observation.explicitTags ?? []);
  const expectedTags = new Set(label.situations ?? []);
  const predictedObjects = new Set((observation.objects ?? []).map(item => item.value));
  const expectedObjects = new Set(label.objects ?? []);
  const hit = (predicted, expected) => [...predicted].filter(item => expected.has(item)).length;
  return {
    tags: { predicted: predictedTags.size, expected: expectedTags.size, hit: hit(predictedTags, expectedTags) },
    objects: { predicted: predictedObjects.size, expected: expectedObjects.size, hit: hit(predictedObjects, expectedObjects) },
  };
}

function ratio(hit, base) {
  return base ? hit / base : null;
}

const life = {
  id: "eval-user", birthDate: "1990-05-02", name: null, honorific: null, address: null,
  marriage: { state: "not_provided", year: null, name: null },
  children: { state: "not_provided", people: [] },
  places: [], jobs: [], interests: [],
  declined: { honorific: true, marriage: true, children: true, places: true, jobs: true, interests: true },
  consent: { parents: "refused", partner: "refused", children: "refused", separation: "refused" },
  relationships: [],
};

const runs = [];
for (const model of models) {
  const loadedAt = performance.now();
  let classifier;
  try {
    classifier = await pipeline("zero-shot-image-classification", model.id, { dtype: model.dtype, device: "wasm" });
  } catch (error) {
    runs.push({ model: model.name, id: model.id, dtype: model.dtype, device: "wasm", error: error instanceof Error ? error.message : String(error) });
    continue;
  }
  const loadMs = Math.round(performance.now() - loadedAt);
  const rows = [];
  const times = [];
  for (const label of labels) {
    const source = byId.get(label.id);
    const file = join(imageDir, source.file);
    const started = performance.now();
    const observation = await classify(classifier, file);
    const ms = performance.now() - started;
    times.push(ms);
    const place = scorePlace(observation, label);
    const counted = sets(observation, label);
    const sensitiveText = JSON.stringify({
      place: observation.placeType, tags: observation.explicitTags, objects: observation.objects,
    });
    const forbidden = ["가족", "직업", "질병", "사망", "이혼", "감정", "face", "job", "disease", "death", "divorce"].filter(word => sensitiveText.includes(word));
    rows.push({
      id: label.id, split: source.split, place: observation.placeType, decided: observation.decided,
      verdict: place, ambiguous: Boolean(label.ambiguous), tags: observation.explicitTags, objects: (observation.objects ?? []).map(item => item.value),
      ms: Math.round(ms), hospital: observation.placeType === "hospital_corridor", forbidden,
      counts: counted,
    });
  }
  const metrics = {};
  for (const split of ["dev", "holdout", "all"]) {
    const subset = rows.filter(row => (split === "all" || row.split === split) && !row.ambiguous);
    const decided = subset.filter(row => row.decided);
    const exact = decided.filter(row => row.verdict === "exact").length;
    const adjacent = decided.filter(row => row.verdict === "adjacent").length;
    const wrong = decided.filter(row => row.verdict === "wrong").length;
    const tagHit = subset.reduce((sum, row) => sum + row.counts.tags.hit, 0);
    const tagPredicted = subset.reduce((sum, row) => sum + row.counts.tags.predicted, 0);
    const tagExpected = subset.reduce((sum, row) => sum + row.counts.tags.expected, 0);
    const objectHit = subset.reduce((sum, row) => sum + row.counts.objects.hit, 0);
    const objectPredicted = subset.reduce((sum, row) => sum + row.counts.objects.predicted, 0);
    const objectExpected = subset.reduce((sum, row) => sum + row.counts.objects.expected, 0);
    const stories = {};
    for (const row of subset) {
      const photo = {
        id: row.id, capturedAt: "2015-06-01", dateSource: "user_confirmed",
        placeType: row.place, placeLabel: row.place, placeSource: "model_estimate",
        explicitTags: row.tags, objects: row.objects.map(value => ({ value, source: "model_estimate" })),
        visual: row.place, excluded: false,
      };
      const profile = buildProfile(datasetFrom({ life, photos: [photo], today: "2026-12-10" }));
      const result = personalize({ library, profile, presentYear: 2026, history: [], today: "2026-12-10" });
      const story = result.story?.id ?? "none";
      stories[story] = (stories[story] ?? 0) + 1;
    }
    metrics[split] = {
      images: subset.length,
      decided: decided.length,
      exact, adjacent, wrong, unclassified: subset.length - decided.length,
      placePrecision: ratio(exact, decided.length),
      coverage: ratio(decided.length, subset.length),
      tagPrecision: ratio(tagHit, tagPredicted),
      tagRecall: ratio(tagHit, tagExpected),
      objectPrecision: ratio(objectHit, objectPredicted),
      objectRecall: ratio(objectHit, objectExpected),
      hospital: subset.filter(row => row.hospital).length,
      forbidden: subset.reduce((sum, row) => sum + row.forbidden.length, 0),
      corrections: wrong,
      stories,
    };
  }
  const memory = process.memoryUsage();
  runs.push({
    model: model.name, id: model.id, dtype: model.dtype, device: "wasm", runtime: "node",
    loadMs, p50Ms: Math.round(percentile(times, 0.5)), p95Ms: Math.round(percentile(times, 0.95)),
    heapUsed: memory.heapUsed, external: memory.external, arrayBuffers: memory.arrayBuffers ?? null,
    metrics, rows,
  });
  console.log(model.name, JSON.stringify(metrics.holdout));
}

const cacheBytes = readdirSync(cacheDir, { recursive: true }).reduce((sum, name) => {
  const path = join(cacheDir, String(name));
  try { return sum + (statSync(path).isFile() ? statSync(path).size : 0); } catch { return sum; }
}, 0);
writeFileSync(join(evalDir, "scores.json"), JSON.stringify({
  measured: new Date().toISOString(), machine: "windows-desktop-node", webgpu: false,
  note: "Same downloaded rendition for every model. Not the 1600px display JPEG, not a phone, not WebGPU.",
  cacheBytes, runs,
}, null, 2));
console.log("wrote scores", runs.map(item => item.model).join(", "));
