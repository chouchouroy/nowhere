// NOWHERE-010 browser checks. Desktop Edge, not a physical phone.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { chromium } from "playwright-core";

const out = fileURLToPath(new URL("../evidence/010/", import.meta.url));
const photos = fileURLToPath(new URL("../.cache/e2e/", import.meta.url));
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.NOWHERE_EDGE_PATH ?? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  headless: true,
});
const log = [];
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
await page.goto("http://127.0.0.1:5173/");
await page.evaluate(async () => {
  localStorage.clear();
  const names = await indexedDB.databases?.() ?? [];
  await Promise.all(names.map(item => new Promise(resolve => {
    const request = indexedDB.deleteDatabase(item.name);
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
  })));
});
await page.reload();
assert.equal(await page.getByRole("button", { name: "개발용 샘플", exact: true }).count(), 0);
log.push("title hides the development samples");

await page.getByRole("button", { name: "새 게임", exact: true }).click();
await page.locator("input[type=date]").fill("1990-05-02");
await page.getByRole("button", { name: "다음", exact: true }).click();
const themes = page.locator("details[data-fold=themes]");
await themes.locator("summary").click();
await themes.locator("[data-theme=children]").click();
await themes.locator("[data-theme=parents]").click();
await themes.locator(".quiet-form", { hasText: "배우자" }).getByRole("button", { name: "쓰지 않기", exact: true }).click();
assert.match(await themes.innerText(), /끄면 그 주제를 쓴 작품은 이어할 수 없게 지웁니다/);
const relations = page.locator("details", { has: page.locator("summary", { hasText: /^관계$/ }) });
await relations.locator("summary").click();
await relations.getByRole("button", { name: "관계 하나 더", exact: true }).click();
await relations.getByLabel("이름 또는 별명").fill("가");
await relations.getByLabel("관계 상태").selectOption("divorced");
await relations.getByRole("button", { name: "이 관계의 이야기는 쓰지 않음", exact: true }).click();
await relations.getByRole("button", { name: "이 관계의 이야기를 쓰는 중 / 끄기", exact: true }).click();
await page.screenshot({ path: join(out, "01-profile.jpg"), type: "jpeg", quality: 80 });
await page.getByRole("button", { name: "사진으로", exact: true }).click();
await page.locator("input[type=file]").first().setInputFiles(join(photos, "snow-street.jpg"));
await page.getByLabel("촬영 날짜").fill("2015-01-15");
await page.getByRole("button", { name: "이야기를 찾는다", exact: true }).click();
const review = page.getByRole("heading", { name: "확인할 장면" });
const cancel = page.getByRole("button", { name: "취소", exact: true });
await Promise.race([review.waitFor({ timeout: 180000 }).catch(() => {}), cancel.waitFor({ timeout: 180000 }).catch(() => {})]);
if (await cancel.count() && !(await review.count())) {
  await cancel.click();
  await page.waitForTimeout(1500);
  assert.equal(await review.count(), 0);
  log.push("cancel during analysis does not open the review");
  await page.getByRole("button", { name: "이야기를 찾는다", exact: true }).click();
} else log.push("analysis finished before cancel could be pressed");
await review.waitFor({ timeout: 180000 });
const row = page.locator("[data-review]").first();
const before = await row.getByLabel("장소").inputValue();
await row.getByLabel("장소").selectOption("street");
await row.getByLabel("짧은 기억").fill("눈 오는 길");
const pressed = await row.getByRole("button").evaluateAll(buttons => buttons.filter(button => button.getAttribute("aria-pressed") === "true").map(button => button.textContent));
assert.match(await row.innerText(), /장소는 직접 고친 내용입니다/);
log.push("place edited without clicking tags; still pressed: " + (pressed.join(", ") || "none") + "; model place " + before);
await page.screenshot({ path: join(out, "02-review.jpg"), type: "jpeg", quality: 80 });
await page.getByRole("button", { name: "이 확인으로 이야기를 고른다", exact: true }).click();
await page.getByRole("button", { name: "이야기를 시작한다", exact: true }).waitFor({ timeout: 30000 });
const title = await page.locator("h1").innerText();
assert.notEqual(title, "같은 해, 다른 곳");
log.push("refused partner theme still started: " + title);
await page.getByRole("button", { name: "이야기를 시작한다", exact: true }).click();
await page.locator(".play-shell").waitFor();
await page.getByRole("button", { name: "멈춤", exact: true }).click();
await page.getByRole("button", { name: "타이틀로", exact: true }).click();
await page.getByRole("button", { name: "새 게임", exact: true }).click();
await page.getByRole("button", { name: "다음", exact: true }).click();
await page.getByRole("button", { name: "사진으로", exact: true }).click();
await page.getByRole("button", { name: "빼기", exact: true }).click();
await page.getByRole("button", { name: "돌아가기", exact: true }).click();
await page.getByRole("button", { name: "이어하기", exact: true }).click();
assert.match(await page.getByRole("status").innerText(), /이어할 수 없|기록이 없습니다|확인하지 못해/);
log.push("resume blocked after the used photo was removed");

const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } });
await mobile.goto("http://127.0.0.1:5173/?dev");
await mobile.getByRole("button", { name: "개발용 샘플", exact: true }).click();
await mobile.locator("[data-entry='A-MS01']").click();
const shell = mobile.locator(".play-shell");
await shell.waitFor();
for (let index = 0; index < 360 && (await shell.getAttribute("data-beat")) !== "credits" && (await shell.getAttribute("data-phase")) !== "ended"; index++) {
  const phase = await shell.getAttribute("data-phase");
  const beat = await shell.getAttribute("data-beat");
  if (phase === "map") {
    const chapter = mobile.locator(".chapter-node:enabled").first();
    if (await chapter.count()) await chapter.click();
    else await mobile.getByRole("button", { name: "엔딩으로", exact: true }).click();
    continue;
  }
  if (beat === "choice") {
    const open = mobile.locator(".choices button:enabled");
    if (await open.count()) { await open.first().click(); continue; }
  }
  await mobile.getByRole("button", { name: /계속|마치기/ }).click();
}
const cards = mobile.locator(".credits .memory-card");
if (await cards.count()) {
  await mobile.screenshot({ path: join(out, "03-credits-mobile.jpg"), type: "jpeg", quality: 80 });
  const overlap = await cards.evaluateAll(nodes => nodes.map(node => {
    const image = node.querySelector(".memory-image").getBoundingClientRect();
    const text = node.querySelector("figcaption").getBoundingClientRect();
    const hit = image.right > text.left + 1 && image.left < text.right - 1 && image.bottom > text.top + 1 && image.top < text.bottom - 1;
    return { hit, columns: getComputedStyle(node).gridTemplateColumns, imageTop: image.top, textTop: text.top, imageRight: image.right, textLeft: text.left };
  }));
  console.log(JSON.stringify(overlap));
  assert.ok(overlap.every(item => item.hit === false), JSON.stringify(overlap));
  log.push("mobile credits do not overlap");
} else log.push("mobile sample did not reach a credit card");
await browser.close();
console.log(log.join("\n"));
