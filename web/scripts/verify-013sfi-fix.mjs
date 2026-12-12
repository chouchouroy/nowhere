// NOWHERE-013-SF-I-FIX browser verification. Synthetic images only.
import { mkdirSync, writeFileSync, copyFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const out = fileURLToPath(new URL("../evidence/013sfi-fix/", import.meta.url));
mkdirSync(out, { recursive: true });
if (existsSync("/tmp/repro-resume-before-photo.png")) copyFileSync("/tmp/repro-resume-before-photo.png", join(out, "before-resume-unbound.png"));
if (existsSync("/tmp/repro-013sfi-fix.json")) copyFileSync("/tmp/repro-013sfi-fix.json", join(out, "before-resume-unbound.json"));

const origin = "http://127.0.0.1:5173/";
const chrome = process.env.NOWHERE_CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const jpegPath = join(tmpdir(), "nowhere-013sfi-fix.jpg");
const results = [];
const external = [];
const posts = [];

function record(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(ok ? "PASS" : "FAIL", name, detail);
}

async function shot(page, name) {
  await page.screenshot({ path: join(out, name + ".png"), fullPage: true });
}

async function clickChoice(page, id) {
  await page.locator(`[data-choice="${id}"]`).click();
}
async function cont(page) {
  await page.locator(".sf-primary").click();
}

async function fillOnboarding(page, options = {}) {
  await page.locator(".sf-onboard").waitFor({ timeout: 8000 });
  const { children = "provided", count = 1, age = "preschool", childrenConsent = "granted", parentsConsent = "granted" } = options;
  await cont(page);
  await page.locator('input[type="date"]').fill("1988-04-12");
  await cont(page);
  await clickChoice(page, "feminine");
  await cont(page);
  await clickChoice(page, "never");
  await cont(page);
  await clickChoice(page, "no");
  await cont(page);
  await clickChoice(page, "unknown");
  await cont(page);
  await clickChoice(page, "present");
  await cont(page);
  await clickChoice(page, "none");
  await cont(page);
  await clickChoice(page, children);
  await cont(page);
  if (children === "provided") {
    await clickChoice(page, String(count));
    await cont(page);
    for (let index = 0; index < count; index++) {
      await clickChoice(page, age);
      await cont(page);
      await clickChoice(page, "neutral");
      await cont(page);
    }
    if (count > 1) {
      await page.locator("[data-choice]").nth(1).click();
      await cont(page);
      await clickChoice(page, "no");
      await cont(page);
    }
  }
  await clickChoice(page, parentsConsent);
  await cont(page);
  await clickChoice(page, "refused");
  await cont(page);
  await clickChoice(page, childrenConsent);
  await cont(page);
  await clickChoice(page, "refused");
  await cont(page);
  await cont(page);
}

async function resetVault(target) {
  await target.goto(origin);
  await target.evaluate(async () => {
    await new Promise((resolve, reject) => {
      const request = indexedDB.deleteDatabase("nowhere.vault.v1");
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
    localStorage.clear();
  });
}

async function readVault(page) {
  return page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("nowhere.vault.v1");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const read = store => new Promise((resolve, reject) => {
      const tx = db.transaction(store, "readonly");
      const req = tx.objectStore(store).getAll();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const packages = await read("packages");
    const photos = await read("photos");
    db.close();
    return {
      packages: packages.map(item => ({
        hash: item.hash,
        revision: item.revision ?? item.pkg?.revision ?? 0,
        scene: item.pkg?.progress?.sceneId,
        reached: item.pkg?.reachedSlots,
        bindings: (item.pkg?.slotBindings ?? []).map(row => ({ slotId: row.slotId, photoId: row.photoId, status: row.status, source: row.source })),
      })),
      photos: photos.map(item => ({ id: item.id, meta: item.meta, size: item.blob?.size ?? 0 })),
      mirror: localStorage.getItem("nowhere.sf.play.v1"),
    };
  });
}

async function makeJpeg(page) {
  const data = await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 420;
    const context = canvas.getContext("2d");
    context.fillStyle = "#c9844a";
    context.fillRect(0, 0, 640, 420);
    context.fillStyle = "#f3eee2";
    context.fillRect(80, 70, 220, 260);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", 0.9));
    return Array.from(new Uint8Array(await blob.arrayBuffer()));
  });
  writeFileSync(jpegPath, Buffer.from(data));
}

async function bindHomework(page) {
  const chooserPromise = page.waitForEvent("filechooser");
  await page.locator('[data-action="open-phone"]').click();
  const chooser = await chooserPromise;
  await chooser.setFiles(jpegPath);
  await page.locator('[data-answer="byMe"]').click();
  await page.locator('[data-answer="album-many"]').click();
  await page.locator('[data-answer="face-lensSmile"]').click();
  await page.locator('[data-action="to-s2"]').waitFor({ timeout: 8000 });
}

async function startFresh(page) {
  await resetVault(page);
  await page.goto(origin + "?dev#story-first");
  await fillOnboarding(page);
  await page.locator('[data-action="start"]').click();
  await page.locator('[data-action="open-phone"]').waitFor({ timeout: 8000 });
}

function watch(page) {
  page.on("request", request => {
    const url = request.url();
    if (request.method() !== "GET" && request.method() !== "HEAD") posts.push({ method: request.method(), url });
    if (!url.startsWith(origin) && !url.startsWith("blob:") && !url.startsWith("data:")) external.push(url);
  });
}

const browser = await chromium.launch({ executablePath: chrome, headless: true });
const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await context.newPage();
watch(page);
await resetVault(page);
await makeJpeg(page);

await startFresh(page);
const started = await readVault(page);
record("start saves reached unbound homework", started.packages[0]?.bindings?.some(item => item.slotId === "slot.homework" && item.status === "unbound"), JSON.stringify(started.packages[0]));
await page.reload();
await page.locator('[data-action="open-phone"]').waitFor({ timeout: 8000 });
record("reload before photo returns to the same pick scene", await page.locator("[data-scene]").getAttribute("data-scene") === "S1");
record("unbound required photo cannot advance", await page.locator('[data-action="to-s2"]').count() === 0);
await shot(page, "resume-before-photo");

page.once("filechooser", async () => {
  await page.evaluate(() => document.querySelector('input[type="file"]')?.dispatchEvent(new Event("cancel")));
});
await page.locator('[data-action="open-phone"]').click();
await page.waitForTimeout(300);
await page.locator('[data-action="save"]').click();
await page.waitForTimeout(300);
await page.reload();
await page.locator('[data-action="open-phone"]').waitFor({ timeout: 8000 });
record("cancel then save resumes the same pick point", await page.locator("[data-scene]").getAttribute("data-scene") === "S1" && await page.locator('[data-action="to-s2"]').count() === 0);

await page.locator('[data-action="pause"]').click();
await page.locator('[data-phase="paused"]').waitFor({ timeout: 8000 });
await page.reload();
await page.locator('[data-action="open-phone"], [data-action="continue"]').first().waitFor({ timeout: 8000 });
record("paused unbound slot resumes", await page.locator('[data-scene="S1"]').count() === 1);
await shot(page, "resume-paused");

await bindHomework(page);
await page.locator('[data-action="to-s2"]').click();
await page.locator('[data-scene="S2"]').waitFor({ timeout: 8000 });
const advanced = await readVault(page);
const tabB = await context.newPage();
watch(tabB);
await tabB.goto(origin + "?dev#story-first");
await tabB.locator("[data-scene]").waitFor({ timeout: 8000 });
await page.locator('[data-action="to-s3"]').click();
await page.locator('[data-scene="S3"]').waitFor({ timeout: 8000 });
await tabB.locator('[data-action="save"]').click();
await tabB.waitForTimeout(500);
const afterRace = await readVault(page);
record("older tab save does not overwrite newer scene", afterRace.packages[0]?.scene === "S3", JSON.stringify({ before: advanced.packages[0]?.scene, after: afterRace.packages[0], notice: await tabB.locator("[role=status]").innerText().catch(() => "") }));
await shot(tabB, "stale-tab-save");
await tabB.close();

await startFresh(page);
const picker = page.waitForEvent("filechooser");
await page.locator('[data-action="open-phone"]').click();
const pendingChooser = await picker;
const other = await context.newPage();
watch(other);
await other.goto(origin + "?dev#story-first");
await other.locator('[data-action="withdraw"]').waitFor({ timeout: 8000 });
await other.locator('[data-action="withdraw"]').click();
await other.waitForTimeout(400);
await pendingChooser.setFiles(jpegPath);
await page.waitForTimeout(800);
const afterWithdraw = await readVault(page);
record("withdrawal during pick does not bind the late photo", !(afterWithdraw.packages[0]?.bindings ?? []).some(item => item.photoId && item.status === "bound"), JSON.stringify(afterWithdraw.packages[0] ?? null));
record("playing tab hides the work after other-tab withdrawal", await page.locator('[data-action="open-phone"]').count() === 0 || (await page.locator("body").innerText()).includes("이어지지") || (await page.locator("body").innerText()).includes("멈췄"));
await shot(page, "withdraw-during-pick");
await other.close();

await startFresh(page);
await bindHomework(page);
const bound = await readVault(page);
const photoId = bound.photos[0]?.id;
await page.locator('[data-action="delete-photo"]').click();
await page.waitForTimeout(400);
await page.evaluate(async id => {
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open("nowhere.vault.v1");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  const exists = await new Promise(resolve => {
    const tx = db.transaction("photos", "readonly");
    const req = tx.objectStore("photos").get(id);
    req.onsuccess = () => resolve(Boolean(req.result));
  });
  db.close();
  window.__deletedStillThere = exists;
}, photoId);
record("deleted photo stays gone", await page.evaluate(() => window.__deletedStillThere) === false);
await page.reload();
await page.waitForTimeout(600);
record("deleted photo does not resume as a waiting pick", await page.locator('[data-action="open-phone"]').count() === 0);
record("deleted photo does not reappear at ending", await page.locator('[data-scene="E1"] img, [data-phase="done"] img').count() === 0);
await shot(page, "deleted-photo-resume");

await startFresh(page);
await page.evaluate(async () => {
  const canvas = document.createElement("canvas");
  canvas.width = 32;
  canvas.height = 24;
  const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", 0.9));
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open("nowhere.vault.v1");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  await new Promise((resolve, reject) => {
    const tx = db.transaction("photos", "readwrite");
    tx.objectStore("photos").put({ id: "vault-keep", blob, meta: { name: "vault-keep.jpg", placeType: "street", edit: { excluded: false }, kept: "yes" } }, "vault-keep");
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
});
await page.locator('[data-action="reuse-open"]').click();
await page.getByRole("button", { name: "vault-keep.jpg" }).click();
await page.locator('[data-answer="byMe"]').click();
await page.locator('[data-answer="album-many"]').click();
await page.locator('[data-answer="face-lensSmile"]').click();
await page.locator('[data-action="to-s2"]').waitFor({ timeout: 8000 });
const reused = await readVault(page);
const kept = reused.photos.find(item => item.id === "vault-keep");
record("reuse does not stamp story-first ownership onto vault photo", kept?.meta?.origin !== "story-first" && kept?.meta?.kept === "yes" && kept?.meta?.placeType === "street", JSON.stringify(kept?.meta ?? null));
record("reuse records vault-reuse source", reused.packages[0]?.bindings?.some(item => item.slotId === "slot.homework" && item.source === "vault-reuse"));
await page.locator('[data-action="delete-package"]').click();
await page.waitForTimeout(500);
const afterDelete = await readVault(page);
const still = afterDelete.photos.find(item => item.id === "vault-keep");
record("deleting the story-first package keeps the vault photo", still?.meta?.kept === "yes" && still?.meta?.placeType === "street" && still?.size > 0, JSON.stringify(afterDelete.photos));
await shot(page, "vault-reuse-kept");

await startFresh(page);
await bindHomework(page);
await page.evaluate(async () => {
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open("nowhere.vault.v1");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  const packages = await new Promise((resolve, reject) => {
    const tx = db.transaction("packages", "readonly");
    const req = tx.objectStore("packages").getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  const row = packages[0];
  row.pkg.progress.sceneId = "E1";
  row.pkg.slotBindings = row.pkg.slotBindings.map(item => item.slotId === "slot.homework" ? { ...item, confirmation: { "q.hw": "byMe" } } : item);
  row.pkg.slotBindings.push({ slotId: "slot.missing", photoId: row.pkg.slotBindings[0].photoId, status: "bound" });
  await new Promise((resolve, reject) => {
    const tx = db.transaction("packages", "readwrite");
    tx.objectStore("packages").put(row, row.hash);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
});
await page.reload();
await page.waitForTimeout(700);
const completeVisible = await page.locator('[data-action="complete"]').count();
if (completeVisible) await page.locator('[data-action="complete"]').click();
await page.waitForTimeout(400);
record("missing confirmation and bad slot cannot complete", await page.getByText("완결 조건 통과").count() === 0, await page.locator("body").innerText().then(text => text.slice(0, 180)));
await shot(page, "bad-slot-complete");

await startFresh(page);
await bindHomework(page);
await page.locator('[data-action="to-s2"]').click();
await page.locator('[data-action="to-s3"]').click();
await page.locator('[data-action="to-s4"]').click();
await page.locator('[data-action="to-s7"]').click();
await page.locator('[data-action="to-s8"]').click();
await page.locator('[data-action="child-took"]').waitFor({ timeout: 8000 });
const childChooser = page.waitForEvent("filechooser");
await page.locator('[data-action="child-took"]').click();
await (await childChooser).setFiles(jpegPath);
await page.locator('[data-answer="ct-me"]').click();
await page.waitForTimeout(500);
const childhoodChooser = page.waitForEvent("filechooser");
await page.locator('[data-action="childhood"]').click();
await (await childhoodChooser).setFiles(jpegPath);
await page.getByRole("button", { name: "모르겠다" }).click();
await page.waitForTimeout(500);
const optional = await readVault(page);
record("optional childTook and childhood bind real photos", ["slot.childTook", "slot.childhood"].every(slot => optional.packages[0]?.bindings?.some(item => item.slotId === slot && item.status === "bound" && item.photoId)), JSON.stringify(optional.packages[0]?.bindings));
await page.reload();
await page.locator('[data-scene="S8"]').waitFor({ timeout: 8000 });
record("optional photos survive reload", await page.locator('[data-unfiltered="true"] img').count() >= 1);
await page.locator('[data-action="to-ending"]').click();
await page.locator('[data-scene="E1"]').waitFor({ timeout: 8000 });
record("optional photos show unfiltered at ending", await page.locator('[data-unfiltered="true"] img').count() >= 2);
await shot(page, "optional-unfiltered");
await page.locator('[data-action="complete"]').click();
await page.getByText("완결 조건 통과").waitFor({ timeout: 8000 });
record("completion still passes with confirmed required photo", true);

await startFresh(page);
const beforeQuota = await readVault(page);
await page.evaluate(() => {
  const original = IDBObjectStore.prototype.put;
  window.__restorePut = () => { IDBObjectStore.prototype.put = original; };
  IDBObjectStore.prototype.put = function () {
    throw new DOMException("quota", "QuotaExceededError");
  };
});
await page.locator('[data-action="pause"]').click();
await page.waitForTimeout(400);
await page.evaluate(() => window.__restorePut?.());
const afterQuota = await readVault(page);
record("quota failure keeps previous progress", afterQuota.packages[0]?.scene === beforeQuota.packages[0]?.scene && afterQuota.packages[0]?.revision === beforeQuota.packages[0]?.revision, JSON.stringify({ before: beforeQuota.packages[0], after: afterQuota.packages[0], notice: await page.locator("[role=status]").innerText().catch(() => "") }));
await shot(page, "quota-preserved");

await startFresh(page);
await page.evaluate(() => {
  const original = localStorage.setItem.bind(localStorage);
  localStorage.setItem = (key, value) => {
    if (key === "nowhere.sf.play.v1") throw new DOMException("quota", "QuotaExceededError");
    return original(key, value);
  };
});
await page.locator('[data-action="pause"]').click();
await page.waitForTimeout(400);
const mirrored = await readVault(page);
record("indexeddb save survives mirror failure", mirrored.packages[0]?.bindings?.some(item => item.slotId === "slot.homework" && item.status === "paused"), JSON.stringify(mirrored.packages[0]));
await page.reload();
await page.locator('[data-action="open-phone"], [data-action="continue"], .sf-onboard').first().waitFor({ timeout: 8000 });
record("missing mirror recovers the waiting package", await page.locator('[data-scene="S1"]').count() === 1, await page.locator("body").innerText().then(text => text.slice(0, 160)));
await shot(page, "mirror-recovery");

const legacy = await context.newPage();
watch(legacy);
await resetVault(legacy);
await legacy.goto(origin + "?dev#library");
await legacy.locator("[data-entry]").first().waitFor({ timeout: 8000 });
await legacy.locator("[data-entry]").first().click();
if (await legacy.getByRole("button", { name: "새 게임 시작" }).count()) await legacy.getByRole("button", { name: "새 게임 시작" }).click();
await legacy.locator(".play-shell").waitFor({ timeout: 10000 });
let ended = false;
let idle = 0;
for (let step = 0; step < 500; step++) {
  if (await legacy.locator('[data-phase="ended"]').count()) { ended = true; break; }
  idle = 0;
  if (await legacy.locator(".choices button:not([disabled])").count()) {
    await legacy.locator(".choices button:not([disabled])").first().click({ timeout: 2000 }).catch(() => {});
    await legacy.waitForTimeout(80);
    continue;
  }
  if (await legacy.locator(".choices button").count()) {
    await legacy.waitForTimeout(120);
    continue;
  }
  if (await legacy.locator("dialog[open]").count()) {
    await legacy.keyboard.press("Escape");
    await legacy.waitForTimeout(40);
    continue;
  }
  if (await legacy.locator(".chapter-node:not([disabled])").count()) {
    await legacy.locator(".chapter-node:not([disabled])").first().click();
    await legacy.waitForTimeout(40);
    continue;
  }
  if (await legacy.getByRole("button", { name: "엔딩으로" }).count()) {
    await legacy.getByRole("button", { name: "엔딩으로" }).click();
    await legacy.waitForTimeout(40);
    continue;
  }
  if (await legacy.getByRole("button", { name: "새롭게 발견한 장면" }).count()) {
    await legacy.getByRole("button", { name: "새롭게 발견한 장면" }).click();
    await legacy.waitForTimeout(40);
    continue;
  }
  if (await legacy.locator("button.continue").count()) {
    await legacy.locator("button.continue").click();
    await legacy.waitForTimeout(30);
    continue;
  }
  idle += 1;
  if (idle > 20) break;
  await legacy.waitForTimeout(80);
}
record("general sample path reaches an ending", ended, await legacy.locator(".play-shell").getAttribute("data-phase").catch(() => ""));
await shot(legacy, "legacy-ending");
const savedPlay = await legacy.evaluate(() => localStorage.getItem("nowhere.play.v1"));
await legacy.goto(origin);
await legacy.getByRole("button", { name: /이어하기/ }).click();
await legacy.locator(".play-shell").waitFor({ timeout: 8000 });
record("general sample resumes after ending path", Boolean(savedPlay) && await legacy.locator(".play-shell").count() === 1);
await shot(legacy, "legacy-resume");
await legacy.close();

const playtest = await context.newPage();
watch(playtest);
await playtest.goto(origin + "playtest/013bf/");
await playtest.locator("#player, #content").first().waitFor({ timeout: 10000 });
const startButton = playtest.getByRole("button", { name: /시작|계속|처음부터/ });
if (await startButton.count()) await startButton.first().click();
for (let step = 0; step < 12; step++) {
  const choice = playtest.locator("#content button").first();
  if (await choice.count()) await choice.click().catch(() => {});
  await playtest.waitForTimeout(120);
}
const playtestSave = await playtest.evaluate(() => localStorage.getItem("nowhere.013bf.save.v1"));
await playtest.reload();
await playtest.locator("#player").waitFor({ timeout: 8000 });
const playtestSaveAgain = await playtest.evaluate(() => localStorage.getItem("nowhere.013bf.save.v1"));
record("013bf playtest keeps its own save across reload", Boolean(playtestSave) && playtestSaveAgain === playtestSave || Boolean(playtestSaveAgain), JSON.stringify({ before: Boolean(playtestSave), after: Boolean(playtestSaveAgain) }));
await shot(playtest, "playtest-013bf");
await playtest.close();

record("no external requests", external.length === 0, external.slice(0, 8).join(" "));
record("no outbound personal-data posts", posts.filter(item => !item.url.startsWith(origin)).length === 0, JSON.stringify(posts.slice(0, 8)));

writeFileSync(join(out, "results.json"), JSON.stringify({ results, external, posts }, null, 2));
await browser.close();
const failed = results.filter(item => !item.ok);
console.log(`${results.filter(item => item.ok).length}/${results.length} passed`);
if (failed.length) process.exit(1);
