import { mkdirSync, writeFileSync } from "node:fs";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { MODEL_DTYPE, MODEL_ID, OBJECTS, PLACES, SITUATIONS, readObservation } from "../../poc/phase1b/005/engine/labels.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const images = join(root, ".cache/eval40");
const out = join(root, "evidence/008/labels-40.json");
mkdirSync(images, { recursive: true });
const headers = { "User-Agent": "NOWHERE-eval/0.1 (local label check)" };
const queries = [
  ["home", "home", "home interior living room"],
  ["park", "park", "public park path"],
  ["cafe", "cafe", "cafe interior"],
  ["restaurant", "restaurant", "restaurant dining room"],
  ["classroom", "classroom", "school classroom"],
  ["street", "street", "city street daytime"],
  ["bus", "bus", "city bus interior"],
  ["station", "station", "train station platform"],
  ["beach", "beach", "sandy beach"],
  ["office", "office", "office desk"],
  ["hard", "unspecified", "abstract blurry photograph"],
];
const near = { cafe: ["restaurant"], restaurant: ["cafe"], bus: ["station"], station: ["bus"], classroom: ["school_gym"] };

const chosen = [];
for (const [key, expect, query] of queries) {
  const url = "https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=" + encodeURIComponent(query) + "&gsrnamespace=6&gsrlimit=5&prop=imageinfo&iiprop=url|mime&iiurlwidth=330&format=json";
  const payload = await (await fetch(url, { headers })).json();
  const pages = Object.values(payload.query?.pages ?? {});
  let count = 0;
  for (const page of pages) {
    const info = page.imageinfo?.[0];
    if (!info || info.mime !== "image/jpeg" || !info.thumburl || count >= 4) continue;
    const file = join(images, key + "-" + count + ".jpg");
    const response = await fetch(info.thumburl, { headers });
    if (!response.ok) continue;
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length < 1000) continue;
    writeFileSync(file, bytes);
    chosen.push({ key, expect, file, title: page.title, bytes: bytes.length });
    count += 1;
  }
}

const { pipeline, env } = await import("@huggingface/transformers");
env.allowLocalModels = false;
env.cacheDir = join(root, ".cache/models");
const before = process.memoryUsage().heapUsed;
const loaded = performance.now();
const classifier = await pipeline("zero-shot-image-classification", MODEL_ID, { dtype: MODEL_DTYPE, device: "cpu", cache_dir: env.cacheDir });
const loadMs = Math.round(performance.now() - loaded);
const heapAfterLoad = process.memoryUsage().heapUsed;

const scored = [];
for (const item of chosen) {
  const started = performance.now();
  const options = { hypothesis_template: "{}" };
  const placeRows = await classifier(item.file, PLACES.map(row => row.prompt), options);
  const objectRows = await classifier(item.file, OBJECTS.map(row => row.prompt), options);
  const situationRows = await classifier(item.file, SITUATIONS.map(row => row.prompt), options);
  const observation = readObservation(
    PLACES.map(row => ({ id: row.id, score: placeRows.find(result => result.label === row.prompt)?.score ?? 0 })),
    OBJECTS.map(row => ({ id: row.id, score: objectRows.find(result => result.label === row.prompt)?.score ?? 0 })),
    SITUATIONS.map(row => ({ id: row.id, score: situationRows.find(result => result.label === row.prompt)?.score ?? 0 })),
    { alreadyShare: true },
  );
  const exact = item.expect === "unspecified" ? !observation.decided : observation.placeType === item.expect;
  const similar = !exact && (near[item.expect] ?? []).includes(observation.placeType);
  scored.push({
    key: item.key, expect: item.expect, title: item.title, bytes: item.bytes, ms: Math.round(performance.now() - started),
    placeType: observation.placeType, decided: observation.decided, objects: observation.objects.map(row => row.value),
    tags: observation.explicitTags, exact, similar, needsConfirm: !observation.decided || !exact,
  });
}
const decided = scored.filter(item => item.decided);
const report = {
  model: MODEL_ID, dtype: MODEL_DTYPE, note: "Commons thumbnails. Thresholds were not refit to this set. Similarity is not a life-fact probability.",
  count: scored.length,
  exact: scored.filter(item => item.exact).length,
  similarOnly: scored.filter(item => item.similar).length,
  undecided: scored.filter(item => !item.decided).length,
  confidentWrong: decided.filter(item => !item.exact && !item.similar && item.key !== "hard").length,
  needsConfirm: scored.filter(item => item.needsConfirm).length,
  loadMs, heapAfterLoad, heapBefore: before,
  scored,
};
writeFileSync(out, JSON.stringify(report, null, 2));
console.log(JSON.stringify({ count: report.count, exact: report.exact, similarOnly: report.similarOnly, undecided: report.undecided, confidentWrong: report.confidentWrong, needsConfirm: report.needsConfirm, loadMs }, null, 2));
