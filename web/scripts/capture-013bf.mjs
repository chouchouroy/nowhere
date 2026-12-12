import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const rootUrl = "http://127.0.0.1:4174/poc/phase1b/013bf/";
const base = `${rootUrl}?capture=2`;
const endpoint = "http://127.0.0.1:9223";
const out = fileURLToPath(new URL("../../poc/phase1b/013bf/evidence/", import.meta.url));
mkdirSync(out, { recursive: true });

const target = await fetch(`${endpoint}/json/new?${encodeURIComponent(base)}`, { method: "PUT" }).then(response => response.json());
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { socket.addEventListener("open", resolve, { once: true }); socket.addEventListener("error", reject, { once: true }); });
let serial = 0;
const pending = new Map();
const errors = [];
const external = new Set();
socket.addEventListener("message", event => {
  const message = JSON.parse(event.data);
  if (message.id && pending.has(message.id)) {
    const { resolve, reject } = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) reject(new Error(message.error.message)); else resolve(message.result);
  }
  if (message.method === "Runtime.exceptionThrown") errors.push(message.params.exceptionDetails.text);
  if (message.method === "Log.entryAdded" && ["error", "warning"].includes(message.params.entry.level)) errors.push(message.params.entry.text);
  if (message.method === "Network.requestWillBeSent") {
    const url = message.params.request.url;
    if (!url.startsWith(rootUrl) && !url.startsWith("data:")) external.add(url);
  }
});

function send(method, params = {}) {
  const id = ++serial;
  socket.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
}

await send("Page.enable");
await send("Runtime.enable");
await send("Network.enable");
await send("Network.setCacheDisabled", { cacheDisabled: true });
await send("Log.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true, screenWidth: 390, screenHeight: 844 });
await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
await send("Page.navigate", { url: base });
await new Promise(resolve => setTimeout(resolve, 900));

async function evaluate(expression) {
  const result = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
  return result.result.value;
}

async function click(label) {
  const found = await evaluate(`(async()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()===${JSON.stringify(label)});if(!b)return false;b.click();await new Promise(r=>setTimeout(r,190));return true})()`);
  if (!found) throw new Error(`button not found: ${label}`);
}

async function shot(name) {
  await new Promise(resolve => setTimeout(resolve, 600));
  const { data } = await send("Page.captureScreenshot", { format: "jpeg", quality: 86, fromSurface: true });
  writeFileSync(join(out, name), Buffer.from(data, "base64"));
}

await shot("01-title-390.jpg");
await click("처음부터");
await click("소리 없이 시작하기");
await click("접힌 종이부터");
await click("계속");
await click("웃음이 터진다");
await shot("02-drawing-390.jpg");
await click("함께 나온 사진은 거의 없다");
await shot("03-album-390.jpg");
await click("이 사진을 핵심 사진으로 고른다");
await click("자는 아이를 깨우지 않는다");
await click("계속");
await click("계속");
await shot("04-self-timer-390.jpg");
await click("계속");
await click("계속");
await click("계속");
await click("결혼사진 — 유리창 속 남자");
await click("바닥에 내 그림자가 있다");
await shot("05-message-390.jpg");
await click("계속");
await click("탭으로 초점 맞추기");
await click("초점이 맞았다");
await click("하나 둘 셋 하면 ‘고등어’");
await shot("06-moon-result-390.jpg");
await click("계속");
await click("갈게요");
await click("계속");
await click("탭으로 초점 맞추기");
await click("초점이 맞았다");
await click("기억난다 — 이름을 불렀다");
await shot("07-reverse-390.jpg");
await click("계속");
await click("색종이를 그대로 둔다");
await click("아빠 — 확실하다");
await click("렌즈를 본다");
await shot("08-morning-studio-390.jpg");
await click("계속");
await click("‘서우 아빠’라고 적어 주세요");
await shot("09-family-photo-390.jpg");
await click("계속");
await shot("10-kindergarten-submit-390.jpg");
await click("오늘 아침 흔들린 사진을 건다");
await click("옆의 지호 그림을 본다");
await click("저는 오늘 아침에 찍혔어요");
await click("계속");
await shot("11-paper-flap-390.jpg");
await click("휴대전화를 서우에게 건넨다");
await shot("12-ending-paint-390.jpg");
await click("다음");
await shot("13-ending-photo-390.jpg");
await click("다음");
await click("다음");
await click("다음");
await shot("14-post-credit-390.jpg");

const save = await evaluate(`JSON.parse(localStorage.getItem('nowhere.013bf.save.v1'))`);
writeFileSync(join(out, "browser-results.json"), JSON.stringify({
  ok: errors.length === 0 && external.size === 0 && save?.node === "ending",
  viewport: { width: 390, height: 844 },
  screenshots: 14,
  saveNode: save?.node,
  flags: save?.flags,
  consoleErrors: errors,
  externalRequests: [...external],
  capturedAt: new Date().toISOString(),
}, null, 2));

console.log(JSON.stringify({ ok: errors.length === 0 && external.size === 0, screenshots: 14, errors, external: [...external] }, null, 2));
socket.close();
