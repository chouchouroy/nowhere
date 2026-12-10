// NOWHERE-010-D visual bench. Not imported by the game.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const root = fileURLToPath(new URL("../..", import.meta.url));
const sources = JSON.parse(readFileSync(join(root, "poc/phase1b/010c/sources.json"), "utf8"));
const cache = join(root, "web/.cache/010c/images");
const outDir = join(root, "web/evidence/010d");
const workDir = join(root, "web/.cache/010d/out");
mkdirSync(outDir, { recursive: true });
mkdirSync(workDir, { recursive: true });
const bench = readFileSync(join(root, "poc/phase1b/010d/bench.html"), "utf8");
const origin = "http://127.0.0.1:5173/";
const edge = process.env.NOWHERE_EDGE_PATH ?? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";

const wanted = [
  ["ffd9db28033720ad", "classroom"],
  ["6f627520eb4c0722", "classroom-people"],
  ["a00bfb4168227add", "playground"],
  ["b5fb980997dc5cfe", "apartment-playground"],
  ["d112c5510741cf8a", "park"],
  ["2cdf308ed77aad2f", "beach"],
  ["e3b2016c5c4bce91", "seoul-street"],
  ["c23b7480d7955871", "seoul-exit"],
  ["bce57ccb5c065a64", "living-room"],
  ["f3a95991cd1ca8a9", "kitchen-window"],
  ["db7f3662e7c56c8f", "kitchen"],
  ["206552c2bcf9983b", "cafe"],
  ["0b0f6a7678c316a4", "restaurant"],
  ["9686ebd6b62759e4", "birthday"],
  ["7b8d7cd37f127f2f", "night-station"],
  ["1af4edad154b97b0", "night-portrait"],
  ["f5542712efd9c5d3", "food"],
  ["489080b7e1f53633", "bus"],
  ["c1a53aee73383157", "family-market"],
  ["70ffa6e340234d4b", "snow"],
  ["2651ea6419e3e913", "old-monochrome"],
  ["d237b94aab531244", "office"],
  ["f219073cc0f08d00", "gathering"],
  ["608b551bf5eba838", "low-phone"],
];

const photos = wanted.map(([id, role]) => {
  const source = sources.find(item => item.id === id);
  if (!source || !existsSync(join(cache, source.file))) throw new Error(`missing ${id}`);
  return { ...source, role };
});

async function larger(photo) {
  const dest = join(root, "web/.cache/010d/large", `${photo.id}.jpg`);
  if (existsSync(dest)) return dest;
  mkdirSync(join(root, "web/.cache/010d/large"), { recursive: true });
  const url = `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(photo.title)}?width=2400`;
  const response = await fetch(url, { redirect: "follow" });
  if (!response.ok) return null;
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length < 80_000) return null;
  writeFileSync(dest, bytes);
  return dest;
}

function encode(bytes) {
  return Buffer.from(bytes).toString("base64");
}
function decode(text) {
  return Buffer.from(text, "base64");
}

async function call(page, name, payload) {
  const result = await page.evaluate(async ({ name, payload }) => {
    const binary = payload?.b64 ? Uint8Array.from(atob(payload.b64), char => char.charCodeAt(0)) : null;
    const value = name === "display"
      ? await window.nowhereStyle.display(binary)
      : name === "run"
        ? await window.nowhereStyle.run(binary, payload.preset, payload.maxEdge)
        : name === "pair"
          ? await window.nowhereStyle.pair(Uint8Array.from(atob(payload.left), char => char.charCodeAt(0)), Uint8Array.from(atob(payload.right), char => char.charCodeAt(0)))
          : await window.nowhereStyle.sheet(payload.items.map(item => ({
            before: Uint8Array.from(atob(item.before), char => char.charCodeAt(0)),
            after: Uint8Array.from(atob(item.after), char => char.charCodeAt(0)),
          })));
    const bytes = value?.bytes ?? value;
    let text = "";
    const chunk = 0x8000;
    for (let index = 0; index < bytes.length; index += chunk) text += String.fromCharCode(...bytes.subarray(index, index + chunk));
    return { b64: btoa(text), width: value.width, height: value.height, ms: value.ms, ok: value.ok, reason: value.reason, path: value.path, webgl: window.nowhereStyle.webgl };
  }, { name, payload });
  return { ...result, bytes: decode(result.b64) };
}

const context = await chromium.launchPersistentContext(join(tmpdir(), `nowhere-010d-${process.pid}`), {
  executablePath: edge,
  headless: true,
  viewport: { width: 1280, height: 720 },
});
const page = await context.newPage();
await page.route(`${origin}dev-010d.html`, route => route.fulfill({ status: 200, contentType: "text/html", body: bench }));
await page.goto(`${origin}dev-010d.html`);
const webgl = await page.evaluate(() => window.nowhereStyle.webgl);
if (!webgl) throw new Error("WebGL2 unavailable");

const manifest = [];
for (const photo of photos) {
  const large = ["ffd9db28033720ad", "2cdf308ed77aad2f", "70ffa6e340234d4b"].includes(photo.id) ? await larger(photo) : null;
  const file = large ?? join(cache, photo.file);
  const display = await call(page, "display", { b64: encode(readFileSync(file)) });
  writeFileSync(join(workDir, `${photo.id}-display.jpg`), display.bytes);
  const row = { id: photo.id, role: photo.role, title: photo.title, author: photo.author, license: photo.license, sourceUrl: photo.sourceUrl, category: photo.category, input: large ? "commons-2400-rendition" : "commons-1280-rendition", display: { width: display.width, height: display.height }, styles: {} };
  for (const preset of ["grade", "paint", "line"]) {
    const styled = await call(page, "run", { b64: display.b64, preset });
    if (!styled.ok && preset !== "grade") throw new Error(`${preset} ${photo.id} ${styled.reason}`);
    const name = `${photo.id}-${preset}.jpg`;
    writeFileSync(join(workDir, name), styled.bytes);
    row.styles[preset] = { ms: styled.ms ?? null, path: styled.path, width: styled.width, height: styled.height, file: name };
    console.log(`${photo.role} ${preset} ${styled.width}x${styled.height} ${Math.round(styled.ms ?? 0)}ms`);
  }
  manifest.push(row);
}

async function sheet(preset) {
  const items = [];
  for (const row of manifest) {
    items.push({
      before: encode(readFileSync(join(workDir, `${row.id}-display.jpg`))),
      after: encode(readFileSync(join(workDir, `${row.id}-${preset}.jpg`))),
    });
  }
  const image = await call(page, "sheet", { items });
  writeFileSync(join(outDir, `contact-${preset}.jpg`), image.bytes);
}

for (const preset of ["grade", "paint", "line"]) await sheet(preset);

const fullIds = ["bce57ccb5c065a64", "c1a53aee73383157", "6f627520eb4c0722", "9686ebd6b62759e4", "7b8d7cd37f127f2f", "608b551bf5eba838", "2cdf308ed77aad2f", "f3a95991cd1ca8a9"];
for (const id of fullIds) {
  for (const preset of ["paint", "line"]) {
    const pair = await call(page, "pair", {
      left: encode(readFileSync(join(workDir, `${id}-display.jpg`))),
      right: encode(readFileSync(join(workDir, `${id}-${preset}.jpg`))),
    });
    writeFileSync(join(outDir, `pair-${id}-${preset}.jpg`), pair.bytes);
  }
}

const sample = manifest.find(item => item.id === "d112c5510741cf8a");
const timings = { desktop: "Edge headless", phone: null, webgl: true, sizes: {}, batches: {} };
const sampleBytes = encode(readFileSync(join(workDir, `${sample.id}-display.jpg`)));
for (const maxEdge of [512, 768, 1024, 1600]) {
  const cold = await call(page, "run", { b64: sampleBytes, preset: "paint", maxEdge });
  const warm = await call(page, "run", { b64: sampleBytes, preset: "paint", maxEdge });
  timings.sizes[maxEdge] = { coldMs: cold.ms, warmMs: warm.ms, width: cold.width, height: cold.height };
}
for (const count of [1, 3, 5, 10]) {
  const started = Date.now();
  for (let index = 0; index < count; index += 1) await call(page, "run", { b64: sampleBytes, preset: "paint", maxEdge: 1024 });
  timings.batches[count] = Date.now() - started;
}
timings.memory = await page.evaluate(() => performance.memory ? { used: performance.memory.usedJSHeapSize, total: performance.memory.totalJSHeapSize } : null);

const scenes = [
  { id: "indoor", photo: "f3a95991cd1ca8a9", tone: "warm", line: "창가에 컵 두 개가 그대로다.", choices: ["컵을 본다", "창을 연다"], width: 1280, height: 720 },
  { id: "outdoor", photo: "e3b2016c5c4bce91", tone: "bright", line: "골목은 아직 환하다.", choices: ["골목으로 걷는다", "그늘에 선다"], width: 1280, height: 720 },
  { id: "night", photo: "7b8d7cd37f127f2f", tone: "night", line: "역 앞의 불빛만 남았다.", choices: ["플랫폼으로 간다", "벤치에 앉는다"], width: 1280, height: 720 },
  { id: "portrait", photo: "bce57ccb5c065a64", tone: "warm", line: "방 안의 빛이 낮게 깔린다.", choices: ["불을 켠다", "그대로 둔다"], width: 390, height: 844 },
];
for (const scene of scenes) {
  const url = `data:image/jpeg;base64,${encode(readFileSync(join(workDir, `${scene.photo}-paint.jpg`)))}`;
  await page.setViewportSize({ width: scene.width, height: scene.height });
  await page.evaluate(spec => window.nowhereStyle.mock(spec), { ...scene, url });
  await page.locator(".stage").screenshot({ path: join(outDir, `mock-${scene.id}.jpg`), type: "jpeg", quality: 84 });
}
await page.setViewportSize({ width: 1280, height: 720 });
const cross = ["display", "paint", "display"];
const crossPhoto = "e3b2016c5c4bce91";
const frames = [];
for (const kind of cross) {
  const url = `data:image/jpeg;base64,${encode(readFileSync(join(workDir, `${crossPhoto}-${kind}.jpg`)))}`;
  await page.evaluate(spec => window.nowhereStyle.mock(spec), { width: 1280, height: 720, tone: "bright", line: "골목은 아직 환하다.", choices: ["골목으로 걷는다"], url });
  const shot = await page.locator(".stage").screenshot({ type: "jpeg", quality: 80 });
  frames.push(shot.toString("base64"));
}
const strip = await page.evaluate(async items => {
  const images = await Promise.all(items.map(item => createImageBitmap(new Blob([Uint8Array.from(atob(item), char => char.charCodeAt(0))], { type: "image/jpeg" }))));
  const canvas = document.createElement("canvas");
  canvas.width = images.reduce((sum, image) => sum + image.width, 0);
  canvas.height = images[0].height;
  const ctx = canvas.getContext("2d");
  let x = 0;
  for (const image of images) { ctx.drawImage(image, x, 0); x += image.width; }
  const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", 0.82));
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let text = "";
  for (let index = 0; index < bytes.length; index += 0x8000) text += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  return btoa(text);
}, frames);
writeFileSync(join(outDir, "crossfade-street.jpg"), decode(strip));

writeFileSync(join(outDir, "manifest.json"), JSON.stringify({ photos: manifest, timings, presets: { grade: "canvas contrast 1.08 saturate 1.06", paint: "anisotropic Kuwahara r4.2 then r2.3, elongation 1.55/1.3, warm grain 0.02", line: "anisotropic Kuwahara r2.6, elongation 1.25, ink 0.28" } }, null, 2));
await context.close();
console.log(`wrote ${manifest.length} photos`);
