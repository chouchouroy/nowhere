import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { chromium } from "playwright-core";

const out = fileURLToPath(new URL("../evidence/008a/", import.meta.url));
const photos = fileURLToPath(new URL("../.cache/e2e/", import.meta.url));
mkdirSync(out, { recursive: true });
const edge = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const browser = await chromium.launch({ executablePath: edge, headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const requests = [];
page.on("request", request => requests.push({ method: request.method(), url: request.url(), body: request.postData() ?? "" }));
await page.goto("http://127.0.0.1:5173/");
await page.getByRole("button", { name: "새 게임", exact: true }).click();
await page.locator("input[type=date]").fill("1990-05-02");
await page.getByLabel("이름 또는 별명").fill("별명확인");
await page.getByRole("button", { name: "다음", exact: true }).click();
await page.getByLabel("선호 호칭").fill("너");
for (const [section, value] of [["살아온 곳", "부산"], ["직업과 일상", "편집"], ["좋아하는 것", "산책"]]) {
  const fold = page.locator("details", { has: page.locator("summary", { hasText: new RegExp("^" + section + "$") }) });
  await fold.locator("summary").click();
  await fold.locator("input").fill(value);
  await fold.getByRole("button", { name: "등록", exact: true }).click();
  await fold.getByText(value, { exact: true }).waitFor();
}
const children = page.locator("details", { has: page.locator("summary", { hasText: /^자녀$/ }) });
await children.locator("summary").click();
await children.getByRole("button", { name: "한 명 더", exact: true }).click();
await children.getByLabel("이름 또는 별명").fill("하나");
await children.getByLabel("태어난 해").fill("2016");
await page.getByText("산책", { exact: true }).scrollIntoViewIfNeeded();
await page.screenshot({ path: join(out, "01-profile.jpg"), type: "jpeg", quality: 80 });
await page.getByRole("button", { name: "사진으로", exact: true }).click();
await page.locator("input[type=file]").first().setInputFiles([join(photos, "snow-street.jpg"), join(photos, "snow-rue.jpg")]);
await page.getByText("2장").waitFor();
const dates = page.getByLabel("촬영 날짜");
await dates.nth(0).fill("2005-01-15");
await dates.nth(1).fill("2015-01-15");
await page.getByRole("button", { name: "이야기를 찾는다", exact: true }).click();
await page.getByRole("heading", { name: "확인할 장면" }).waitFor({ timeout: 180000 });
const rows = page.locator("[data-review]");
const modelPlaces = [await rows.nth(0).getByLabel("장소").inputValue(), await rows.nth(1).getByLabel("장소").inputValue()];
await page.screenshot({ path: join(out, "02-review-model.jpg"), type: "jpeg", quality: 80 });
for (const row of [rows.nth(0), rows.nth(1)]) {
  await row.getByLabel("장소").selectOption("street");
  const snow = row.getByRole("button", { name: "눈", exact: true });
  if (await snow.getAttribute("aria-pressed") !== "true") await snow.click();
}
writeFileSync(join(out, "confirmation.json"), JSON.stringify({
  files: ["File:Bike on a snowy street in Quebec City at night.jpg", "File:Snow-covered 25e Rue in winter, Quebec City.jpg"],
  visible: "street and snow", modelPlacesBeforeConfirm: modelPlaces, confirmedByUser: { place: "street", tag: "snow" },
  dates: "test dates 2005-01-15 and 2015-01-15 because the thumbnails carry no life EXIF",
}, null, 2));
await page.getByRole("button", { name: "이 확인으로 이야기를 고른다", exact: true }).click();
await page.getByRole("heading", { name: "비가 온 쪽" }).waitFor({ timeout: 30000 });
await page.getByRole("button", { name: "이야기를 시작한다", exact: true }).click();
const shell = page.locator(".play-shell");
await shell.waitFor();
let sawRecord = false;
let sawCredits = false;
for (let index = 0; index < 360 && (await shell.getAttribute("data-phase")) !== "ended"; index++) {
  const phase = await shell.getAttribute("data-phase");
  const beat = await shell.getAttribute("data-beat");
  if (beat === "record" && !sawRecord && await page.locator(".memory-image img").count()) {
    sawRecord = true;
    await page.screenshot({ path: join(out, "03-record.jpg"), type: "jpeg", quality: 80 });
    await page.evaluate(() => {
      const raw = localStorage.getItem("nowhere.play.v1");
      const file = JSON.parse(raw);
      file.libraryHash = "library-with-a-new-story";
      localStorage.setItem("nowhere.play.v1", JSON.stringify(file));
    });
    await page.reload();
    await page.getByRole("button", { name: "이어하기", exact: true }).click();
    await page.locator(".play-shell").waitFor();
    assert.equal(await page.locator(".play-shell").getAttribute("data-phase") === "title" ? false : true, true);
    continue;
  }
  if (beat === "credits" && !sawCredits && await page.locator(".memory-image img").count()) {
    sawCredits = true;
    await page.screenshot({ path: join(out, "04-credits.jpg"), type: "jpeg", quality: 80 });
  }
  if (phase === "map") {
    const hidden = page.getByRole("button", { name: "새롭게 발견한 장면", exact: true });
    if (await hidden.isVisible()) { await hidden.click(); continue; }
    const chapter = page.locator(".chapter-node:enabled").first();
    if (await chapter.count()) await chapter.click();
    else await page.getByRole("button", { name: "엔딩으로", exact: true }).click();
    continue;
  }
  if (beat === "choice") {
    const open = page.locator(".choices button:enabled");
    if (await open.count()) await open.first().click();
    else await page.getByRole("button", { name: /계속|마치기/ }).click();
  }
  else await page.getByRole("button", { name: /계속|마치기/ }).click();
}
assert.equal(sawRecord, true);
assert.equal(sawCredits, true);
assert.equal(await page.locator(".play-shell").getAttribute("data-phase"), "ended");
await page.screenshot({ path: join(out, "05-ending.jpg"), type: "jpeg", quality: 80 });

await page.route("**/*", route => {
  const url = route.request().url();
  if (url.startsWith("http://127.0.0.1:5173") || url.startsWith("blob:")) route.continue();
  else route.abort();
});
await page.getByRole("button", { name: "타이틀로", exact: true }).click();
await page.getByRole("button", { name: "새 게임", exact: true }).click();
await page.getByLabel("이름 또는 별명").waitFor();
await page.getByLabel("이름 또는 별명").evaluate(async (input, value) => {
  for (let index = 0; index < 40 && input.value !== value; index++) await new Promise(resolve => setTimeout(resolve, 100));
}, "별명확인");
await page.getByRole("button", { name: "다음", exact: true }).click();
await page.getByRole("button", { name: "사진으로", exact: true }).click();
await page.getByRole("button", { name: "이야기를 찾는다", exact: true }).click();
await page.getByRole("heading", { name: "확인할 장면" }).waitFor({ timeout: 60000 });
await page.unroute("**/*");
await page.getByRole("button", { name: "사진으로 돌아간다", exact: true }).click();
await page.getByRole("button", { name: "빼기" }).first().click();
await page.getByText("이어할 수 없게").waitFor();
await page.getByRole("button", { name: "돌아가기", exact: true }).click();
await page.getByRole("button", { name: "이어하기", exact: true }).click();
await page.getByText("이어할 기록이 없습니다.").waitFor();
await page.getByRole("button", { name: "새 게임", exact: true }).click();
await page.getByRole("button", { name: "이 기기의 기록 지우기", exact: true }).click();
await page.getByText("지웠습니다.").waitFor();
await page.reload();
await page.getByRole("button", { name: "새 게임", exact: true }).click();
assert.equal(await page.locator("input[type=date]").inputValue(), "");

const leaked = requests.filter(item => !item.url.startsWith("http://127.0.0.1:5173") && !item.url.startsWith("blob:") && !item.url.startsWith("data:"));
const personal = leaked.filter(item => item.url.includes("별명확인") || item.url.includes("부산") || item.body.includes("별명확인") || item.body.includes("부산"));
const posted = leaked.filter(item => item.method !== "GET" || item.body.length > 0);
writeFileSync(join(out, "network.json"), JSON.stringify({ hosts: [...new Set(leaked.map(item => { try { return new URL(item.url).host; } catch { return item.url; } }))], posted: posted.length, personal: personal.length }, null, 2));
assert.equal(personal.length, 0);
assert.equal(posted.length, 0);
await browser.close();
console.log("008a ok", modelPlaces.join(","));
