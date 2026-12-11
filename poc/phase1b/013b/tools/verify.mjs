import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { extname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(new URL("../../../../web/package.json", import.meta.url));
const { chromium } = require("playwright-core");
const root = fileURLToPath(new URL("../slice/", import.meta.url));
const output = fileURLToPath(new URL("../evidence/", import.meta.url));
const versions = {
  A: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  B: { viewport: { width: 1280, height: 720 } },
};
const record = process.argv[2] === "--record" ? process.argv[3] : null;
if (process.argv[2] === "--record" && !versions[record]) throw new Error("Specify --record A or --record B");
const clip = record && `play-${record}-${record === "A" ? "portrait" : "landscape"}.webm`;
const captureTitle = `NOWHERE 013-B capture ${record}`;
const mime = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".mjs": "text/javascript",
  ".jpg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml", ".wav": "audio/wav" };
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
await mkdir(output, { recursive: true });

let capturedMedia;
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://127.0.0.1");
    if (capturedMedia && url.pathname === "/__capture.webm") {
      res.writeHead(200, { "Content-Type": "video/webm", "Content-Length": capturedMedia.length });
      return res.end(capturedMedia);
    }
    const file = resolve(root, "." + decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname));
    const path = relative(root, file);
    if (path === ".." || path.startsWith(`..${sep}`) || !mime[extname(file)]) throw new Error("invalid path");
    const size = (await stat(file)).size;
    res.writeHead(200, { "Content-Type": mime[extname(file)], "Content-Length": size });
    createReadStream(file).pipe(res);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const base = `http://127.0.0.1:${server.address().port}/`;
let browser;
try {
  browser = await chromium.launch({
    executablePath: process.env.NOWHERE_EDGE_PATH ?? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    headless: true,
    ...(record ? { args: [`--auto-select-tab-capture-source-by-title=${captureTitle}`, "--enable-usermedia-screen-capturing"],
      ignoreDefaultArgs: ["--mute-audio"] } : {}),
  });
  if (record) await capture();
  else {
    const runs = await Promise.all([play("A", "A"), play("B", "B")]);
    // Same visible script and moments from the very same choices, despite separate viewport/settings.
    assert.deepEqual(runs[0].transcript, runs[1].transcript);
    const stress = await play("B", "A", true);
    const result = { browser: browser.version(), os: process.platform, photoSHA256: sha(await readFile(join(root, "assets/playground.jpg"))),
      sceneTranscriptMatches: true, runs, stress };
    await json("results.json", result);
    console.log("013-B verification passed:", JSON.stringify({
      modes: runs.map(({ mode, metrics, network, checks }) => ({ mode, metrics, network, checks })), stress: stress.checks,
    }, null, 2));
  }
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}

async function json(name, data) {
  await writeFile(join(output, name), JSON.stringify(data, null, 2) + "\n");
}

async function open(device, reduced = false) {
  const context = await browser.newContext({ ...versions[device], reducedMotion: reduced ? "reduce" : "no-preference" });
  const requests = [], outgoing = [], errors = [], failed = [];
  await context.route("**/*", route => {
    const url = route.request().url();
    if (url.startsWith(base)) return route.continue();
    outgoing.push(url);
    return route.abort();
  });
  const page = await context.newPage();
  page.on("pageerror", error => errors.push(error.message));
  page.on("response", response => { if (!response.ok()) failed.push(`${response.status()} ${response.url()}`); });
  page.on("request", r => requests.push(new URL(r.url()).pathname));
  page.setDefaultTimeout(15000);
  if (!record) await page.addInitScript(() => {
    window.audioLog = [];
    for (const key of ["start", "stop"]) {
      const original = AudioBufferSourceNode.prototype[key];
      AudioBufferSourceNode.prototype[key] = function (...args) {
        window.audioLog.push({ key, length: this.buffer.duration, offset: args[1] ?? null, loop: this.loop });
        return original.apply(this, args);
      };
    }
  });
  await page.goto(base);
  return { page, context, net: { requests, outgoing, errors, failed } };
}

function action(page, id) { return page.locator(`button[data-action="${id}"]`); }
function press(page, id) { return action(page, id).click(); }
function stage(page, id) {
  return page.waitForFunction(value => document.querySelector("main").dataset.stage === value, id,
    { timeout: id === "finish" ? 50000 : 15000 });
}
function part(page, id) {
  return page.waitForFunction(value => document.querySelector("main").dataset.ending === value, id);
}
function delay(page, time) { return time && page.waitForTimeout(time); }

async function freeze(page, hidden) {
  // Headless Chromium may keep all foregrounded tabs visible. Exercise the
  // platform event handler with a controlled visibility property in that case.
  await page.evaluate(value => {
    Object.defineProperty(document, "hidden", { configurable: true, value });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);
}

async function play(mode, device, special = false) {
  const { page, context, net } = await open(device, special);
  const checks = [], transcript = [];
  const snap = async name => {
    if (special) return;
    if (!["S3", "S7", "S9-dissolve"].includes(name)) await page.evaluate(async () => {
      await Promise.all(document.getAnimations().map(anim => anim.finished.catch(() => {})));
      await Promise.all([...document.images].map(image => image.decode()));
    });
    await page.screenshot({ path: join(output, `${mode}-${name}.jpg`), type: "jpeg", quality: 87 });
  };
  const now = async id => {
    await stage(page, id);
    transcript.push([id, await page.locator("#content").innerText()]);
  };
  try {
    await page.locator(".title-back").evaluate(image => image.decode());
    const cold = await page.evaluate(() => performance.getEntriesByType("navigation")[0].loadEventEnd);
    await snap("S1");
    if (!special && mode === "B") {
      await press(page, "compare");
      await page.locator(".contact-image img").evaluateAll(images => Promise.all(images.map(src => src.decode())));
      assert.equal(await page.locator(".contact-image img").count(), 3);
      await snap("comparison");
      await press(page, "title");
    }
    if (special) assert.equal(await page.locator("main").getAttribute("data-motion"), "reduced");
    if (mode === "B") await press(page, "mode-B");
    if (special) await action(page, "start-silent").press("Enter");
    else await press(page, "start-sound");
    await now("notice");
    if (special) {
      assert.equal(net.requests.filter(n => n.endsWith(".wav")).length, 0);
      await page.keyboard.press("Escape");
      await page.locator("dialog[open]").waitFor();
      await page.locator("#motion").uncheck();
      assert.equal(await page.locator("main").getAttribute("data-motion"), "full");
      await page.locator("#motion").check();
      await page.keyboard.press("Escape");
      assert.equal(await page.locator("dialog[open]").count(), 0);
      checks.push("muted start loads no WAV; OS/manual reduced motion; keyboard pause/resume");
    } else await page.waitForFunction(() => window.audioLog.some(x => x.key === "start" && x.length === 29));
    await press(page, "drawing");
    await now("drawing");
    await snap("drawing");
    await press(page, "studio");
    await now("studio");
    await press(page, "portrait");
    await now("portrait");
    await press(page, "portraitAfter");
    await now("portraitAfter");
    await press(page, "print");
    await now("print");
    await snap("S2");
    await press(page, "enter");
    await stage(page, "enter");
    await snap("S3");
    await stage(page, "focus");
    const first = await page.locator(".memory-image").getAttribute("src");
    assert.equal(first, `assets/${mode === "A" ? "memory.webp" : "playground.jpg"}`);
    const frames = page.evaluate(() => new Promise(resolve => {
      const values = [];
      const collect = t => { values.push(t); values.length === 90 ? resolve(values) : requestAnimationFrame(collect); };
      requestAnimationFrame(collect);
    }));
    if (special) {
      await action(page, "hold").press("Space");
      checks.push("keyboard focus without timed hold");
    } else if (device === "A") {
      const target = await action(page, "hold").boundingBox();
      const dev = await context.newCDPSession(page);
      await dev.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: target.x + 15, y: target.y + 15 }] });
      await delay(page, 525);
      await dev.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await snap("S4");
      const value = Number(await page.locator(".world").evaluate(e => e.style.getPropertyValue("--focus")));
      assert.ok(value > .25 && value < .89, `partial touch focus: ${value}`);
      await delay(page, 200);
      assert.equal(await page.locator(".world").evaluate(e => Number(e.style.getPropertyValue("--focus"))), value);
      await dev.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: target.x + 15, y: target.y + 15 }] });
      await page.waitForFunction(() => document.querySelector(".world").style.getPropertyValue("--focus") === "1");
      await dev.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      checks.push("touch hold, release retains focus, resume via second hold");
    } else {
      await snap("S4");
      await press(page, "tap-focus");
      checks.push("mouse tap alternative");
    }
    await now("call");
    await snap("S5");
    const branch = special ? "imagined" : "memory";
    await press(page, `call-${branch}`);
    await now("inspect");
    await delay(page, 1250);
    await snap("S6");
    if (special) {
      await page.waitForFunction(() => document.querySelector("main").dataset.stage === "shutter", null, { polling: "raf" });
      assert.equal(await page.locator("#effects").evaluate(e => getComputedStyle(e).animationName), "none");
      checks.push("imagined branch stays labeled; reduced motion omits flash");
    } else {
      await stage(page, "shutter");
      await snap("S7");
    }
    await stage(page, "reverse");
    assert.equal(await page.getByText("바보 같은 얼굴이다.").count(), 0);
    await nowWhenReady(page, "hall");
    transcript.push(["reverse", await page.locator("#content").innerText()]);
    await snap("S8");
    await press(page, "hall");
    await now("hallAfter");
    await snap("hall");
    await press(page, "ending");
    await stage(page, "ending");
    assert.ok(await action(page, "skip").isVisible());
    if (special) {
      await press(page, "skip");
      await stage(page, "finish");
      await press(page, "replay");
      await stage(page, "ending");
      await action(page, "replay").dblclick();
      await stage(page, "ending");
      checks.push("instant skip, replay from finish, rapid replay");
    }
    await page.waitForFunction(() => parseFloat(document.querySelector(".ending-frame").style.getPropertyValue("--reveal")) > .46 ||
      document.querySelector("main").dataset.motion === "reduced" &&
      parseFloat(document.querySelector(".ending-frame").style.getPropertyValue("--fade")) > 0);
    if (!special) await snap("S9-dissolve");
    await part(page, "original");
    const displayed = await page.locator(".ending-real").evaluate(async e => {
      await e.decode();
      const css = getComputedStyle(e);
      return { w: e.naturalWidth, h: e.naturalHeight, fit: css.objectFit, filter: css.filter, opacity: css.opacity, src: e.src };
    });
    assert.equal(displayed.fit, "contain");
    assert.equal(displayed.filter, "none");
    assert.equal(displayed.opacity, "1");
    assert.equal(sha(Buffer.from(await (await page.request.get(displayed.src)).body())), sha(await readFile(join(root, "assets/playground.jpg"))));
    await part(page, "photographer");
    await snap("S9-original");
    if (!special) {
      const endLength = 36;
      await page.waitForFunction(length => window.audioLog.some(x => x.key === "start" && x.length === length), endLength);
      await page.locator("#pause").click();
      await page.locator("dialog[open]").waitFor();
      assert.ok(await page.evaluate(length => window.audioLog.some(x => x.key === "stop" && x.length === length), endLength));
      const marker = () => page.locator(".content").evaluate(el => el.style.getPropertyValue("--ending-progress"));
      const held = await marker();
      await delay(page, 210);
      assert.equal(await marker(), held);
      await page.locator("#volume").fill("38");
      await page.locator("#resume").click();
      const getStarts = () => page.evaluate(length => window.audioLog.filter(x => x.key === "start" && x.length === length), endLength);
      const starts = await getStarts();
      assert.equal(starts.length, 2);
      assert.ok(starts.at(-1).offset >= 9);
      await freeze(page, true);
      const frozen = await marker();
      await delay(page, 260);
      assert.equal(await marker(), frozen);
      assert.equal((await getStarts()).length, 2);
      await freeze(page, false);
      assert.equal((await getStarts()).length, 3);
      await page.locator("#sound").click();
      assert.equal(await page.locator("#sound").getAttribute("aria-pressed"), "false");
      await page.locator("#sound").click();
      await page.waitForFunction(length => window.audioLog.filter(x => x.key === "start" && x.length === length).length === 4, endLength);
      checks.push("tab visibility handler (injected), volume, mute, pause stop and resume from offset");
    }
    await part(page, "credits");
    assert.equal(await page.getByText("TylerMascola", { exact: true }).count(), 1);
    assert.ok(await page.locator(".credits-sheet").getByText(
      special ? "이야기 속에서 상상해 본 부름" : "이야기 속 기억 · 이름을 부름", { exact: true }).isVisible());
    await snap("S10");
    if (special) {
      await press(page, "skip");
      await stage(page, "finish");
      await press(page, "title");
      await action(page, "start-silent").press("Enter");
      await now("notice");
      checks.push("restart clears narrative state");
    } else {
      await stage(page, "finish");
      await snap("finish");
    }
    const intervals = (await frames).slice(1).map((v, i, a) => i ? v-a[i-1] : null).slice(1).sort((a,b) => a-b);
    const metrics = { loadEventMs: Math.round(cold), p95FrameMs: intervals[Math.floor(intervals.length*.95)],
      jsHeapBytes: await page.evaluate(() => performance.memory?.usedJSHeapSize ?? null),
      photoPixels: [displayed.w, displayed.h] };
    assert.deepEqual(net.outgoing, []);
    assert.deepEqual(net.failed, []);
    assert.deepEqual(net.errors, []);
    assert.equal(await page.evaluate(() => localStorage.length + sessionStorage.length), 0);
    return { mode, device: versions[device].viewport, transcript, checks, metrics,
      network: { external: net.outgoing.length, errors: net.errors.length, failed: net.failed.length, paths: [...new Set(net.requests)].sort() } };
  } finally { await context.close(); }
}

async function nowWhenReady(page, next) {
  await action(page, next).waitFor();
}

async function capture() {
  const { page, context, net } = await open(record);
  try {
    await page.evaluate(title => {
      document.title = title;
      const trigger = document.createElement("button");
      trigger.textContent = "Capture test tab";
      trigger.id = "capture";
      trigger.style.cssText = "position:fixed; z-index:999;top:3px;left:3px";
      trigger.onclick = () => {
        trigger.remove();
        window.capture = navigator.mediaDevices.getDisplayMedia({
          video: { frameRate: { ideal: 25, max: 25 } }, audio: true, preferCurrentTab: true,
        }).then(async stream => {
          const v = stream.getVideoTracks()[0]?.getSettings();
          if (v?.displaySurface !== "browser" || stream.getAudioTracks().length !== 1)
            throw new Error("Expected one browser-tab audio track");
          const audio = new AudioContext();
          await audio.resume();
          const analyser = audio.createAnalyser();
          audio.createMediaStreamSource(stream).connect(analyser);
          const rms = [], bins = new Float32Array(analyser.fftSize);
          const meter = setInterval(() => {
            analyser.getFloatTimeDomainData(bins);
            rms.push(Math.sqrt(bins.reduce((sum, value) => sum + value*value, 0) / bins.length));
          }, 85);
          const mimeType = ["video/webm;codecs=vp9,opus", "video/webm"].find(t => MediaRecorder.isTypeSupported(t));
          const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 470000, audioBitsPerSecond: 80000 });
          const chunks = [];
          recorder.ondataavailable = ({ data }) => chunks.push(data);
          const from = performance.now();
          recorder.start(500);
          return () => new Promise(resolve => {
            recorder.onstop = () => {
              const duration = performance.now() - from;
              clearInterval(meter);
              stream.getTracks().forEach(t => t.stop());
              void audio.close();
              const data = new FileReader();
              const source = new Blob(chunks, { type: "video/webm" });
              data.onload = () => resolve({ data: data.result, duration, display: v, mimeType,
                audioTracks: stream.getAudioTracks().length, rmsMax: Math.max(...rms),
                nonSilent: rms.filter(n => n > .002).length, silent: rms.filter(n => n < .0005).length });
              data.readAsDataURL(source);
            };
            recorder.stop();
          });
        });
      };
      document.body.append(trigger);
    }, captureTitle);
    await page.locator("#capture").click();
    await page.evaluate(() => window.capture.then(() => true));
    await delay(page, 5100);
    if (record === "B") await press(page, "mode-B");
    await press(page, "start-sound");
    for (const [next, ms] of [["drawing",7500], ["studio",8700], ["portrait",9000], ["portraitAfter",6600],
      ["print",8700], ["enter",7600]]) {
      await delay(page, ms);
      await press(page, next);
    }
    await stage(page, "focus");
    await delay(page, 2450);
    const target = await action(page, "hold").boundingBox();
    await page.mouse.move(target.x + 32, target.y + 22);
    await page.mouse.down();
    await page.waitForFunction(() => document.querySelector(".world").style.getPropertyValue("--focus") === "1");
    await page.mouse.up();
    await stage(page, "call");
    await delay(page, 6000);
    await press(page, "call-memory");
    await nowWhenReady(page, "hall");
    await delay(page, 7900);
    await press(page, "hall");
    await stage(page, "hallAfter");
    await delay(page, 7500);
    await press(page, "ending");
    await stage(page, "finish");
    await delay(page, 2500);
    const { data, ...metadata } = await page.evaluate(async () => (await window.capture)());
    assert.match(data, /^data:video\/webm;base64,/);
    const bytes = Buffer.from(data.slice(data.indexOf(",") + 1), "base64");
    assert.equal(bytes.subarray(0, 4).toString("hex"), "1a45dfa3");
    capturedMedia = bytes;
    assert.equal(metadata.audioTracks, 1);
    assert.ok(metadata.rmsMax > .008 && metadata.nonSilent > 100 && metadata.silent > 30, JSON.stringify(metadata));
    assert.deepEqual(net.errors, []);
    assert.deepEqual(net.outgoing, []);
    await writeFile(join(output, clip), bytes);
    const decode = await page.evaluate(async () => {
      const video = document.createElement("video");
      const done = new Promise((resolve, reject) => {
        video.onloadeddata = () => {
          const stream = video.captureStream();
          resolve({ width: video.videoWidth, height: video.videoHeight, audioTracks: stream.getAudioTracks().length });
        };
        video.onerror = () => reject(new Error(`Recorded WebM decode failed: ${video.error?.message}`));
      });
      video.src = "/__capture.webm";
      return done;
    });
    assert.deepEqual(decode, { width: versions[record].viewport.width, height: versions[record].viewport.height, audioTracks: 1 });
    await json(`record-${record}.json`, { ...metadata, decode, bytes: bytes.length, sha256: sha(bytes) });
    console.log(`${clip}: ${metadata.duration.toFixed(0)}ms, ${bytes.length} bytes`, metadata);
  } finally { await context.close(); }
}
