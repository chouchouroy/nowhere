import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { chromium } from "playwright-core";

const out = fileURLToPath(new URL("../evidence/", import.meta.url));
mkdirSync(out, { recursive: true });
const edge = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const browser = await chromium.launch({ executablePath: edge, headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const shots = [];

async function shot(name) {
  const file = join(out, name + ".png");
  await page.screenshot({ path: file, fullPage: false });
  shots.push(name);
  const early = await page.locator("body").innerText();
  if (!name.endsWith("-ending") && early.includes("NOW HERE")) throw new Error("title revealed early at " + name);
}

async function click(name) {
  await page.getByRole("button", { name, exact: true }).click();
}

async function step() {
  const choice = page.locator(".choices button");
  if (await choice.count()) {
    await choice.first().click();
    return "choice";
  }
  const chapter = page.getByRole("button", { name: "플레이 가능" });
  if (await chapter.count()) {
    await chapter.first().click();
    return "chapter";
  }
  const hidden = page.getByRole("button", { name: "이어지는 장면" });
  if (await hidden.count()) {
    await hidden.click();
    return "hidden";
  }
  const finale = page.getByRole("button", { name: "기록을 닫는다" });
  if (await finale.count()) {
    await finale.click();
    return "finale";
  }
  await page.locator(".continue").click();
  return "line";
}

await page.goto("http://localhost:5173/");
await shot("01-title-desktop");
await page.setViewportSize({ width: 390, height: 844 });
await shot("02-title-mobile");
await page.setViewportSize({ width: 1280, height: 800 });
await page.goto("http://localhost:5173/?dev");
await click("개발용 샘플");
await shot("03-dev-users");
await page.getByRole("button", { name: /^B/ }).click();
await shot("04-map-b");
await page.setViewportSize({ width: 390, height: 844 });
await shot("05-map-mobile");
await page.setViewportSize({ width: 1280, height: 800 });
await step();
await shot("06-play-b");
await page.setViewportSize({ width: 390, height: 844 });
await shot("06-play-b-mobile");
await page.setViewportSize({ width: 1280, height: 800 });
let choiceShot = false;
let dialogueShot = false;
let recordShot = false;
for (let i = 0; i < 50 && (!choiceShot || !dialogueShot); i++) {
  if (!dialogueShot && await page.locator(".speaker").count()) {
    await shot("06b-dialogue-b");
    dialogueShot = true;
  }
  if (!choiceShot && await page.locator(".choices button").count()) {
    await shot("07-choice-b");
    choiceShot = true;
  }
  await step();
}
if (!choiceShot) throw new Error("no choice");
await page.getByRole("button", { name: "멈춤" }).click();
await shot("08-pause");
await click("설정");
await shot("09-settings");
const mute = page.locator("label", { hasText: "음소거" }).locator("input");
await mute.uncheck();
await mute.check();
await click("돌아간다");
for (let i = 0; i < 80 && !recordShot; i++) {
  if ((await page.locator(".frame").count()) > 0) { await shot("10-record-b"); recordShot = true; break; }
  await step();
}
if (!recordShot) throw new Error("no record card");
const mid = await page.locator(".line").first().innerText();
await page.reload();
await click("이어하기");
const resumed = await page.locator(".line, .speaker").first().innerText();
if (!resumed.includes(mid.slice(0, 12)) && resumed !== mid) {
  const body = await page.locator("body").innerText();
  if (!body.includes(mid.slice(0, 12))) throw new Error("resume missed line: " + mid + " / " + body.slice(0, 200));
}
await shot("11-resume-b");

async function finish(file, button) {
  await page.goto("http://localhost:5173/?dev");
  await click("개발용 샘플");
  await page.getByRole("button", { name: button }).click();
  await shot(file + "-start");
  let hiddenShot = false;
  for (let i = 0; i < 400; i++) {
    if ((await page.locator(".split").count()) > 0) {
      await shot(file + "-ending");
      return;
    }
    const kind = await step();
    if (kind === "hidden" && !hiddenShot) {
      await shot(file + "-hidden");
      hiddenShot = true;
    }
  }
  throw new Error("no ending for " + file);
}
await finish("12-b", /^B/);
await finish("13-a", /비가 온 쪽/);
await finish("14-c", /^C/);
await finish("15-a-compare", /비교/);

await browser.close();
console.log(shots.join("\n"));
