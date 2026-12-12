import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const out = fileURLToPath(new URL("../../poc/phase1b/013bf/evidence/qa/", import.meta.url));
const endpoint = process.env.NOWHERE_CDP || "http://127.0.0.1:9223";
const url = process.env.NOWHERE_QA_URL || "http://127.0.0.1:4174/poc/phase1b/013bf/";
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
mkdirSync(out, { recursive: true });
const target = await fetch(`${endpoint}/json/new?about:blank`, { method: "PUT" }).then(response => response.json());
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
let serial = 0;
const pending = new Map();
const errors = [];
const external = new Set();
const requests = new Set();
ws.onmessage = event => {
  const packet = JSON.parse(event.data);
  if (packet.id) {
    const done = pending.get(packet.id);
    pending.delete(packet.id);
    packet.error ? done.reject(Error(packet.error.message)) : done.resolve(packet.result);
  }
  if (packet.method === "Runtime.exceptionThrown") errors.push(packet.params.exceptionDetails.exception?.description ?? packet.params.exceptionDetails.text);
  if (packet.method === "Log.entryAdded" && packet.params.entry.level === "error") errors.push(packet.params.entry.text);
  if (packet.method === "Network.responseReceived" && packet.params.response.status >= 400) errors.push(packet.params.response.url);
  if (packet.method === "Network.requestWillBeSent") {
    const address = packet.params.request.url;
    requests.add(address);
    if (address.startsWith("http") && new URL(address).origin !== new URL(url).origin) external.add(address);
  }
};
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const id = ++serial;
  pending.set(id, { resolve, reject });
  ws.send(JSON.stringify({ id, method, params }));
});
async function evaluate(expression) {
  const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
  return result.result.value;
}
const dom = async (selector, expr = "e.textContent") => evaluate(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); return e ? ${expr} : null; })()`);
async function point(selector) {
  const coords = await dom(selector, `(() => { e.scrollIntoView({block:'nearest'}); const r=e.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2}; })()`);
  assert.ok(coords, `missing ${selector}`);
  return coords;
}
async function touch(type, coords) { await send("Input.dispatchTouchEvent", { type, touchPoints: coords ? [coords] : [] }); }
async function click(selector, pause = 226) {
  const coords = await point(selector);
  await touch("touchStart", coords);
  await touch("touchEnd");
  await delay(pause);
}
async function shot(label) {
  await delay(120);
  const { data } = await send("Page.captureScreenshot", { format: "jpeg", quality: 80 });
  writeFileSync(join(out, `${label}.jpg`), Buffer.from(data, "base64"));
}
async function drag(selector, dx, dy = 0, { cancel = false, capture } = {}) {
  const start = await point(selector);
  await touch("touchStart", start);
  for (let i = 1; i <= 4; i += 1) {
    await touch("touchMove", { x: start.x + dx * i / 4, y: start.y + dy * i / 4 });
    if (i === 3 && capture) await shot(capture);
  }
  await touch(cancel ? "touchCancel" : "touchEnd");
  await delay(500);
}
async function state() { return evaluate('JSON.parse(localStorage.getItem("nowhere.013bf.save.v1"))'); }
const choice = index => `[data-choice="${index}"]`;
const act = name => `[data-act="${name}"]`;
const selected = async text => {
  const selector = await evaluate(`Array.from(document.querySelectorAll('[data-choice]')).find(e=>e.textContent.includes(${JSON.stringify(text)}))?.getAttribute('data-choice')`);
  assert.ok(selector !== undefined, text);
  await click(choice(selector));
};
const paths = [
  { id: "morning", look: "f", age: 40, trick: 0, action: "hand", photo: "slide", hang: "morning", record: true },
  { id: "late", look: "m", age: 50, trick: 1, action: "hug", photo: "playground", hang: "selfie" },
  { id: "back", look: "", age: 30, trick: 2, action: "shoot", photo: "playground", hang: "back" },
  { id: "name", look: "m", age: 30, trick: 3, action: "shoot", photo: "slide", hang: "back" },
];
const results = [];
const saveName = "nowhere.013bf.save.v1";
try {
  for (const method of ["Page.enable", "Runtime.enable", "Network.enable", "Log.enable"]) await send(method);
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true, screenWidth: 390, screenHeight: 844 });
  await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
  await send("Page.navigate", { url });
  await delay(900);
  assert.equal([...requests].filter(item => item.endsWith(".wav")).length, 0, "initial audio must stay unloaded");
  if (process.argv[2] === "smoke") {
    const root = new URL("../", url);
    const result = {};
    for (const [version, label] of [["A", "a"], ["B", "b"]]) {
      const ab = new URL(`013b/slice/?version=${version}`, root).href;
      await send("Page.navigate", { url: ab });
      await delay(450);
      assert.match(await dom("h1"), /사진의\s*반대편/);
      result[label] = await dom("title");
    }
    await send("Page.navigate", { url });
    await delay(450);
    await evaluate(`localStorage.setItem("${saveName}", "{broken"); location.reload(); true`);
    await delay(450);
    assert.equal(await dom('[data-title="resume"]'), null);
    await evaluate(`localStorage.setItem("${saveName}", JSON.stringify({version:99})); location.reload(); true`);
    await delay(450);
    assert.equal(await dom('[data-title="resume"]'), null);
    assert.match(await dom(".synthetic"), /이전 기록을 읽을 수 없습니다/);
    for (const [width, height, label] of [[360, 780, "small"], [844, 390, "landscape"], [1280, 800, "desktop"]]) {
      await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 1000, screenWidth: width, screenHeight: height });
      await delay(220);
      const playable = await dom('[data-title="new"]', "e.getBoundingClientRect().bottom <= window.innerHeight");
      assert.equal(playable, true, `start button fits ${label}`);
      await shot(`viewport-${label}`);
      result[label] = [width, height];
    }
    for (const [trick, line] of [["kimchi", "김치."], ["sound", "뽀오옹."]]) {
      const st = { version: 2, node: "ch5a_camera", frame: 0, flags: { book: "go", trick, look: "f", age: 20 }, visited: [], history: [] };
      await evaluate(`localStorage.setItem("${saveName}", ${JSON.stringify(JSON.stringify(st))}); location.reload(); true`);
      await delay(420);
      await click('[data-title="resume"]');
      for (let i = 0; i < 14 && (await dom(".lines p")) !== line; i += 1) await click("[data-line]");
      assert.equal(await dom(".lines p"), line);
      assert.equal(await dom(".speaker"), "문 사장");
      result[`return-${trick}`] = line;
    }
    assert.deepEqual(errors, []);
    assert.deepEqual([...external], []);
    writeFileSync(join(out, "browser-smoke.json"), JSON.stringify(result, null, 2));
    console.log(JSON.stringify(result));
  }
  for (const config of paths) {
    if (process.argv[2] && config.id !== process.argv[2]) continue;
    await evaluate(`localStorage.removeItem("${saveName}"); localStorage.setItem("nowhere.013bf.settings.v1", JSON.stringify({ reduced: false })); location.reload(); true`);
    await delay(440);
    await evaluate(`document.querySelector('#look').value=${JSON.stringify(config.look)}; document.querySelector('#age').value=${JSON.stringify(String(config.age))}; true`);
    if (config.record) await shot("01-title");
    const began = Date.now();
    await click('[data-title="new"]');
    const shown = [];
    const handled = new Set();
    let previous;
    let saved;
    let repeated = 0;
    for (let step = 0; step < 240; step += 1) {
      saved = await state();
      const { node, frame } = saved;
      const stamp = `${node}:${frame}`;
      if (stamp !== previous) {
        shown.push({ node, frame, speaker: await dom(".speaker"), text: await dom(".lines") });
        previous = stamp;
        repeated = 0;
      } else if (++repeated > 3) assert.fail(`stalled at ${node} frame ${frame}: ${errors.join("; ")}`);
      if (node === "ending") break;
      if (node === "ch2_chat" && config.record && [4, 6, 8].includes(frame)) await shot(`05-dialogue-${frame}`);
      if (node === "ch5a_camera" && config.record && (await dom(".lines"))?.includes("고등어!")) await shot("10-callback");
      if (node === "ch2_shutter" && config.trick === 1 && frame === 1 && !saved.flags.firstExposure) { await click(act("shutter")); continue; }
      if (await dom("[data-line]")) { await click("[data-line]"); continue; }
      if (node === "start") { await click(choice(config.record ? 0 : 1)); continue; }
      if (node === "ch1_home") { await click(act("bag")); await click(choice(0)); continue; }
      if (node === "ch1_drawing" && config.record) {
        for (const name of ["sun", "child", "family", "camera"]) { await click(act(name)); assert.ok(await dom(".art-response")); }
        await drag(act("flap"), 0, -30);
        assert.equal((await state()).flags.earlyPeek, true);
        await shot("02-drawing");
      }
      if (node === "ch1_key") {
        if (config.photo === "slide") {
          await drag(".photo-swipe", -93);
          assert.match(await dom(".album-caption"), /미끄럼틀 끝/);
          await click(act("photo-0"));
          await click(act("photo-1"));
          await click(act("zoom"));
          assert.equal(await dom(".photo-swipe", "e.classList.contains('zoomed')"), true);
          await click(act("zoom"));
          if (config.record) await shot("03-photo");
        }
        await click(act("pick")); continue;
      }
      if (node === "ch2_wall") {
        await click(act("wedding")); await click(act("reflection"));
        assert.match(await dom(".art-response"), /젊은 사람/);
        if (config.record) await shot("06-reflection");
        await click(choice(0)); continue;
      }
      if (node === "ch2_message" || node === "ch5_reply") {
        await click(act("message"));
        assert.equal(await dom(".phone ol", "e.querySelectorAll('li:not(.outbound)').length"), node === "ch5_reply" ? 5 : 3);
        if (config.record && node === "ch5_reply") await shot("09-reply");
        await click("[data-next]"); continue;
      }
      if (node === "ch2_focus" || node === "ch3_focus") {
        if (node === "ch2_focus") {
          const p = await point(".viewfinder"); await touch("touchStart", p); await delay(680); await touch("touchEnd");
        } else await click("[data-focus-tap]");
        assert.equal(await dom("[data-focus-next]", "e.disabled"), false);
        await click("[data-focus-next]"); continue;
      }
      if (node === "ch2_trick") { await click(choice(config.trick)); continue; }
      if (node === "ch2_shutter") { if (config.record) await shot("07-shutter"); await click(act("shutter")); continue; }
      if (node === "ch2_book") { await click(choice(["late","back"].includes(config.id) ? 1 : 0)); continue; }
      if (node === "ch3_table") { await click(act("envelope")); await click("[data-next]"); continue; }
      if (node === "ch3_source") { await click(choice(config.id === "late" ? 4 : 0)); continue; }
      if (node === "ch3_reverse") {
        if (config.record) {
          await shot("08a-front");
          await drag(".turntable", -45, 0, { cancel: true });
          assert.equal(await dom(".turntable", "e.dataset.side"), "front");
          assert.equal(await dom("[data-next]", "e.disabled"), true);
          await drag(".turntable", -129, 0, { capture: "08b-pan" });
          assert.equal(await dom(".turntable", "e.dataset.side"), "back");
          await shot("08c-reverse");
          await drag(".turntable", 132);
          assert.equal(await dom(".turntable", "e.dataset.side"), "front");
        }
        await click(act("turn"), 510);
        assert.match(await dom(".turn-back .parent-avatar", "e.getAttribute('aria-label')"), config.look === "f" ? /여성형 30대/ : config.age === 50 ? /남성형 40대/ : /남성형/);
        if (config.id === "late") await shot("08d-reverse-male");
        if (config.record) {
          await send("Page.reload"); await delay(540);
          await click('[data-title="resume"]');
          assert.equal((await state()).flags.age, 40);
          assert.equal(await dom(".turntable", "e.dataset.side"), "back");
        }
        await click("[data-next]"); continue;
      }
      if (node === "ch3_phone") {
        await click(act(config.record ? "flap" : "leave-flap"));
        if (config.record) await click("[data-next]");
        continue;
      }
      if (node === "ch5b_late") { await click(choice(config.hang === "selfie" ? 1 : 0)); continue; }
      if (node === "ch5b_prepare") { await click(act(config.hang === "selfie" ? "late-shutter" : "flip")); await click("[data-next]"); continue; }
      if (node === "ch5_credit") { await click(choice(config.record ? 0 : 1)); continue; }
      if (node === "ch6_school") { await click(act(`submit-${config.hang}`)); continue; }
      if (node === "ch7_flap") {
        await click(act("exhibit-photo"));
        await click(act("flap"));
        assert.match(await dom(".art-response"), /웃는 얼굴/);
        if (config.record) await shot("11-exhibit");
        await click("[data-next]"); continue;
      }
      if (node === "ch7_final") { await click(act(`final-${config.action}`)); continue; }
      if (node === "ch2_trace" && config.photo === "slide") { await selected("뚜렷한"); continue; }
      if (await dom("[data-choice]")) { await click("[data-choice]"); continue; }
      if (await dom("[data-next]")) { await click("[data-next]"); continue; }
      assert.fail(`stalled at ${node} frame ${frame}`);
    }
    assert.equal(saved.node, "ending");
    assert.equal(saved.flags.keyPhoto, config.photo);
    assert.equal(saved.flags.hang, config.hang);
    assert.equal(saved.flags.final, config.action);
    assert.equal(saved.flags.trace, config.photo === "slide" ? "none" : "shadow");
    assert.ok(saved.history.some(item => item.speaker === "나" && item.text.includes("사장님 사진 찍으시던")));
    assert.ok(saved.history.some(item => item.speaker === "문 사장" && item.text === "…봤어요?"));
    assert.ok(saved.history.some(item => item.speaker === "지은" && item.text.includes("차렷 금지")));
    assert.ok(shown.every(item => !/플레이어가|\{\{/.test(item.text || "")));
    if (config.record) {
      await click("#pause");
      const before = await dom("#player", "e.dataset.ending");
      await delay(4400);
      assert.equal(await dom("#player", "e.dataset.ending"), before);
      await click("#history-open");
      assert.equal(await dom("#history", "e.open"), true);
      assert.match(await dom("#history-list"), /문 사장.*봤어요/s);
      await click("#history-close");
    }
    await click("[data-end-replay]");
    await click("[data-end-next]");
    assert.match(await dom(".end-page img", "e.getAttribute('src')"), config.photo === "slide" ? /photo-slide/ : /core-photo/);
    if (config.record) await shot("12-original");
    for (let page = 2; page <= 7; page += 1) {
      await click("[data-end-next]");
      if (config.record && page === 5) await shot("13-closure");
    }
    assert.ok(await dom(`.last-image .${config.action === "hug" ? "blank-print" : config.action === "hand" ? "hand-print" : "running-print"}`, "e.className"));
    if (config.record) await shot("14-post-credit");
    results.push({ id: config.id, flags: saved.flags, elapsedWithAutomationMs: Date.now() - began, shown, tray: [...new Set(requests)] });
    writeFileSync(join(out, `browser-${config.id}.json`), JSON.stringify({ viewport: [390, 844], errors, external: [...external], result: results.at(-1) }, null, 2));
    console.log(config.id, "complete", shown.length);
  }
  assert.deepEqual(errors, []);
  assert.deepEqual([...external], []);
  console.log(JSON.stringify(results.map(({ id, elapsedWithAutomationMs, shown }) => ({ id, elapsedWithAutomationMs, displayedSteps: shown.length })), null, 2));
  if (process.argv[2] !== "smoke") writeFileSync(join(out, process.argv[2] ? `browser-${process.argv[2]}.json` : "browser-results.json"), JSON.stringify({ viewport: [390, 844], errors, external: [...external], results }, null, 2));
} finally {
  ws.close();
}
