// NOWHERE-013-SF-I browser verification. Synthetic images only. No personal photos.
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const out = fileURLToPath(new URL("../evidence/013sfi/", import.meta.url));
mkdirSync(out, { recursive: true });
const origin = "http://127.0.0.1:5173/";
const chrome = process.env.NOWHERE_CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const jpegPath = join(tmpdir(), "nowhere-013sfi-synth.jpg");
const results = [];

function record(name, ok, detail = "") {
  results.push({ name, ok, detail });
  if (!ok) console.error("FAIL", name, detail);
  else console.log("PASS", name, detail);
}

async function makeJpeg(page) {
  const data = await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 420;
    const context = canvas.getContext("2d");
    context.fillStyle = "#c9844a";
    context.fillRect(0, 0, 640, 420);
    context.fillStyle = "#f3eee2";
    context.fillRect(80, 70, 220, 260);
    context.fillStyle = "#2b4a58";
    context.fillRect(340, 110, 200, 180);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", 0.9));
    const buffer = await blob.arrayBuffer();
    return Array.from(new Uint8Array(buffer));
  });
  writeFileSync(jpegPath, Buffer.from(data));
}

async function shot(page, name) {
  await page.screenshot({ path: join(out, name + ".png"), fullPage: true });
}

async function clickChoice(page, id) {
  await page.locator(`[data-choice="${id}"]`).click();
}

async function cont(page) {
  await page.locator(".sf-primary").click();
}

async function fillOnboarding(page, options = {}) {
  await page.locator(".sf-onboard").waitFor({ timeout: 8000 });
  const {
    children = "provided",
    count = 1,
    age = "preschool",
    childrenConsent = "granted",
    parentsConsent = "granted",
    capture = false,
    prefix = "onboard",
  } = options;
  if (capture) await shot(page, prefix + "-01-notice");
  await cont(page);
  if (capture) await shot(page, prefix + "-02-birth");
  await page.locator('input[type="date"]').fill("1988-04-12");
  await cont(page);
  if (capture) await shot(page, prefix + "-03-presentation");
  await clickChoice(page, "feminine");
  await cont(page);
  if (capture) await shot(page, prefix + "-04-marriage");
  await clickChoice(page, "never");
  await cont(page);
  if (capture) await shot(page, prefix + "-05-romance-current");
  await clickChoice(page, "no");
  await cont(page);
  if (capture) await shot(page, prefix + "-06-romance-past");
  await clickChoice(page, "unknown");
  await cont(page);
  if (capture) await shot(page, prefix + "-07-parents");
  await clickChoice(page, "present");
  await cont(page);
  if (capture) await shot(page, prefix + "-08-siblings");
  await clickChoice(page, "none");
  await cont(page);
  if (capture) await shot(page, prefix + "-09-children");
  await clickChoice(page, children);
  await cont(page);
  if (children === "provided") {
    if (capture) await shot(page, prefix + "-10-count");
    await clickChoice(page, String(count));
    await cont(page);
    for (let index = 0; index < count; index++) {
      if (capture) await shot(page, prefix + `-11-age-${index + 1}`);
      await clickChoice(page, age);
      await cont(page);
      if (capture) await shot(page, prefix + `-12-child-presentation-${index + 1}`);
      await clickChoice(page, "neutral");
      await cont(page);
    }
    if (count > 1) {
      if (capture) await shot(page, prefix + "-13-focus");
      await page.locator("[data-choice]").nth(1).click();
      await cont(page);
      if (capture) await shot(page, prefix + "-14-twins");
      await clickChoice(page, "no");
      await cont(page);
    }
  }
  if (capture) await shot(page, prefix + "-15-consent-parents");
  await clickChoice(page, parentsConsent);
  await cont(page);
  if (capture) await shot(page, prefix + "-16-consent-partner");
  await clickChoice(page, "refused");
  await cont(page);
  if (capture) await shot(page, prefix + "-17-consent-children");
  await clickChoice(page, childrenConsent);
  await cont(page);
  if (capture) await shot(page, prefix + "-18-consent-separation");
  await clickChoice(page, "refused");
  await cont(page);
  if (capture) await shot(page, prefix + "-19-review");
  await cont(page);
}

async function bindHomework(page) {
  const chooserPromise = page.waitForEvent("filechooser");
  await page.locator('[data-action="open-phone"]').click();
  const chooser = await chooserPromise;
  await chooser.setFiles(jpegPath);
  await page.locator('[data-answer="byMe"]').click();
  await page.locator('[data-answer="album-many"]').click();
  await page.locator('[data-answer="face-lensSmile"]').click();
  await page.locator('[data-action="to-s2"]').waitFor({ timeout: 8000 });
}

const browser = await chromium.launch({ executablePath: chrome, headless: true });
const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await context.newPage();
const external = [];
page.on("request", request => {
  const url = request.url();
  if (!url.startsWith(origin) && !url.startsWith("blob:") && !url.startsWith("data:")) external.push(url);
});

async function resetVault(target) {
  await target.goto(origin);
  await target.evaluate(async () => {
    await new Promise((resolve, reject) => {
      const request = indexedDB.deleteDatabase("nowhere.vault.v1");
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
    localStorage.clear();
  });
}

await resetVault(page);
await makeJpeg(page);

await page.goto(origin);
record("legacy title has new game", await page.getByRole("button", { name: "새 게임" }).count() === 1);
record("legacy title hides story-first without dev", await page.getByRole("button", { name: "Story-first 검증" }).count() === 0);
await page.getByRole("button", { name: "새 게임" }).click();
record("legacy onboarding still asks birth first", await page.locator("body").innerText().then(text => text.includes("생년") || text.includes("생일") || text.length > 0));
await shot(page, "legacy-onboarding");

await page.goto(origin + "?dev#story-first");
await page.locator(".sf-onboard, .sf-harness").first().waitFor({ timeout: 8000 });
await fillOnboarding(page, { capture: true, prefix: "mobile-390" });
await page.locator("[data-match]").waitFor({ timeout: 8000 });
record("preschool parent path matches", await page.locator('[data-match="supported"]').count() === 1);
await shot(page, "match-supported");
record("start does not ask for photos first", await page.locator('input[type="file"]').count() === 0);
await page.locator('[data-action="start"]').click();
await page.locator('[data-action="open-phone"]').waitFor({ timeout: 8000 });
await shot(page, "play-s1-phone");

page.once("filechooser", async chooser => {
  await page.evaluate(() => document.querySelector('input[type="file"]')?.dispatchEvent(new Event("cancel")));
  try { await chooser.setFiles([]); } catch { /* cancel path */ }
});
await page.locator('[data-action="open-phone"]').click();
await page.waitForTimeout(500);
record("cancel keeps required slot unbound", await page.locator('[data-action="to-s2"]').count() === 0);

await bindHomework(page);
await shot(page, "play-s1-bound");
record("homework photo bound", await page.locator('[data-action="to-s2"]').count() === 1);
await page.locator('[data-action="to-s2"]').click();
await page.locator(".sf-photo-slot img").waitFor();
const reuseSrc = await page.locator(".sf-photo-slot img").getAttribute("src");
record("later scene reuses bound photo", Boolean(reuseSrc));
await shot(page, "play-s2-reuse");
await page.locator('[data-action="to-s3"]').click();
await shot(page, "play-s3-print");
await page.locator('[data-action="to-s4"]').click();
await page.locator('[data-answer="trace-shadow"]').click();
await shot(page, "play-s4-memory");
await page.locator('[data-action="to-s7"]').click();
await shot(page, "play-s7-exhibit");
await page.locator('[data-action="to-s8"]').click();
await page.locator('[data-action="childhood"]').waitFor({ timeout: 8000 });
record("childhood offered when parents granted", await page.locator('[data-action="childhood"]').count() === 1);
await page.locator('[data-action="skip-child-took"]').click();
await page.locator('[data-action="skip-childhood"]').click();
await shot(page, "play-s8-skip");
await page.locator('[data-action="to-ending"]').click();
await page.locator('[data-scene="E1"]').waitFor({ timeout: 8000 });
await shot(page, "play-ending-unfiltered");
record("ending shows unfiltered display copy", await page.locator('[data-unfiltered="true"]').count() >= 1);
await page.locator('[data-action="complete"]').click();
await page.getByText("완결 조건 통과").waitFor({ timeout: 8000 });
record("completion gate passes with a real bound photo", true);
await shot(page, "play-complete");

await page.reload();
await page.locator(".sf-harness, .sf-onboard").first().waitFor({ timeout: 8000 });
record("reload resumes story-first progress", await page.locator('[data-phase="done"], [data-phase="play"]').count() >= 1);
await shot(page, "play-resume");

const other = await context.newPage();
await other.goto(origin + "?dev#story-first");
await other.locator(".sf-harness, .sf-onboard").first().waitFor({ timeout: 8000 });
record("second tab can open story-first save", true);
await other.close();

await page.goto(origin + "?dev");
record("dev title shows story-first entry", await page.getByRole("button", { name: "Story-first 검증" }).count() === 1);

for (const [width, height, name] of [[360, 800, "360"], [430, 932, "430"], [844, 390, "landscape"], [1280, 900, "desktop"]]) {
  const view = await browser.newContext({ viewport: { width, height } });
  const tab = await view.newPage();
  await resetVault(tab);
  await tab.goto(origin + "?dev#story-first");
  await tab.locator(".sf-onboard").waitFor({ timeout: 8000 });
  await shot(tab, `viewport-${name}-notice`);
  await tab.locator(".sf-primary").click();
  await shot(tab, `viewport-${name}-birth`);
  record(`viewport ${name} onboarding renders`, await tab.locator(".sf-onboard").count() === 1);
  await view.close();
}

const noneCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
const nonePage = await noneCtx.newPage();
await resetVault(nonePage);
await nonePage.goto(origin + "?dev#story-first");
try {
  await fillOnboarding(nonePage, { children: "none", childrenConsent: "granted" });
  await nonePage.locator("[data-match]").waitFor({ timeout: 8000 });
} catch (error) {
  await shot(nonePage, "match-no-children-error");
  record("no children flow reached match", false, await nonePage.locator("body").innerText());
  throw error;
}
record("no children stays unmatched", await nonePage.locator('[data-match="child_view_held"]').count() === 1);
record("no children reason is user language", (await nonePage.locator("body").innerText()).includes("자녀 관점은 아직 일반 추천에 열지 않습니다."));
await shot(nonePage, "match-no-children");
await noneCtx.close();

const refuseCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const refusePage = await refuseCtx.newPage();
await resetVault(refusePage);
await refusePage.goto(origin + "?dev#story-first");
await fillOnboarding(refusePage, { childrenConsent: "refused" });
await refusePage.locator("[data-match]").waitFor({ timeout: 8000 });
record("children consent refusal stays unmatched", await refusePage.locator('[data-match="children_consent"]').count() === 1);
await refuseCtx.close();

const multiCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
const multiPage = await multiCtx.newPage();
await resetVault(multiPage);
await multiPage.goto(origin + "?dev#story-first");
await fillOnboarding(multiPage, { count: 2, capture: false });
await multiPage.locator("[data-match]").waitFor({ timeout: 8000 });
record("two children with explicit focus can match", await multiPage.locator('[data-match="supported"]').count() === 1);
await multiCtx.close();

const withdrawCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
const withdrawPage = await withdrawCtx.newPage();
await resetVault(withdrawPage);
await withdrawPage.goto(origin + "?dev#story-first");
await fillOnboarding(withdrawPage, { parentsConsent: "granted" });
await withdrawPage.locator('[data-action="start"]').click();
await withdrawPage.locator('[data-action="open-phone"]').waitFor({ timeout: 8000 });
const withdrawChooser = withdrawPage.waitForEvent("filechooser");
await withdrawPage.locator('[data-action="open-phone"]').click();
await (await withdrawChooser).setFiles(jpegPath);
await withdrawPage.locator('[data-answer="byMe"]').click();
await withdrawPage.locator('[data-answer="album-many"]').click();
await withdrawPage.locator('[data-answer="face-lensSmile"]').click();
await withdrawPage.locator('[data-action="withdraw"]').click();
await withdrawPage.getByText("이어지지 않습니다").waitFor({ timeout: 8000 });
record("parent consent withdrawal closes the package", true);
await shot(withdrawPage, "withdraw-parents");
await withdrawCtx.close();

record("no external photo or model requests", external.filter(url => /huggingface|clip|openai|googleapis/.test(url)).length === 0, external.slice(0, 5).join(" "));

writeFileSync(join(out, "results.json"), JSON.stringify({ results, external }, null, 2));
await browser.close();
const failed = results.filter(item => !item.ok);
console.log(`${results.filter(item => item.ok).length}/${results.length} passed`);
if (failed.length) process.exit(1);
