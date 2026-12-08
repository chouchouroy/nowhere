import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { chromium } from "playwright-core";

const out = fileURLToPath(new URL("../evidence/007/", import.meta.url));
const base = process.env.NOWHERE_URL ?? "http://127.0.0.1:5173";
const chrome = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const executablePath = process.env.NOWHERE_BROWSER ?? (existsSync(chrome) ? chrome : undefined);
const saveKey = "nowhere.play.v1";
const settingsKey = "nowhere.settings.v1";
const entries = ["A-MS01", "B-MS07", "C-MS04", "A-MS07"];
const desktop = { viewport: { width: 1440, height: 900 } };
const mobile = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 };
const short = { ...mobile, viewport: { width: 320, height: 568 } };
const keep = process.env.NOWHERE_NO_EVIDENCE !== "1";
const reports = [];
const errors = [];
const seen = new Set();
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ executablePath, headless: true });

function button(page, name) {
  return page.getByRole("button", { name, exact: true });
}

async function click(page, name, touch = false) {
  if (touch) await button(page, name).tap();
  else await button(page, name).click();
}

async function observed(context) {
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on("pageerror", error => errors.push(error.message));
  page.on("response", response => {
    if (response.url().startsWith(base) && response.status() >= 400) errors.push(response.status() + " " + response.url());
  });
  return page;
}

async function shot(page, name) {
  if (!keep || seen.has(name) || name.startsWith("motion-")) return;
  seen.add(name);
  await page.locator(".exposure img").evaluate(img => img.decode());
  await page.screenshot({ path: join(out, name + ".jpg"), type: "jpeg", quality: 87, animations: "disabled" });
}

async function layout(page) {
  const issues = await page.evaluate(() => {
    const bad = [];
    if (document.documentElement.scrollWidth > innerWidth + 1) bad.push("horizontal overflow");
    for (const button of document.querySelectorAll("button:enabled")) {
      if (!button.getClientRects().length || button.closest("dialog:not([open])")) continue;
      const box = button.getBoundingClientRect();
      if (box.width < 44 || box.height < 43.9) bad.push("touch target " + button.textContent);
    }
    const title = document.querySelector("h1 .wordmark, .ending-sequence .wordmark");
    if (title && title.getBoundingClientRect().right > innerWidth) bad.push("title cropped");
    return bad;
  });
  assert.deepEqual(issues, []);
}

async function start(page, id, touch = false) {
  const url = new URL(page.url());
  if (!url.searchParams.has("dev")) {
    url.searchParams.set("dev", "");
    await page.goto(url.toString());
  }
  await click(page, "개발용 샘플", touch);
  const entry = page.locator(`[data-entry="${id}"]`);
  if (touch) await entry.tap();
  else await entry.click();
  if (await page.getByRole("dialog", { name: "새 게임을 시작할까요?" }).isVisible()) await click(page, "새 게임 시작", touch);
}

async function raw(page) {
  return page.evaluate(key => localStorage.getItem(key), saveKey);
}

async function awaitSignal(page, audible) {
  await page.waitForFunction(audible => {
    const ctx = window.nowhereTestAudio;
    if (!ctx || ctx.state !== "running") return false;
    const wave = new Float32Array(ctx.probe.fftSize);
    ctx.probe.getFloatTimeDomainData(wave);
    return audible ? wave.some(sample => Math.abs(sample) > 0.001) : wave.every(sample => Math.abs(sample) < 0.0001);
  }, audible);
}

async function finish(page, id, label, { record = false, touch = false } = {}) {
  const results = { id, display: label, places: new Set(), beats: new Set(), phases: new Set(), steps: 0 };
  const shell = page.locator(".play-shell");
  for (let index = 0; index < 360; index++) {
    results.steps++;
    const phase = await shell.getAttribute("data-phase");
    const beat = await shell.getAttribute("data-beat");
    const asset = await page.locator(".projection").getAttribute("data-asset");
    results.phases.add(phase);
    if (beat) results.beats.add(beat);
    if (phase === "chapter" || phase === "prologue" || phase === "hidden") results.places.add(asset);

    const revealed = await page.getByLabel("NOW HERE", { exact: true }).count();
    assert.equal(revealed > 0, beat === "title" || phase === "ended", `${id}: title timing`);
    if (index === 0 || phase === "map" || beat === "choice" || beat === "credits" || beat === "title") await layout(page);
    if (phase === "ended") break;
    if (record && beat === "cue" && await shell.locator(".play-identity small").innerText() === "설치 첫 밤 / 밤") await awaitSignal(page, false);
    if (beat === "title") {
      if (record) {
        const mark = page.locator(".ending-sequence .wordmark");
        assert.equal(await mark.evaluate(el => parseFloat(getComputedStyle(el).gap)) < 2, true);
        await page.waitForTimeout(4100);
        assert.ok(await mark.evaluate(el => parseFloat(getComputedStyle(el).gap)) > 5);
      }
      await shot(page, `${label}-ending-${id}`);
      await click(page, "마치기", touch);
      continue;
    }
    if (phase === "map") {
      if (id === "B-MS07" && !(await page.locator(".chapter-node:disabled").count())) await shot(page, `${label}-timeline`);
      const hidden = button(page, "새롭게 발견한 장면");
      if (await hidden.isVisible()) {
        await hidden.click();
        assert.equal(await shell.getAttribute("data-phase"), "hidden");
        if (id === "B-MS07") await shot(page, `${label}-discovery`);
        continue;
      }
      const chapter = page.locator(".chapter-node:enabled").first();
      if (await chapter.count()) await chapter.click();
      else await click(page, "엔딩으로", touch);
      continue;
    }
    if (beat === "dialogue" || beat === "cue") await shot(page, `${label}-location-${asset}`);
    if (id === "B-MS07" && ["dialogue", "narration", "record", "credits"].includes(beat)) await shot(page, `${label}-${beat}`);
    if (beat === "choice") {
      if (id === "B-MS07") await shot(page, `${label}-choice`);
      const choice = page.locator(".choices button");
      const preferred = id === "A-MS01" ? page.locator('[data-option="ask"]') : choice.first();
      const pick = await preferred.count() ? preferred : choice.first();
      if (touch) await pick.tap();
      else await pick.click();
      if (record) await page.waitForTimeout(470);
    } else {
      await click(page, "계속");
    }
  }
  assert.ok(results.phases.has("ended"), id);
  assert.ok(results.beats.has("choice") && results.beats.has("record") && results.beats.has("credits"), id);
  assert.ok(results.phases.has("hidden"), id);
  reports.push({ ...results, places: [...results.places], beats: [...results.beats], phases: [...results.phases] });
}

async function sweep(label, viewport) {
  const context = await browser.newContext({ ...viewport, reducedMotion: "reduce" });
  try {
    const page = await observed(context);
    for (const id of entries) {
      await page.goto(base);
      await layout(page);
      await shot(page, `${label}-title`);
      assert.equal(await page.locator(".projection-title .plate").evaluate(el => getComputedStyle(el).animationName), "none");
      await start(page, id, label === "mobile");
      await finish(page, id, label, { touch: label === "mobile" });
    }
  } finally { await context.close(); }
}

async function resilience() {
  const context = await browser.newContext({ ...short, reducedMotion: "reduce" });
  try {
    const page = await observed(context);
    await page.goto(base);
    await click(page, "설정", true);
    await layout(page);
    await page.getByLabel("글자 크기").focus();
    await page.keyboard.press("End");
    await click(page, "돌아가기", true);
    await start(page, "B-MS07", true);
    await page.locator(".chapter-node:enabled").first().tap();
    await click(page, "계속", true);
    const before = await page.locator(".beat").innerText();
    const saved = await raw(page);
    // A 006 save has this same envelope without an integrity checksum.
    const old = JSON.parse(saved);
    delete old.checksum;
    await page.evaluate(({ key, old }) => localStorage.setItem(key, JSON.stringify(old)), { key: saveKey, old });
    await page.reload();
    await click(page, "이어하기", true);
    assert.equal(await page.locator(".beat").innerText(), before);
    await layout(page);
    await shot(page, "narrow-resume");
    await page.setViewportSize({ width: 568, height: 320 });
    await layout(page);
    await page.setViewportSize(short.viewport);
    for (let i = 0; i < 100 && !(await page.locator(".choices").count()); i++) await click(page, "계속", true);
    const pending = await page.locator(".choices").innerText();
    await page.reload();
    await click(page, "이어하기", true);
    assert.equal(await page.locator(".choices").innerText(), pending);

    await click(page, "멈춤", true);
    await click(page, "타이틀로", true);
    if (!new URL(page.url()).searchParams.has("dev")) await page.goto(new URL("/?dev", page.url()).toString());
    await click(page, "개발용 샘플", true);
    const unchanged = await raw(page);
    await page.locator('[data-entry="C-MS04"]').tap();
    await click(page, "닫기", true);
    assert.equal(await raw(page), unchanged);
    await page.locator('[data-entry="C-MS04"]').tap();
    await page.evaluate(key => localStorage.setItem(key, "other tab"), saveKey);
    await click(page, "새 게임 시작", true);
    assert.equal(await raw(page), "other tab");
    assert.match(await page.getByRole("status").innerText(), /바뀌었습니다/);

    for (const [file, message] of [
      ["{", /손상/],
      [JSON.stringify({ ...old, session: { ...old.session, queue: [{ if: {}, then: [] }] } }), /손상/],
      [JSON.stringify({ ...old, session: { ...old.session, queue: {} } }), /손상/],
      [JSON.stringify({ ...old, packageHash: "previous" }), /실행할 수 없는/],
      [JSON.stringify({ ...JSON.parse(saved), session: { ...old.session, carriedClues: ["changed"] } }), /손상/],
    ]) {
      await page.evaluate(({ key, file }) => localStorage.setItem(key, file), { key: saveKey, file });
      await page.reload();
      await click(page, "이어하기", true);
      assert.match(await page.getByRole("status").innerText(), message);
      assert.equal(await raw(page), file);
    }

    await page.evaluate(({ key, saved }) => localStorage.setItem(key, saved), { key: saveKey, saved });
    await page.reload();
    await click(page, "이어하기", true);
    await page.evaluate(() => {
      const write = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key === "nowhere.play.v1") throw new DOMException("Full", "QuotaExceededError");
        return write.call(this, key, value);
      };
    });
    await click(page, "계속", true);
    assert.notEqual(await page.locator(".beat").innerText(), before);
    assert.equal(await raw(page), saved);
    assert.match(await page.getByRole("status").innerText(), /공간이 부족/);

    await page.reload();
    if (!new URL(page.url()).searchParams.has("dev")) await page.goto(new URL("/?dev", page.url()).toString());
    await click(page, "개발용 샘플", true);
    await click(page, "저장 기록 삭제", true);
    await click(page, "기록 삭제", true);
    assert.equal(await raw(page), null);

    const noAccess = await observed(context);
    await noAccess.addInitScript(() => {
      Storage.prototype.getItem = () => { throw new DOMException("Blocked", "SecurityError"); };
    });
    await noAccess.goto(base);
    await click(noAccess, "이어하기");
    assert.match(await noAccess.getByRole("status").innerText(), /접근/);
    await start(noAccess, "B-MS07");
    assert.match(await noAccess.getByRole("status").innerText(), /저장할 수 없습니다/);
    await noAccess.locator(".chapter-node:enabled").first().click();
    await click(noAccess, "계속");
  } finally { await context.close(); }
}

async function fixture() {
  const context = await browser.newContext({ ...short, reducedMotion: "reduce" });
  try {
    const page = await observed(context);
    const pkg = JSON.parse(readFileSync(new URL("../../poc/phase1b/005/test/single-chapter.fixture.json", import.meta.url), "utf8"));
    const endings = [];
    for (const option of ["window", "door"]) {
      await page.goto(new URL("/?dev", base).toString());
      await page.evaluate(async pkg => {
        const { CATALOG } = await import("/src/catalog-samples.ts");
        CATALOG.push({ id: pkg.storyId, user: "시험", title: pkg.title, pkg, story: { id: pkg.storyId } });
      }, pkg);
      // The deck is rendered when the title interaction opens it.
      await start(page, "FIXTURE");
      assert.equal(await page.locator(".chapter-node").count(), 1);
      await page.locator(".chapter-node").first().tap();
      assert.equal(await page.locator(".projection").getAttribute("data-asset"), "library");
      await click(page, "계속");
      await page.locator(`[data-option="${option}"]`).tap();
      assert.equal(await page.locator(".projection").getAttribute("data-asset"), "library");
      await click(page, "계속");
      assert.equal(await button(page, "새롭게 발견한 장면").count(), 0);
      await click(page, "엔딩으로");
      endings.push(await page.locator(".line").innerText());
      await click(page, "계속");
      await click(page, "마치기");
      assert.equal(await page.locator(".play-shell").getAttribute("data-phase"), "ended");
    }
    assert.equal(new Set(endings).size, 2);
  } finally { await context.close(); }
}

async function soundAndMotion() {
  const temp = keep ? await mkdtemp(join(tmpdir(), "nowhere-007-")) : null;
  const context = await browser.newContext({
    ...desktop,
    ...(temp ? { recordVideo: { dir: temp, size: { width: 960, height: 600 } } } : {}),
  });
  const page = await observed(context);
  const video = page.video();
  let completed = false;
  try {
    await context.addInitScript(() => {
      const Base = window.AudioContext;
      window.AudioContext = class extends Base {
        constructor() {
          super();
          window.nowhereTestAudio = this;
          this.probe = this.createAnalyser();
          this.probe.fftSize = 512;
          const connect = AudioNode.prototype.connect;
          AudioNode.prototype.connect = function (node, ...args) {
            if (node === window.nowhereTestAudio?.destination) connect.call(this, window.nowhereTestAudio.probe);
            return connect.call(this, node, ...args);
          };
        }
      };
    });
    await page.goto(base);
    assert.equal(await page.evaluate(() => Boolean(window.nowhereTestAudio)), false);
    await click(page, "설정");
    await layout(page);
    await shot(page, "desktop-settings");
    await page.getByLabel("음소거").uncheck();
    await awaitSignal(page, true);
    await page.getByLabel("음량").focus();
    await page.keyboard.press("Home");
    await awaitSignal(page, false);
    await page.keyboard.press("End");
    await page.getByLabel("움직임 줄이기").check();
    await click(page, "돌아가기");
    assert.equal(await page.locator(".projection-title .plate").evaluate(el => getComputedStyle(el).animationName), "none");
    await click(page, "설정");
    await page.getByLabel("움직임 줄이기").uncheck();
    await click(page, "돌아가기");

    const mode = await context.newCDPSession(page);
    await mode.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    const timings = await page.evaluate(() => new Promise(resolve => {
      const samples = [];
      let previous;
      function frame(now) {
        if (previous !== undefined) samples.push(now - previous);
        previous = now;
        if (samples.length < 60) requestAnimationFrame(frame);
        else resolve(samples.sort((a,b) => a-b));
      }
      requestAnimationFrame(frame);
    }));
    await mode.send("Emulation.setCPUThrottlingRate", { rate: 1 });
    reports.push({ titleFrames: timings.length, cpuThrottle: 4, p50Ms: timings[30], p95Ms: timings[56] });
    await start(page, "B-MS07");
    await finish(page, "B-MS07", "motion", { record: true });
    completed = true;
  } finally {
    await context.close();
    if (temp) {
      if (completed && video && !errors.length) await video.saveAs(join(out, "transitions.webm"));
      await rm(temp, { recursive: true, force: true });
    }
  }
}

try {
  const jobs = await Promise.allSettled([sweep("desktop", desktop), sweep("mobile", mobile), resilience(), fixture()]);
  for (const job of jobs) if (job.status === "rejected") errors.push(job.reason.stack ?? String(job.reason));
  if (!errors.length) await soundAndMotion();
  console.log(JSON.stringify(reports, null, 2));
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
