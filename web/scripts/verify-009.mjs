// NOWHERE-009 browser verification. Needs the dev server at http://127.0.0.1:5173/ and Edge.
//   node scripts/verify-009.mjs
// All requests outside the dev server are blocked from the start, so the vision model never loads and every
// place below is the user's own confirmation. The test photos are public sample images in .cache/e2e (not committed).
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { chromium } from "playwright-core";

const out = fileURLToPath(new URL("../evidence/009/", import.meta.url));
const photos = fileURLToPath(new URL("../.cache/e2e/", import.meta.url));
mkdirSync(out, { recursive: true });
const edge = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const browser = await chromium.launch({ executablePath: edge, headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const requests = [];
page.on("request", request => requests.push({ method: request.method(), url: request.url(), body: request.postData() ?? "" }));
await page.route("**/*", route => {
  const url = route.request().url();
  if (url.startsWith("http://127.0.0.1:5173") || url.startsWith("blob:") || url.startsWith("data:")) route.continue();
  else route.abort();
});
const log = { runs: [] };
const shot = name => page.screenshot({ path: join(out, name), type: "jpeg", quality: 80 });

async function playToEnd(prefix) {
  const shell = page.locator(".play-shell");
  await shell.waitFor();
  const seen = { record: false, credits: false, choices: 0, lines: [] };
  for (let index = 0; index < 400 && (await shell.getAttribute("data-phase")) !== "ended"; index++) {
    const phase = await shell.getAttribute("data-phase");
    const beat = await shell.getAttribute("data-beat");
    if (beat === "record" && !seen.record) {
      seen.record = true;
      // A local package shows the user's own photo on the record card. Wait until it has decoded.
      seen.photoShown = await page.locator(".memory-image img").evaluate(img => img.complete && img.naturalWidth > 0
        || new Promise(resolve => { img.onload = () => resolve(img.naturalWidth > 0); setTimeout(() => resolve(false), 5000); })).catch(() => false);
      await page.waitForTimeout(700);
      await shot(`${prefix}-record.jpg`);
    }
    if (beat === "credits" && !seen.credits) { seen.credits = true; await shot(`${prefix}-credits.jpg`); }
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
      const n = await open.count();
      if (n) {
        seen.choices++;
        if (seen.choices === 1) await shot(`${prefix}-choice.jpg`);
        await open.nth(Math.min(n - 1, seen.choices % n)).click();
      } else await page.getByRole("button", { name: /계속|마치기/ }).click();
      continue;
    }
    if (beat === "title") await shot(`${prefix}-title.jpg`);
    await page.getByRole("button", { name: /계속|마치기/ }).click();
  }
  assert.equal(await shell.getAttribute("data-phase"), "ended", prefix + " did not end");
  await shot(`${prefix}-ended.jpg`);
  return seen;
}

// 1. A dev sample of each kind plays to the end in the real player.
for (const id of ["009-P1-MS21", "009-P4-MS22", "009-P6-MS14", "009-P5-MS18", "009-P13-MS16", "009-P2-MS11"]) {
  await page.goto("http://127.0.0.1:5173/");
  await page.evaluate(() => localStorage.removeItem("nowhere.play.v1"));
  await page.reload();
  await page.getByRole("button", { name: "새 게임", exact: true }).click();
  await page.getByRole("button", { name: "개발용 샘플", exact: true }).click();
  await page.locator(`[data-entry="${id}"]`).click();
  const seen = await playToEnd(id);
  log.runs.push({ entry: id, ...seen });
}

// 2. A local profile with partner information and the partner theme turned on.
await page.goto("http://127.0.0.1:5173/");
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.getByRole("button", { name: "새 게임", exact: true }).click();
await page.locator("input[type=date]").fill("1986-06-09");
await page.getByLabel("이름 또는 별명").fill("현우");
await page.getByRole("button", { name: "다음", exact: true }).click();
const marriage = page.locator("details", { hasText: "배우자 및 결혼" });
await marriage.locator("summary").click();
await marriage.getByLabel("결혼한 해").fill("2014");
await marriage.getByLabel("이름 또는 별명").fill("지원");
for (const [section, value] of [["살아온 곳", "부산"], ["좋아하는 것", "피아노"]]) {
  const fold = page.locator("details", { hasText: section });
  await fold.locator("summary").click();
  await fold.locator("input").fill(value);
  await fold.getByRole("button", { name: "등록", exact: true }).click();
  await fold.getByText(value, { exact: true }).waitFor();
}
const themes = page.locator("details[data-fold=themes]");
await themes.locator("summary").click();
await themes.locator("[data-theme=partner]").click();
assert.equal(await themes.locator("[data-theme=partner]").getAttribute("aria-pressed"), "true");
assert.equal(await themes.locator("[data-theme=children]").getAttribute("aria-pressed"), "false");
await themes.scrollIntoViewIfNeeded();
await shot("10-themes.jpg");
await page.getByRole("button", { name: "사진으로", exact: true }).click();
await page.locator("input[type=file]").first().setInputFiles([join(photos, "snow-street.jpg"), join(photos, "snow-rue.jpg")]);
await page.getByText("2장").waitFor();
const dates = page.getByLabel("촬영 날짜");
await dates.nth(0).fill("2010-03-03");
await dates.nth(1).fill("2012-11-20");
await page.getByRole("button", { name: "이야기를 찾는다", exact: true }).click();
await page.getByRole("heading", { name: "확인할 장면" }).waitFor({ timeout: 120000 });
const rows = page.locator("[data-review]");
await rows.nth(0).getByLabel("장소").selectOption("bus");
await rows.nth(1).getByLabel("장소").selectOption("street");
await shot("11-review.jpg");
await page.getByRole("button", { name: "이 확인으로 이야기를 고른다", exact: true }).click();
await page.getByRole("button", { name: "이야기를 시작한다", exact: true }).waitFor({ timeout: 30000 });
const chosenTitle = (await page.locator("h1").first().textContent())?.trim();
await shot("12-result.jpg");
await page.getByRole("button", { name: "이야기를 시작한다", exact: true }).click();
await page.locator(".play-shell").waitFor();
const firstSave = await page.evaluate(() => JSON.parse(localStorage.getItem("nowhere.play.v1") ?? "null"));
const local = { title: chosenTitle, storyId: firstSave?.storyId, lifeRefs: firstSave?.pkg?.lifeRefs ?? [], records: firstSave?.pkg?.records ?? [] };
const localSeen = await playToEnd("13-local");
log.local = { ...local, ...localSeen };
assert.equal(localSeen.photoShown, true, "the local record card shows the user's photo");

// The stored profile loads asynchronously; wait for it before editing, or the edit races the load.
async function openProfile() {
  await page.getByRole("button", { name: "새 게임", exact: true }).click();
  await page.getByLabel("이름 또는 별명").evaluate(async input => {
    for (let index = 0; index < 50 && input.value !== "현우"; index++) await new Promise(resolve => setTimeout(resolve, 100));
  });
  await page.getByRole("button", { name: "다음", exact: true }).click();
  await page.getByText("피아노", { exact: true }).waitFor({ state: "attached" });
}

// 3. Adding an unrelated fact retires nothing; the save still resumes.
await page.getByRole("button", { name: "타이틀로", exact: true }).click();
await openProfile();
const likes = page.locator("details", { hasText: "좋아하는 것" });
if ((await likes.getAttribute("open")) === null) await likes.locator("summary").click();
await likes.locator("input").fill("등산");
await likes.getByRole("button", { name: "등록", exact: true }).click();
await page.getByRole("button", { name: "사진으로", exact: true }).click();
await page.getByRole("button", { name: "돌아가기", exact: true }).click();
const afterAdd = await page.evaluate(() => JSON.parse(localStorage.getItem("nowhere.retired.v1") ?? "[]"));
assert.equal(afterAdd.length, 0, "adding a fact must not retire a package");
log.additionRetired = afterAdd.length;

// 4. Withdrawing a fact the package used retires it, and resume is refused.
const refs = local.lifeRefs;
await openProfile();
let withdrew = null;
if (refs.includes("life.consent.partner")) {
  const fold = page.locator("details[data-fold=themes]");
  if ((await fold.getAttribute("open")) === null) await fold.locator("summary").click();
  await fold.locator("[data-theme=partner]").click();
  withdrew = "life.consent.partner";
} else if (refs.some(r => r.startsWith("life.marriage"))) {
  const fold = page.locator("details", { hasText: "배우자 및 결혼" });
  await fold.getByRole("button", { name: "쓰지 않기", exact: true }).click();
  withdrew = "life.marriage.*";
} else if (refs.some(r => r.startsWith("life.interest"))) {
  const fold = page.locator("details", { hasText: "좋아하는 것" });
  if ((await fold.getAttribute("open")) === null) await fold.locator("summary").click();
  await fold.locator("li", { hasText: "피아노" }).getByRole("button", { name: "빼기", exact: true }).click();
  withdrew = "life.interest";
} else if (refs.some(r => r.startsWith("life.place"))) {
  const fold = page.locator("details", { hasText: "살아온 곳" });
  if ((await fold.getAttribute("open")) === null) await fold.locator("summary").click();
  await fold.locator("li", { hasText: "부산" }).getByRole("button", { name: "빼기", exact: true }).click();
  withdrew = "life.place";
} else if (refs.includes("life.name")) {
  await page.getByRole("button", { name: "돌아가기", exact: true }).click();
  await page.getByRole("button", { name: "새 게임", exact: true }).click();
  await page.getByLabel("이름 또는 별명").fill("다른이름");
  await page.getByRole("button", { name: "다음", exact: true }).click();
  withdrew = "life.name";
}
if (withdrew) {
  await page.getByText("이어할 수 없게").waitFor({ timeout: 10000 });
  await shot("14-withdrawn.jpg");
  await page.getByRole("button", { name: "돌아가기", exact: true }).click();
  await page.getByRole("button", { name: "이어하기", exact: true }).click();
  await page.getByText(/이어할 기록이 없습니다|이어할 수 없습니다/).waitFor();
  const retired = await page.evaluate(() => JSON.parse(localStorage.getItem("nowhere.retired.v1") ?? "[]"));
  assert.ok(retired.includes(firstSave.packageHash), "the withdrawn package hash is on the retired list");
  log.withdrawal = { withdrew, retired: retired.length, resumeRefused: true };
} else log.withdrawal = { withdrew: null, note: "the chosen package used no withdrawable life fact; precise withdrawal is covered by engine tests" };

// 5. A retired hash blocks resume even if the package row could not be deleted.
await page.evaluate(hash => {
  const save = { entryId: "local:" + hash, packageHash: hash, kind: "local", storyId: "MS21", storyVersion: "0.1.0", engineVersion: "0.3.0", session: {}, pkg: { hash } };
  localStorage.setItem("nowhere.play.v1", JSON.stringify(save));
  localStorage.setItem("nowhere.retired.v1", JSON.stringify([hash]));
}, "retired-fixture-hash");
await page.reload();
await page.getByRole("button", { name: "이어하기", exact: true }).click();
await page.getByText("지운 정보가 들어간 작품이라 이어할 수 없습니다.").waitFor();
log.tombstone = "resume refused for a retired hash";

// 6. Erase everything.
await page.getByRole("button", { name: "새 게임", exact: true }).click();
await page.getByRole("button", { name: "이 기기의 기록 지우기", exact: true }).click();
await page.getByText("지웠습니다.").waitFor();
const leftovers = await page.evaluate(() => ({ retired: localStorage.getItem("nowhere.retired.v1") }));
assert.equal(leftovers.retired, null);

const external = requests.filter(item => !item.url.startsWith("http://127.0.0.1:5173") && !item.url.startsWith("blob:") && !item.url.startsWith("data:"));
const personal = external.filter(item => ["현우", "지원", "등산", "피아노", "부산"].some(word => item.url.includes(encodeURIComponent(word)) || item.url.includes(word) || item.body.includes(word)));
log.network = { attemptedExternal: external.length, hosts: [...new Set(external.map(item => { try { return new URL(item.url).host; } catch { return item.url; } }))], personal: personal.length, allBlocked: true };
assert.equal(personal.length, 0);
writeFileSync(join(out, "verify-009.json"), JSON.stringify(log, null, 2) + "\n");
await browser.close();
console.log(JSON.stringify({ samples: log.runs.map(r => r.entry + ":" + r.choices), local: log.local.storyId, withdrawal: log.withdrawal.withdrew, network: log.network }));
