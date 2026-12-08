import { mkdirSync, writeFileSync } from "node:fs";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import sharp from "sharp";
import { sha256Bytes } from "../../poc/phase1b/005/engine/sha256.mjs";
import { analysisBudget, chooseRepresentatives, dHash } from "../../poc/phase1b/005/engine/select.mjs";
import { MODEL_DTYPE, MODEL_ID, PLACES, readObservation } from "../../poc/phase1b/005/engine/labels.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const dir = join(root, ".cache/bench");
mkdirSync(dir, { recursive: true });
const out = join(root, "evidence/008/bench.json");

async function makeFiles(count) {
  const files = [];
  for (let index = 0; index < count; index++) {
    const file = join(dir, count + "-" + index + ".jpg");
    const color = { r: (index * 40) % 255, g: (index * 15) % 255, b: (index * 70) % 255 };
    await sharp({ create: { width: 640, height: 480, channels: 3, background: color } }).jpeg({ quality: 70 }).toFile(file);
    files.push(file);
  }
  return files;
}

const { pipeline, env } = await import("@huggingface/transformers");
env.allowLocalModels = false;
env.cacheDir = join(root, ".cache/models");
const loadStarted = performance.now();
const classifier = await pipeline("zero-shot-image-classification", MODEL_ID, { dtype: MODEL_DTYPE, device: "cpu", cache_dir: env.cacheDir });
const loadMs = Math.round(performance.now() - loadStarted);

const sizes = [10, 100, 500];
const runs = [];
for (const count of sizes) {
  const files = await makeFiles(count);
  const readStarted = performance.now();
  const records = [];
  let readMs = 0, hashMs = 0, decodeMs = 0, displayMs = 0;
  for (const file of files) {
    const a = performance.now();
    const bytes = await sharp(file).toBuffer();
    readMs += performance.now() - a;
    const b = performance.now();
    const hash = sha256Bytes(bytes);
    hashMs += performance.now() - b;
    const c = performance.now();
    const raw = await sharp(bytes).resize(9, 8).greyscale().raw().toBuffer();
    decodeMs += performance.now() - c;
    const d = performance.now();
    await sharp(bytes).resize(640, 480, { fit: "inside" }).jpeg({ quality: 70 }).toBuffer();
    displayMs += performance.now() - d;
    records.push({ id: hash, hash, phash: dHash(raw), stage: ["childhood", "teens", "twenties", "thirties"][records.length % 4], capturedAt: "2010-06-15", timePrecision: "day", sharpness: records.length });
  }
  const selectStarted = performance.now();
  const picked = chooseRepresentatives(records);
  const selectMs = Math.round(performance.now() - selectStarted);
  const inferStarted = performance.now();
  let inferred = 0;
  for (const id of picked.analyzed) {
    const file = files[records.findIndex(item => item.id === id)];
    const rows = await classifier(file, PLACES.map(item => item.prompt), { hypothesis_template: "{}" });
    readObservation(PLACES.map(item => ({ id: item.id, score: rows.find(row => row.label === item.prompt)?.score ?? 0 })), [{ id: "none", score: 1 }], [{ id: "ordinary", score: 1 }], { alreadyShare: true });
    inferred += 1;
  }
  const inferMs = Math.round(performance.now() - inferStarted);
  runs.push({
    count, width: 640, height: 480, duplicateGroups: "none, unique colors",
    budget: analysisBudget(count), representatives: picked.analyzed.length, inferred,
    readMs: Math.round(readMs), hashMs: Math.round(hashMs), decodeMs: Math.round(decodeMs), displayMs: Math.round(displayMs),
    selectMs, inferMs, totalMs: Math.round(performance.now() - readStarted), heap: process.memoryUsage().heapUsed,
  });
}
const report = { note: "Generated 640x480 JPEGs on this PC. Node sharp for read, hash, decode and display. CPU CLIP place pass on every representative. Not a phone measurement.", loadMs, runs };
writeFileSync(out, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
