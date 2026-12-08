// Run against the production build: npm run preview -- --host 127.0.0.1 --port 4173 --strictPort
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { hashOf } from "../../poc/phase1b/005/engine/library.mjs";

const base = `http://127.0.0.1:${process.env.NOWHERE_PREVIEW_PORT ?? "4173"}/`;
const out = fileURLToPath(new URL("../evidence/009a/", import.meta.url));
const earlyTitle = /NOW ?HERE|지금 여기|어디에도 없는/;
const samples = [
  { id: "MS23", persona: "FA2", photos: { "fa2-yard": "yard", "fa2-street": "alley" } },
  { id: "MS24", persona: "FB1", photos: { "fb1-market": "print" } },
  { id: "MS25", persona: "FC1", photos: { "fc1-park": "yard", "fc1-me": "office" } },
  { id: "MS26", persona: "FD1", photos: { "fd1-cafe": "booth" } },
];
const readJson = path => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.NOWHERE_EDGE_PATH ?? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  headless: true,
});
const errors = [];
const external = [];
const runs = [];

async function openSample(page, id) {
  await page.goto(base);
  await page.getByRole("button", { name: "새 게임", exact: true }).click();
  await page.getByRole("button", { name: "개발용 샘플", exact: true }).click();
  const menu = await page.locator("main").innerText();
  assert.doesNotMatch(menu, /NOW HERE|지금 여기|어디에도 없는/, id);
  await page.locator(`[data-entry="${id}"]`).click();
  const confirmation = page.getByRole("button", { name: "새 게임 시작", exact: true });
  if (await confirmation.isVisible()) await confirmation.click();
  await page.locator(".play-shell").waitFor();
}

async function seedLocalPhotos(page, pkg, story, art) {
  assert.deepEqual([...pkg.records].sort(), Object.keys(art).sort());
  await page.evaluate(async ({ pkg, storyHash, art }) => {
    const blobs = await Promise.all(pkg.records.map(id => fetch(`/art/${art[id]}.webp`).then(response => {
      if (!response.ok) throw new Error("Missing fixture art: " + art[id]);
      return response.blob();
    })));
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("nowhere.vault.v1", 1);
      request.onupgradeneeded = () => {
        for (const name of ["profile", "photos", "packages", "cache"]) request.result.createObjectStore(name);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise((resolve, reject) => {
      const tx = db.transaction("photos", "readwrite");
      const store = tx.objectStore("photos");
      pkg.records.forEach((id, i) => store.put({ id, blob: blobs[i], meta: { id } }, id));
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    const save = JSON.parse(localStorage.getItem("nowhere.play.v1"));
    Object.assign(save, { kind: "local", entryId: "local:" + pkg.hash, pkg, storyHash });
    localStorage.setItem("nowhere.play.v1", JSON.stringify(save));
  }, { pkg, storyHash: hashOf(story), art });
  await page.reload();
  await page.getByRole("button", { name: "이어하기", exact: true }).click();
  await page.locator(".play-shell").waitFor();
}

async function playToEnd(page, id, assets = []) {
  const shell = page.locator(".play-shell");
  const seen = { choices: 0, finales: [], credits: 0, creditsPhotos: 0, title: false, ended: false };
  const shot = name => page.screenshot({ path: join(out, `${id}-${name}.jpg`), type: "jpeg", quality: 78 });
  const expectPhotos = assets.length > 0;
  const decodedImages = () => shell.locator(".memory-image img").evaluateAll(async elements => {
    return Promise.all(elements.map(async img => {
      await img.decode();
      if (!img.naturalWidth || !img.src.startsWith("blob:")) throw new Error("Record did not display a local image");
      const bytes = await fetch(img.src).then(response => response.arrayBuffer());
      const digest = await crypto.subtle.digest("SHA-256", bytes);
      return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
    }));
  });
  for (let step = 0; step < 500; step++) {
    const phase = await shell.getAttribute("data-phase");
    const beat = await shell.getAttribute("data-beat");
    if (phase === "ended") {
      seen.ended = true;
      break;
    }
    if (beat !== "title") {
      assert.doesNotMatch(await shell.innerText(), earlyTitle, `${id} step ${step}`);
      assert.equal(await shell.getByRole("img", { name: "NOW HERE", exact: true }).count(), 0, id);
    }
    if (phase === "map") {
      const chapter = shell.locator(".chapter-node:enabled").first();
      if (await chapter.count()) await chapter.click();
      else await shell.getByRole("button", { name: "엔딩으로", exact: true }).click();
      continue;
    }
    if (beat === "choice") {
      const choices = shell.locator(".choices button");
      const option = choices.nth(seen.choices % await choices.count());
      await option.click();
      seen.choices++;
      continue;
    }
    if (phase === "finale" && beat === "record") {
      const images = await decodedImages();
      assert.deepEqual(images, expectPhotos ? [assets[seen.finales.length]] : [], id);
      seen.finales.push({ caption: await shell.locator(".memory-caption").innerText(), photos: images.length });
      if (expectPhotos) await shot(`record-${seen.finales.length}`);
    }
    if (beat === "credits") {
      seen.credits = await shell.locator(".credits .memory-card").count();
      const images = await decodedImages();
      seen.creditsPhotos = images.length;
      assert.ok(seen.credits > 0, id);
      assert.equal(seen.creditsPhotos, expectPhotos ? seen.credits : 0, id);
      assert.deepEqual(images.sort(), [...assets].sort(), id);
      if (expectPhotos) await shot("credits");
    }
    if (beat === "title") {
      assert.equal(await shell.getByRole("img", { name: "NOW HERE", exact: true }).count(), 1, id);
      assert.ok(seen.credits && seen.finales.length, id);
      seen.title = true;
      if (expectPhotos) await shot("title");
    }
    await shell.getByRole("button", { name: /^(계속|마치기)$/ }).click();
  }
  assert.ok(seen.ended && seen.title && seen.choices > 0, id);
  return seen;
}

try {
  for (const { id, persona, photos } of samples) {
    const pkg = readJson(`../../poc/phase1b/009a/runs/v0.4.0/flagships/${id}-${persona}.json`);
    const story = readJson(`../../poc/phase1b/005/library/stories/${id}.json`);
    const entry = `009a-${persona}-${id}`;
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
    await context.route("**/*", route => {
      const url = route.request().url();
      if (url.startsWith(base) || url.startsWith("blob:") || url.startsWith("data:")) return route.continue();
      external.push(url);
      return route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    page.on("pageerror", error => errors.push(error.message));
    await openSample(page, entry);
    const catalog = await playToEnd(page, entry);
    await openSample(page, entry);
    await seedLocalPhotos(page, pkg, story, photos);
    const assets = Object.values(photos).map(name => createHash("sha256").update(readFileSync(new URL(`../public/art/${name}.webp`, import.meta.url))).digest("hex"));
    const local = await playToEnd(page, id, assets);
    assert.deepEqual(local.finales.map(record => record.caption), catalog.finales.map(record => record.caption), id);
    assert.equal(local.credits, pkg.records.length, id);
    runs.push({ id, persona, catalog, local });
    console.log(`${id}: ${local.choices} choices, ${local.finales.length} finale images, ${local.creditsPhotos} credit images`);
    await context.close();
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
  writeFileSync(join(out, "verify-009a.json"), JSON.stringify({ runs, errors, external }, null, 2) + "\n");
} finally {
  await browser.close();
}
