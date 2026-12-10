// Production preview by default. Use NOWHERE_011_URL for a different local Vite address.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { assembleFor, LIB, profileFor } from "../../poc/phase1b/009a/run-009a.mjs";
import { FLAGSHIP_PERSONAS, profileOf } from "../../poc/phase1b/009a/personas.mjs";
import { hashOf, loadLibrary } from "../../poc/phase1b/005/engine/library.mjs";
import { createSession, serialize } from "../../poc/phase1b/005/engine/play.mjs";

const base = process.env.NOWHERE_011_URL ?? "http://127.0.0.1:4182/";
assert.match(base, /^http:\/\/(127\.0\.0\.1|localhost):\d+\/$/);
const output = fileURLToPath(new URL("../evidence/011/", import.meta.url));
const only = process.env.NOWHERE_011_PLAN;
const captureName = "NOWHERE 011 capture";
const recording = only === "record";
const library = loadLibrary(LIB);
const withShots = process.env.NOWHERE_011_NO_SHOTS !== "1";
const profiles = {
  FA2: { "fa2-yard": "schoolyard", "fa2-street": "night-train" }, FA1: ["playground"],
  FB1: ["night-portrait"], FB2: ["night-train"], FBmid: ["playground"], FBlate: ["night-portrait"],
  FC1: ["playground", "schoolyard"], FC2: ["playground"], FC3: ["night-train"],
  FD1: ["night-train"], FD2: ["schoolyard"],
};
const desktop = { width: 1440, height: 900 };
const mobile = { width: 390, height: 844 };
const errors = [];
const outgoing = [];
const missing = [];
const runs = [];
const browser = await chromium.launch({
  executablePath: process.env.NOWHERE_EDGE_PATH ?? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  headless: true,
  ...(recording ? {
    args: [`--auto-select-tab-capture-source-by-title=${captureName}`, "--enable-usermedia-screen-capturing"],
    ignoreDefaultArgs: ["--mute-audio"],
  } : {}),
});
mkdirSync(output, { recursive: true });
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const fixture = name => readFileSync(join(output, "photos", name + ".jpg"));

function game(personaKey, frozen = false) {
  const basePersona = FLAGSHIP_PERSONAS.find(item => item.key === personaKey) ?? FLAGSHIP_PERSONAS.find(item => item.key === "FB1");
  const birthDate = { FBmid: "1981-03-12", FBlate: "2006-06-11" }[personaKey];
  const persona = birthDate ? { ...basePersona, life: { ...basePersona.life, birthDate } } : basePersona;
  const { pkg: assembled, story } = assembleFor(library, persona.work, birthDate ? profileOf(persona) : profileFor(personaKey));
  assert.ok(assembled);
  const pkg = !frozen ? assembled : JSON.parse(readFileSync(new URL(
    `../../poc/phase1b/009a/runs/v0.4.0/flagships/${story.id}-${personaKey}.json`, import.meta.url
  ), "utf8"));
  assert.equal(hashOf({ ...pkg, hash: undefined }), pkg.hash);
  const expected = new Map(pkg.frame.finale.flatMap(piece => piece.blocks).flatMap(block =>
    (block.credits?.entries ?? []).map(record => [record.memoryId, record.photoRef])));
  const photos = pkg.records.map((id, index) => {
    const files = profiles[personaKey];
    const blob = fixture(Array.isArray(files) ? files[index] ?? files[0] : files[id]);
    const data = persona.photos.find(item => item.id === id);
    return {
      id, sha: sha(blob), encoded: blob.toString("base64"),
      meta: { ...data, name: id + ".jpg", status: "ready", width: 1600, height: 1200 },
    };
  });
  return { story, pkg, photos, expected, life: persona.life };
}

async function contextFor(viewport = desktop, motion = "reduce") {
  const context = await browser.newContext({ viewport, reducedMotion: motion, isMobile: viewport === mobile, hasTouch: viewport === mobile });
  await context.route("**/*", route => {
    const url = route.request().url();
    if (url.startsWith(base) || url.startsWith("blob:") || url.startsWith("data:")) {
      if (!/\.onnx|wasm|transformers|animegan/i.test(url)) return route.continue();
    }
    outgoing.push(url);
    return route.abort();
  });
  context.on("page", page => {
    page.setDefaultTimeout(10000);
    page.on("pageerror", error => errors.push(error.message));
    page.on("response", response => {
      if (response.status() >= 400 && response.url().startsWith(base)) missing.push(response.url());
    });
  });
  return context;
}

async function seed(page, item, { motion = false, mute = true } = {}) {
  const { pkg, story, photos, life } = item;
  const session = createSession(pkg, story, { paced: true });
  await page.goto(base);
  await page.evaluate(async ({ pkg, photos, life, file, motion, mute }) => {
    localStorage.setItem("nowhere.settings.v1", JSON.stringify({ mute, volume: 0.55, reduceMotion: motion, textScale: 1 }));
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("nowhere.vault.v1", 1);
      request.onupgradeneeded = () => {
        for (const store of ["profile", "photos", "packages", "cache"]) request.result.createObjectStore(store);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise((resolve, reject) => {
      const tx = db.transaction(["profile", "photos", "packages"], "readwrite");
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error);
      tx.objectStore("profile").put(life, "life");
      tx.objectStore("packages").put({ hash: pkg.hash, pkg, boundPhotos: pkg.records }, pkg.hash);
      for (const { id, meta, encoded } of photos) {
        const bytes = Uint8Array.from(atob(encoded), char => char.charCodeAt(0));
        tx.objectStore("photos").put({ id, meta, blob: new Blob([bytes], { type: "image/jpeg" }) }, id);
      }
    });
    db.close();
    localStorage.setItem("nowhere.play.v1", JSON.stringify(file));
  }, { pkg, photos, life, motion, mute, file: {
    entryId: "local:" + pkg.hash, packageHash: pkg.hash, storyId: story.id,
    storyVersion: pkg.storyVersion, engineVersion: pkg.engineVersion,
    kind: "local", pkg, storyHash: hashOf(story), session: serialize(session),
  } });
  await page.reload();
}

const button = (page, name) => page.getByRole("button", { name, exact: true });
const shell = page => page.locator(".play-shell");
const revealImg = page => page.locator(".photo-reveal img");
async function resume(page) {
  await button(page, "이어하기").click();
  await shell(page).or(page.locator(".title-screen [role=status]")).first().waitFor({ timeout: 10000 });
  assert.equal(await shell(page).count(), 1, await page.locator("main").innerText());
}

async function shot(page, name, settle = 0) {
  if (!withShots) return;
  await page.locator(".projection img").evaluateAll(imgs => Promise.all(imgs.map(img => img.decode().catch(() => {}))));
  if (settle) await page.waitForTimeout(settle);
  await page.screenshot({ path: join(output, name + ".jpg"), type: "jpeg", quality: 86 });
}

async function view(page) {
  return shell(page).evaluate(node => {
    const projection = document.querySelector(".projection");
    return { ...node.dataset, ...projection.dataset, line: node.querySelector(".line")?.textContent ?? "",
      overflow: document.documentElement.scrollWidth > innerWidth };
  });
}

async function photoEvidence(page, expected) {
  await revealImg(page).waitFor();
  const image = await revealImg(page).evaluate(async img => {
    await img.decode();
    const bytes = await fetch(img.src).then(response => response.arrayBuffer());
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    const size = img.getBoundingClientRect();
    return {
      sha: Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join(""),
      width: img.naturalWidth, height: img.naturalHeight,
      contained: getComputedStyle(img).objectFit === "contain" && size.height >= 120 && size.top >= 0 && size.bottom <= innerHeight,
      filtered: getComputedStyle(img).filter !== "none", src: img.src,
    };
  });
  assert.ok(expected.includes(image.sha), "photo must be a bound JPEG");
  assert.ok(image.contained && !image.filtered && image.src.startsWith("blob:"));
  assert.doesNotMatch(await page.locator(".photo-reveal").innerText(), /미분류|확인되지 않은 장면/);
  return image;
}

async function walk(page, options = {}) {
  const { picks = {}, order, onBeat, family = "" } = options;
  const chosen = [];
  const cues = new Set();
  let credits = false;
  let title = false;
  for (let step = 0; step < 420; step++) {
    const playing = await view(page);
    assert.equal(playing.overflow, false, `${family} ${playing.scene}`);
    if (playing.phase === "ended") {
      assert.ok(credits && title);
      return { steps: step, chosen, cues: [...cues] };
    }
    if (playing.framing && playing.framing !== "open") cues.add(playing.framing);
    if (playing.parallel) cues.add(playing.parallel);
    if (playing.asset) cues.add(playing.asset);
    if (playing.camera) cues.add(playing.camera);
    if (await onBeat?.(playing)) return { chosen, cues: [...cues] };
    if (playing.phase === "map") {
      const nodes = page.locator(".chapter-node:enabled");
      const preferred = order?.find(slot => !cues.has("slot:" + slot));
      const target = preferred ? nodes.locator(`xpath=self::*[@data-slot='${preferred}']`) : nodes.first();
      if (await target.count()) {
        cues.add("slot:" + await target.getAttribute("data-slot"));
        await target.click();
      } else {
        const hidden = button(page, "새롭게 발견한 장면");
        if (await hidden.count()) await hidden.click();
        else await button(page, "엔딩으로").click();
      }
    } else if (playing.beat === "choice") {
      const choices = page.locator(".choices button");
      const options = await choices.evaluateAll(list => list.map(element => element.dataset.option));
      const prefer = picks[chosen.length];
      const id = prefer && options.includes(prefer) ? prefer : options[0];
      chosen.push(id);
      await choices.locator(`xpath=self::*[@data-option='${id}']`).click();
      await page.locator(".choices-picked").waitFor({ state: "detached" });
    } else {
      if (playing.beat === "credits") credits = true;
      if (playing.beat === "title") {
        title = true;
        assert.equal(await page.getByRole("img", { name: "NOW HERE", exact: true }).count(), 1);
      } else assert.equal(await page.getByRole("img", { name: "NOW HERE", exact: true }).count(), 0);
      await page.locator("button.continue").click();
    }
  }
  assert.fail("Did not reach end: " + family);
}

const plans = [
  { key: "FA2", name: "paper", picks: ["loud","admit","ordinary","let","tell","look","fine","side","well"], want: ["paper","school"], shots: true },
  { key: "FA2", name: "eyes", picks: ["quiet","lend","make","no","hold","keep","eyes","same","ahead","quiet"], want: ["eyes","school"], viewport: mobile, mobileShot: true },
  { key: "FA1", name: "back", picks: ["unsure","search","one","first","half","back"], want: ["yard"] },
  { key: "FB1", name: "early", picks: ["meal","mom","music","gave","give","friend"], want: ["earlyRoom","station"], shots: true, frozen: true },
  { key: "FB2", name: "cassette", picks: ["slow","dad","sea","laugh","half","nothing"], want: ["cassetteRoom","station"], viewport: mobile, mobileShot: true },
  { key: "FBmid", name: "radio", picks: ["safe","other","shoes","gave","half","friend"], want: ["home","station"] },
  { key: "FBlate", name: "phone", picks: ["okay","dad","music","laugh","give","wish"], want: ["recentRoom","station"] },
  { key: "FB1", name: "none", picks: ["none","none","camera","firm","keep","wish"], want: ["earlyRoom","station"] },
  { key: "FC2", name: "home", picks: ["game","let","up","swap"], want: ["adult","child","lowHome","mark-high","marks"], shots: true },
  { key: "FC1", name: "mine-first", picks: ["down","near","hold","around","date"], order: ["mine","photo"], want: ["slot:mine","child","mark"], viewport: mobile, frozen: true, mobileShot: true },
  { key: "FC3", name: "street", picks: ["snack","follow","ahead","plain"], want: ["adult","child","mark"] },
  { key: "FD2", name: "pool", picks: ["wait","learn","bold","laugh","laugh"], want: ["waiting","split","left","right","joined"], viewport: mobile, shots: true },
  { key: "FD1", name: "office", picks: ["work","quit","light","name","who"], want: ["waiting","split","joined"], shots: true },
  { key: "FD1", name: "outside", picks: ["walk","care","steady","sorry","fine"], want: ["waiting","split","joined"] },
];

async function playPlan(plan) {
  const item = game(plan.key, plan.frozen);
  const context = await contextFor(plan.viewport, plan.shots ? "no-preference" : "reduce");
  const page = await context.newPage();
  const touched = new Set();
  const photos = [];
  const prefix = `${item.story.id}-${plan.name}`;
  async function capture(name, delay) {
    if (!plan.shots || touched.has(name)) return;
    touched.add(name);
    await shot(page, prefix + "-" + name, delay);
  }
  try {
    await seed(page, item);
    await resume(page);
    const result = await walk(page, { ...plan, family: prefix, onBeat: async current => {
      if (current.framing === "paper") await capture("aperture", 100);
      if (current.scene === "aud.stage") await capture("school", 700);
      if (current.line.startsWith("당신은 박수를 친다")) await capture("applause", 350);
      if (current.asset === "station") await capture("station", 680);
      if (current.asset === "earlyRoom" && current.scene === "say.morning.early") await capture("morning", 680);
      if (current.asset === "home" && current.scene === "hgt.open.home") await capture("adult", 680);
      if (current.asset === "lowHome" && current.scene === "hgt.low") await capture("child", 380);
      if (current.framing === "marks") await capture("marks", 1150);
      if (current.scene === "two.them" && current.parallel === "split" && current.beat === "cue") await capture("split", 720);
      if (current.scene === "two.call" && current.parallel === "joined" && current.beat === "cue") await capture("joined", 750);
      if (current.phase === "finale" && current.framing === "black") await capture("before-photo", 100);
      if (plan.mobileShot && current.phase === "chapter" && !touched.has("mobile") && (
        current.framing === "eyes" || current.asset === "station" || current.scene === "hgt.low"
      )) {
        touched.add("mobile");
        await shot(page, prefix + "-mobile");
      }
      if (current.beat === "record") {
        if (plan.name === "early" && !photos.length) {
          await page.waitForFunction(() => JSON.parse(localStorage.getItem("nowhere.play.v1"))?.session?.presented?.kind === "record");
          await page.reload();
          await resume(page);
          assert.equal((await view(page)).resuming, "true");
        }
        const saved = await page.waitForFunction(previous => {
          const beat = JSON.parse(localStorage.getItem("nowhere.play.v1"))?.session?.presented;
          return beat?.kind === "record" && beat.record !== previous ? beat.record : false;
        }, photos.at(-1)?.record);
        const record = await saved.jsonValue();
        const expected = item.photos.find(photo => photo.id === item.expected.get(record));
        assert.ok(expected, `expected attachment for ${record}`);
        const image = await photoEvidence(page, [expected.sha]);
        photos.push({ record, sha: image.sha, width: image.width, height: image.height });
        if (plan.name === "paper") await capture("photo-in", 105);
        await capture("photo", 900);
      }
      if (current.beat === "credits") {
        assert.ok(await page.locator(".credits .memory-card img").count());
        await capture("credits", 200);
      }
      if (current.beat === "title") await capture("ending", 950);
    } });
    assert.ok(photos.length);
    for (const cue of plan.want) assert.ok(result.cues.includes(cue), `${prefix} missing ${cue}; choices: ${result.chosen}`);
    console.log(`${prefix}: ${result.steps} steps, ${result.chosen.length} choices, ${photos.length} photo reveal(s)`);
    return { name: prefix, package: item.pkg.hash, legacy: Boolean(plan.frozen), viewport: plan.viewport ?? desktop, ...result, photos };
  } finally {
    await context.close();
  }
}

async function toPhotos(page) {
  await button(page, "새 게임").click();
  await page.waitForFunction(() => Boolean(document.querySelector("input[type=date]")?.value));
  await button(page, "다음").click();
  await button(page, "건너뛰기").click();
  await page.getByRole("heading", { name: "사진", exact: true }).waitFor();
}

async function privacyTest(action, pending) {
  console.log(`Privacy: ${action}, ${pending ? "pending" : "visible"}`);
  const context = await contextFor();
  const page = await context.newPage();
  const other = await context.newPage();
  try {
    const item = game("FB1");
    await seed(page, item);
    await other.goto(base);
    await toPhotos(other);
    await page.bringToFront();
    if (pending) await page.evaluate(() => {
      window.nowhereVaultTest = {
        before(label) {
          if (label === "photoReveal") return new Promise(resolve => { window.release011 = resolve; });
        },
      };
    });
    await resume(page);
    await walk(page, { onBeat: current => current.beat === "record" });
    const src = pending ? null : (await photoEvidence(page, item.photos.map(photo => photo.sha))).src;
    if (pending) {
      await page.waitForFunction(() => Boolean(window.release011));
      assert.equal(await revealImg(page).count(), 0);
    }
    console.log(`  reached ${pending ? "pending gate" : "decoded photo"}`);
    if (action === "erase") {
      await button(other, "이 기기의 기록 지우기").click();
      await other.getByText("지웠습니다.").waitFor();
    } else if (action === "delete") {
      await button(other, "빼기").click();
    } else {
      await button(other, "이야기를 찾는다").click();
      await button(other, "이 장면은 쓰지 않기").click();
      await button(other, "이 확인으로 이야기를 고른다").click();
    }
    await shell(page).waitFor({ state: "detached" });
    assert.equal(await revealImg(page).count(), 0);
    if (src) {
      const accessible = await page.evaluate(url => Promise.race([
        fetch(url).then(() => true, () => false),
        new Promise(resolve => setTimeout(() => resolve("timeout"), 1800)),
      ]), src);
      assert.equal(accessible, false, "the old Blob URL must be revoked");
    }
    if (pending) await page.evaluate(() => window.release011());
    await button(page, "이어하기").click();
    await page.locator(".title-screen [role=status]").waitFor();
    assert.equal(await shell(page).count(), 0);
    return { action, pending, detached: true, revoke: src ? true : null, blockedResume: true };
  } finally {
    await context.close();
  }
}

async function ordinaryGame() {
  const context = await contextFor(mobile);
  const page = await context.newPage();
  try {
    await page.goto(base);
    await button(page, "새 게임").click();
    await page.getByLabel("생년월일").fill("1991-05-02");
    await button(page, "다음").click();
    const themes = page.locator("[data-fold=themes]");
    await themes.locator("summary").click();
    const refuse = themes.getByRole("button", { name: "쓰지 않기", exact: true });
    await refuse.first().click();
    await button(page, "건너뛰기").click();
    const bypass = button(page, "확인 없이 이야기를 고른다");
    assert.equal(await bypass.isEnabled(), false);
    await page.locator("[data-import=files]").setInputFiles(join(output, "photos", "playground.jpg"));
    await bypass.click();
    const start = button(page, "이야기를 시작한다");
    await start.waitFor();
    assert.equal(await page.locator("[data-screen=profile]").getAttribute("data-model-calls"), "0");
    await start.click();
    await shell(page).waitFor();
    const result = await walk(page, { onBeat: async current => {
      if (current.beat !== "record") return false;
      await photoEvidence(page, [await revealImg(page).evaluate(async img => {
        const bytes = await fetch(img.src).then(res => res.arrayBuffer());
        return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), byte => byte.toString(16).padStart(2, "0")).join("");
      })]);
      assert.equal(await page.locator(".photo-reveal .memory-date").count(), 0);
      assert.equal(await revealImg(page).evaluate(img => getComputedStyle(img).animationName), "none");
      await shot(page, "ordinary-undated-mobile");
      return true;
    } });
    assert.equal(await revealImg(page).count(), 1);
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("nowhere.play.v1")));
    const storedStory = library.stories.find(story => story.id === stored.storyId);
    assert.ok(storedStory && !(storedStory.consent?.length));
    return { result, story: storedStory.id, photoRequired: true, undated: true, reducedMotion: true, muted: true, consentRefused: true };
  } finally {
    await context.close();
  }
}

async function unusablePhoto() {
  const context = await contextFor({ width: 844, height: 390 }, "no-preference");
  const page = await context.newPage();
  try {
    const item = game("FB1");
    item.photos[0].encoded = Buffer.from("unreadable fixture").toString("base64");
    await seed(page, item, { motion: true });
    await button(page, "이어하기").evaluate(element => { element.click(); element.click(); });
    await shell(page).waitFor();
    assert.equal(await shell(page).count(), 1);
    const result = await walk(page, { onBeat: async current => {
      if (current.beat !== "record") return false;
      await page.locator(".photo-reveal[data-reveal=unavailable]").waitFor();
      assert.equal(await revealImg(page).count(), 0);
      assert.match(await page.locator(".photo-reveal").innerText(), /사진을 볼 수 없습니다/);
      await page.locator("button.continue").press("Enter");
      assert.notEqual((await view(page)).beat, "record");
      return true;
    } });
    assert.equal(await shell(page).count(), 1);
    return { fallback: true, keyboardAdvance: true, repeatedResume: true, landscape: [844, 390], ...result };
  } finally {
    await context.close();
  }
}

async function performanceEvidence() {
  const context = await browser.newContext({ viewport: desktop });
  const page = await context.newPage();
  const devtools = await context.newCDPSession(page);
  async function measure() {
    await page.goto(base, { waitUntil: "load" });
    await page.locator(".projection img").evaluate(img => img.decode());
    return page.evaluate(() => {
      const timing = performance.getEntriesByType("navigation")[0];
      const entries = performance.getEntriesByType("resource");
      return { loadMs: Math.round(timing.loadEventEnd), resources: entries.map(e => ({
        path: new URL(e.name).pathname, transfer: e.transferSize, encoded: e.encodedBodySize,
      })) };
    });
  }
  try {
    await devtools.send("Performance.enable");
    const cold = await measure();
    const warm = await measure();
    await shot(page, "title-desktop", 250);
    await seed(page, game("FC2"), { mute: false });
    await resume(page);
    let measuring = false;
    await walk(page, { onBeat: async current => {
      if (measuring || !current.scene?.startsWith("hgt.go.")) return false;
      measuring = true;
      await page.evaluate(() => {
        window.nowhereFrames = [];
        const collect = t => {
          window.nowhereFrames.push(t);
          if (window.nowhereFrames.length < 90) requestAnimationFrame(collect);
        };
        requestAnimationFrame(collect);
      });
      return false;
    } });
    await page.waitForFunction(() => window.nowhereFrames?.length === 90);
    const frames = await page.evaluate(() => window.nowhereFrames);
    const intervals = frames.slice(1).map((time, i) => time - frames[i]).sort((a, b) => a - b);
    const metrics = await devtools.send("Performance.getMetrics");
    return { cold, warm, frameCount: frames.length, p95FrameMs: intervals[Math.floor(intervals.length * .95)],
      jsHeapBytes: metrics.metrics.find(metric => metric.name === "JSHeapUsedSize")?.value };
  } finally {
    await context.close();
  }
}

async function recordBrowser() {
  const context = await contextFor(mobile, "no-preference");
  const page = await context.newPage();
  const item = game("FD2");
  try {
    await seed(page, item, { mute: false });
    await resume(page);
    let started = false;
    let holdFor = 0;
    await walk(page, { picks: ["wait","learn","bold","laugh","laugh"], onBeat: async current => {
      if (!started && current.scene === "two.them") {
        await page.evaluate(title => {
          document.title = title;
          const trigger = document.createElement("button");
          trigger.id = "record-011";
          trigger.textContent = "Record";
          trigger.style.cssText = "position:fixed;z-index:100;left:0;top:0";
          trigger.onclick = () => {
            trigger.remove();
            window.capture011 = navigator.mediaDevices.getDisplayMedia({
              video: { frameRate: { ideal: 25, max: 30 } }, audio: true, preferCurrentTab: true,
            }).then(async stream => {
              if (stream.getVideoTracks()[0]?.getSettings().displaySurface !== "browser" || !stream.getAudioTracks().length) {
                stream.getTracks().forEach(track => track.stop());
                throw new Error("Expected the test tab with audio");
              }
              const parts = [];
              const recorder = new MediaRecorder(stream, { mimeType: "video/webm", videoBitsPerSecond: 800000, audioBitsPerSecond: 64000 });
              const context = new AudioContext();
              await context.resume();
              const analyser = context.createAnalyser();
              context.createMediaStreamSource(stream).connect(analyser);
              const amplitudes = [];
              const bins = new Float32Array(analyser.fftSize);
              const meter = window.setInterval(() => {
                analyser.getFloatTimeDomainData(bins);
                amplitudes.push(Math.sqrt(bins.reduce((sum, value) => sum + value * value, 0) / bins.length));
              }, 70);
              const { width, height, frameRate, displaySurface } = stream.getVideoTracks()[0].getSettings();
              const started = performance.now();
              recorder.ondataavailable = event => parts.push(event.data);
              recorder.start();
              return () => new Promise(resolve => {
                recorder.onstop = () => {
                  window.clearInterval(meter);
                  stream.getTracks().forEach(track => track.stop());
                  void context.close();
                  const blob = new Blob(parts, { type: "video/webm" });
                  const reader = new FileReader();
                  reader.onload = () => resolve({ url: reader.result, durationMs: Math.round(performance.now() - started),
                    video: { width, height, frameRate, displaySurface },
                    maxRms: Math.max(...amplitudes), quietSamples: amplitudes.filter(v => v < .001).length });
                  reader.readAsDataURL(blob);
                };
                recorder.stop();
              });
            });
          };
          document.body.append(trigger);
        }, captureName);
        await page.locator("#record-011").click();
        await page.evaluate(() => window.capture011.then(() => true));
        started = true;
        holdFor = 1500;
      }
      if (current.scene === "two.call" && current.parallel === "right" && current.beat === "cue") holdFor = 640;
      if (current.scene === "two.call" && current.parallel === "left" && current.beat === "cue") holdFor = 1400;
      if (current.scene === "two.call" && current.parallel === "joined" && current.beat === "cue") holdFor = 1350;
      if (current.phase === "finale" && current.framing === "black") holdFor = 750;
      if (current.beat === "record") {
        await photoEvidence(page, item.photos.map(photo => photo.sha));
        await page.waitForTimeout(2100);
        return true;
      }
      if (holdFor) {
        await page.waitForTimeout(holdFor);
        holdFor = 0;
      }
      return false;
    } });
    const { url, ...metadata } = await page.evaluate(async () => (await window.capture011)());
    assert.ok(metadata.maxRms > .003 && metadata.quietSamples > 0);
    const bytes = Buffer.from(url.split(",")[1], "base64");
    writeFileSync(join(output, "MS26-tab-play.webm"), bytes);
    writeFileSync(join(output, "recording.json"), JSON.stringify({ ...metadata, bytes: bytes.length }, null, 2) + "\n");
    console.log("Recorded `MS26-tab-play.webm`", metadata);
  } finally {
    await context.close();
  }
}

try {
  for (const plan of plans.filter(plan => !only || plan.name === only)) runs.push(await playPlan(plan));
  if (recording) await recordBrowser();
  if (!only || only === "privacy") {
    const privacy = [];
    for (const action of ["exclude", "delete", "erase"]) {
      for (const pending of [false, true]) privacy.push(await privacyTest(action, pending));
    }
    const ordinary = await ordinaryGame();
    const fallback = await unusablePhoto();
    const performance = await performanceEvidence();
    writeFileSync(join(output, only ? "privacy-results.json" : "results.json"), JSON.stringify({
      browser: browser.version(), runs, privacy, ordinary, fallback, performance, errors, outgoing, missing,
    }, null, 2) + "\n");
    console.log(`011: ${runs.length} full runs, ${privacy.length} privacy cases, normal undated photo passed`);
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(outgoing, []);
  assert.deepEqual(missing, []);
} finally {
  await browser.close();
}
