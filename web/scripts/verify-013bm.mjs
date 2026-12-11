import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { chromium } from "playwright-core";

const out = fileURLToPath(new URL("../evidence/013bm/", import.meta.url));
mkdirSync(out, { recursive: true });
const base = process.env.NOWHERE_URL ?? "http://127.0.0.1:4173";
const browser = await chromium.launch({
  executablePath: process.env.NOWHERE_EDGE_PATH ?? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  headless: true,
});
const log = [];
const note = message => { log.push(message); console.log(message); };

function watch(page) {
  const external = [];
  const failed = [];
  page.on("pageerror", error => failed.push(error.message));
  page.on("response", response => {
    const url = response.url();
    if (!url.startsWith(base)) external.push(url);
    if (!response.ok() && response.status() !== 304) failed.push(`${response.status()} ${url}`);
  });
  return { external, failed };
}

async function shot(page, name) {
  await page.screenshot({ path: join(out, name), type: "jpeg", quality: 80 });
}

const desktop = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const home = await desktop.newPage();
const homeNet = watch(home);
await home.goto(`${base}/`);
await home.waitForSelector("h1");
assert.equal(await home.getByRole("button", { name: "개발용 샘플", exact: true }).count(), 0);
assert.equal(await home.getByRole("link", { name: /사진의 반대편/ }).count(), 0);
assert.equal(await home.getByText("신규 시안").count(), 0);
note("title hides dev samples and both prototypes");

await home.goto(`${base}/?dev`);
await home.getByRole("button", { name: "개발용 샘플", exact: true }).click();
await home.locator("[data-playtest='013b-a']").waitFor();
await home.locator("[data-entry='A-MS01']").waitFor();
assert.equal(await home.locator("[data-playtest]").count(), 2);
assert.match(await home.locator("[data-playtest='013b-a']").innerText(), /사진의 반대편 — A 시안/);
assert.match(await home.locator("[data-playtest='013b-b']").innerText(), /사진의 반대편 — B 시안/);
note("dev library keeps the old list and adds A and B");

const phone = await browser.newContext({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  deviceScaleFactor: 2,
  userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
});
const page = await phone.newPage();
const net = watch(page);
await page.addInitScript(() => {
  window.audioLog = [];
  for (const key of ["start", "stop"]) {
    const original = AudioBufferSourceNode.prototype[key];
    AudioBufferSourceNode.prototype[key] = function (...args) {
      window.audioLog.push({ key, length: Number(this.buffer.duration.toFixed(3)), loop: this.loop });
      return original.apply(this, args);
    };
  }
});
await page.goto(`${base}/?dev#library`);
await page.locator("[data-playtest='013b-a']").waitFor();
await shot(page, "library-390.jpg");
const before = await page.evaluate(() => ({
  save: localStorage.getItem("nowhere.play.v1"),
  settings: localStorage.getItem("nowhere.settings.v1"),
}));
await page.locator("[data-playtest='013b-a']").click();
await page.waitForURL(/\/playtest\/013b\/\?version=A/);
await page.locator("[data-action='start-sound']").waitFor();
await shot(page, "title-A-390.jpg");
assert.equal(await page.locator("main").getAttribute("data-version"), "A");
assert.equal(await page.locator("[data-action='library']").count(), 1);

await page.locator("[data-action='start-sound']").click();
await page.waitForFunction(() => document.querySelector("main").dataset.stage === "notice");
await page.waitForFunction(() => window.audioLog.some(item => item.key === "start" && item.loop && item.length > 5));
const heard = await page.evaluate(() => {
  const starts = window.audioLog.filter(item => item.key === "start" && item.loop && item.length > 5);
  const context = [...document.querySelectorAll("button")];
  return {
    loopingBeds: starts.length,
    statusText: document.querySelector("#audio-status").textContent,
    pressed: document.querySelector("#sound").getAttribute("aria-pressed"),
    retry: document.querySelector("#audio-retry").hidden,
  };
});
assert.equal(heard.pressed, "true");
assert.ok(heard.loopingBeds >= 1, JSON.stringify(heard));
assert.match(heard.statusText, /음원 준비 중|소리 재생 가능/);
note(`sound start measured in Chromium mobile emulation: ${JSON.stringify(heard)}`);

await page.locator("#pause").click();
await page.locator("dialog[open]").waitFor();
const stopped = await page.evaluate(() => window.audioLog.filter(item => item.key === "stop" && item.loop && item.length > 5).length);
assert.ok(stopped >= 1);
await page.locator("#volume").fill("40");
await page.locator("#resume").click();
await page.waitForFunction(() => window.audioLog.filter(item => item.key === "start" && item.loop && item.length > 5).length >= 2);
const afterResume = await page.evaluate(() => window.audioLog.filter(item => item.key === "start" && item.loop && item.length > 5).length);
assert.equal(afterResume, 2);
note("pause stops the bed and resume starts one continuation, not a stack");

await page.locator("#pause").click();
await page.locator("#library").click();
await page.waitForURL(/\/\?dev#library/);
await page.locator("[data-playtest='013b-b']").waitFor();
note("pause menu returns to the dev library and leaves the slice document");

await page.goto(`${base}/playtest/013b/?version=B`);
await page.reload();
await page.locator("[data-action='mode-B']").waitFor();
assert.equal(await page.locator("main").getAttribute("data-version"), "B");
assert.equal(await page.locator("[data-action='mode-B']").getAttribute("aria-pressed"), "true");
await page.locator("[data-action='start-sound']").click();
await page.waitForFunction(() => document.querySelector("main").dataset.stage === "notice");
await page.locator("[data-action='drawing']").click();
await page.locator("#pause").click();
await page.locator("#restart").click();
await page.locator("[data-action='mode-A']").click();
const versions = await page.evaluate(() => ({
  version: document.querySelector("main").dataset.version,
  beds: window.audioLog.filter(item => item.loop && item.length > 5),
}));
assert.equal(versions.version, "A");
const runningBeds = versions.beds.filter(item => item.key === "start").length - versions.beds.filter(item => item.key === "stop").length;
assert.ok(runningBeds <= 0, JSON.stringify(versions.beds));
note("returning to the title and switching A/B leaves no looping bed");

await page.goto(`${base}/playtest/013b/?version=A`);
const steps = ["start-sound", "drawing", "studio", "portrait", "portraitAfter", "print", "enter"];
for (const step of steps) await page.locator(`[data-action='${step}']`).click();
await page.waitForFunction(() => document.querySelector("main").dataset.stage === "focus");
await page.locator("[data-action='tap-focus']").click();
await page.waitForFunction(() => document.querySelector("main").dataset.stage === "call");
await page.locator("[data-action='call-memory']").click();
await page.locator("[data-action='hall']").click({ timeout: 20000 });
await page.locator("[data-action='ending']").click({ timeout: 20000 });
await page.waitForFunction(() => document.querySelector("main").dataset.stage === "ending");
await page.waitForFunction(() => document.querySelector("main").dataset.ending === "credits", null, { timeout: 40000 });
const credits = await page.locator(".credits-sheet").boundingBox();
const viewport = page.viewportSize();
assert.ok(credits);
assert.ok(credits.y >= 0 && credits.y + credits.height <= viewport.height + 1, JSON.stringify({ credits, viewport }));
await shot(page, "credits-A-390.jpg");
note("portrait credits sit inside the 390x844 viewport");

const storage = await page.evaluate(() => ({
  save: localStorage.getItem("nowhere.play.v1"),
  settings: localStorage.getItem("nowhere.settings.v1"),
  keys: Object.keys(localStorage),
}));
assert.equal(storage.save, before.save);
assert.equal(storage.settings, before.settings);
assert.deepEqual(net.external, []);
assert.deepEqual(net.failed, []);
assert.deepEqual(homeNet.external, []);
assert.deepEqual(homeNet.failed, []);
note(`storage unchanged (${storage.keys.length} keys) and no external or failed requests`);

await browser.close();
console.log(JSON.stringify({ ok: true, shots: ["library-390.jpg", "title-A-390.jpg", "credits-A-390.jpg"], log }, null, 2));
