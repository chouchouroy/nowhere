// NOWHERE-010-A real IndexedDB / localStorage races. Two tabs, one browser context.
// Deterministic pauses and failures go through the vault and privacy hooks.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { chromium } from "playwright-core";

const phase = process.argv[2] === "before" ? "before" : "after";
const out = fileURLToPath(new URL("../evidence/010a/", import.meta.url));
mkdirSync(out, { recursive: true });
const jpeg = readFileSync(fileURLToPath(new URL("../.cache/e2e/snow-street.jpg", import.meta.url))).toString("base64");
const origin = "http://127.0.0.1:5173/";
const vision = "Xenova/clip-vit-base-patch32:q8:0.1.0";
const edge = process.env.NOWHERE_EDGE_PATH ?? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const profileDir = join(tmpdir(), "nowhere-010a-profile-" + process.pid);
const context = await chromium.launchPersistentContext(profileDir, { executablePath: edge, headless: true, viewport: { width: 1280, height: 900 } });
await context.addInitScript(() => {
  window.nowhereVaultTest = {
    hold: {}, fail: {}, held: {}, release: {},
    before(label) {
      if (window.nowhereVaultTest.fail[label]) throw new DOMException("injected", "UnknownError");
      if (!window.nowhereVaultTest.hold[label]) return;
      window.nowhereVaultTest.held[label] = (window.nowhereVaultTest.held[label] ?? 0) + 1;
      return new Promise(resolve => {
        window.nowhereVaultTest.release[label] = window.nowhereVaultTest.release[label] || [];
        window.nowhereVaultTest.release[label].push(resolve);
      });
    },
  };
});
const results = [];

function life(name = "처음") {
  return {
    id: "local-user", birthDate: "1990-05-02", name, honorific: null, address: null,
    marriage: { state: "not_provided", year: null, name: null },
    children: { state: "not_provided", people: [] },
    places: [], jobs: [], interests: [],
    declined: { honorific: false, marriage: false, children: false, places: false, jobs: false, interests: false },
    consent: { parents: "not_asked", partner: "not_asked", children: "not_asked", separation: "not_asked" },
    relationships: [],
  };
}

async function pages() {
  const a = await context.newPage();
  const b = await context.newPage();
  return { a, b, close: async () => { await a.close().catch(() => {}); await b.close().catch(() => {}); } };
}

async function seed(page, { photos = [], packages = [], cache = false, profile = life(), save = null } = {}) {
  await page.goto(origin);
  await page.evaluate(async ({ photos, packages, cache, profile, save, jpeg, vision }) => {
    await new Promise(resolve => {
      const request = indexedDB.deleteDatabase("nowhere.vault.v1");
      request.onsuccess = () => resolve();
      request.onerror = () => resolve();
      request.onblocked = () => resolve();
    });
    localStorage.clear();
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("nowhere.vault.v1", 1);
      request.onupgradeneeded = () => {
        for (const name of ["profile", "photos", "packages", "cache"]) {
          if (!request.result.objectStoreNames.contains(name)) request.result.createObjectStore(name);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const bytes = Uint8Array.from(atob(jpeg), char => char.charCodeAt(0));
    const blob = new Blob([bytes], { type: "image/jpeg" });
    await new Promise((resolve, reject) => {
      const tx = db.transaction(["profile", "photos", "packages", "cache"], "readwrite");
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.objectStore("profile").put(1, "epoch");
      tx.objectStore("profile").put(profile, "life");
      for (const photo of photos) {
        tx.objectStore("photos").put({
          id: photo.id, blob,
          meta: { id: photo.id, name: photo.name, capturedAt: "2015-01-15", capturedClock: null, timePrecision: "day", dateUncertainty: "exact", dateSource: "user_confirmed" },
        }, photo.id);
        if (cache) tx.objectStore("cache").put({ placeType: "unspecified", placeLabel: "미분류", explicitTags: [], objects: [], decided: false }, `${photo.id}:${vision}`);
      }
      for (const row of packages) tx.objectStore("packages").put(row, row.hash);
    });
    if (save) localStorage.setItem("nowhere.play.v1", save);
  }, { photos, packages, cache, profile, save, jpeg, vision });
  await page.reload();
}

async function snap(page) {
  return page.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open("nowhere.vault.v1");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction(["profile", "photos", "packages", "cache"], "readonly");
      const profile = {};
      const keys = tx.objectStore("profile").getAllKeys();
      keys.onsuccess = () => {
        const list = keys.result;
        let left = list.length;
        const finish = () => {
          const packs = tx.objectStore("packages").getAllKeys();
          packs.onsuccess = () => {
            const caches = tx.objectStore("cache").getAllKeys();
            caches.onsuccess = () => {
              const photos = tx.objectStore("photos").getAllKeys();
              photos.onsuccess = () => resolve({
                profile, packages: packs.result.map(String), cache: caches.result.map(String), photos: photos.result.map(String),
                save: localStorage.getItem("nowhere.play.v1"), retired: localStorage.getItem("nowhere.retired.v1"),
              });
            };
          };
        };
        if (!left) finish();
        for (const key of list) {
          const get = tx.objectStore("profile").get(key);
          get.onsuccess = () => {
            profile[String(key)] = key === "life" ? (get.result?.name ?? null) : get.result;
            if (--left === 0) finish();
          };
        }
      };
    };
  }));
}

async function hold(page, label) {
  await page.evaluate(label => { window.nowhereVaultTest.hold[label] = true; }, label);
}
async function untilHeld(page, label, timeout = 30000) {
  await page.waitForFunction(label => (window.nowhereVaultTest?.held?.[label] ?? 0) > 0, label, { timeout });
}
async function release(page, label) {
  await page.evaluate(label => {
    const waiting = window.nowhereVaultTest.release[label] ?? [];
    window.nowhereVaultTest.hold[label] = false;
    window.nowhereVaultTest.release[label] = [];
    waiting.forEach(resolve => resolve());
  }, label);
}
async function fail(page, label, on) {
  await page.evaluate(({ label, on }) => { window.nowhereVaultTest.fail[label] = on; }, { label, on });
}
async function openGame(page) {
  if (!page.url().startsWith(origin)) await page.goto(origin);
  await page.getByRole("button", { name: "새 게임", exact: true }).click();
  await page.getByLabel("생년월일").waitFor();
}
async function replaceName(page, from, to) {
  const name = page.getByLabel("이름 또는 별명");
  for (let index = 0; index < 50 && await name.inputValue() !== from; index++) await page.waitForTimeout(100);
  if (await name.inputValue() !== from) throw new Error(`이름이 불러와지지 않았습니다: ${await name.inputValue()}`);
  await name.fill(to);
}
async function toPhotos(page) {
  await page.getByRole("button", { name: "다음", exact: true }).click();
  await page.getByRole("button", { name: "사진으로", exact: true }).click();
  await page.getByRole("heading", { name: "사진", exact: true }).waitFor();
}
function photoRow(page, name) {
  return page.locator("li", { hasText: name });
}

async function assemble(page) {
  await openGame(page);
  await toPhotos(page);
  await page.getByRole("button", { name: "이야기를 찾는다", exact: true }).click();
  await page.getByRole("heading", { name: "확인할 장면", exact: true }).waitFor({ timeout: 30000 });
  await page.getByRole("button", { name: "이 확인으로 이야기를 고른다", exact: true }).click();
  await page.getByRole("button", { name: "이야기를 시작한다", exact: true }).waitFor({ timeout: 30000 });
}

async function record(id, title, run) {
  try {
    const detail = await run();
    results.push({ id, title, pass: true, detail });
    console.log(`case ${id} pass: ${detail}`);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    results.push({ id, title, pass: false, detail });
    console.log(`case ${id} FAIL: ${detail}`);
  }
}

const photo = { id: "photo-race", name: "눈길" };

await record(1, "이야기 찾기 중 인식 캐시를 쓰지 않고 다른 탭의 삭제가 사진을 지움", async () => {
  const { a, b, close } = await pages();
  try {
    await seed(a, { photos: [photo] });
    await openGame(a); await toPhotos(a);
    await openGame(b); await toPhotos(b);
    await a.getByRole("button", { name: "이야기를 찾는다", exact: true }).click();
    await a.getByRole("heading", { name: "확인할 장면", exact: true }).waitFor();
    const opened = await snap(a);
    if (opened.cache.length) throw new Error("인식 캐시가 생김 " + opened.cache.join(","));
    if ((await a.locator("[data-model-calls]").getAttribute("data-model-calls")) !== "0") throw new Error("인식 호출이 기록됨");
    await photoRow(b, "눈길").getByRole("button", { name: "빼기", exact: true }).click();
    await photoRow(b, "눈길").waitFor({ state: "hidden", timeout: 15000 });
    await a.waitForTimeout(500);
    const state = await snap(a);
    if (state.cache.length) throw new Error("삭제 뒤 분석 캐시가 저장됨 " + state.cache.join(","));
    if (state.photos.length) throw new Error("다른 탭이 뺀 사진이 남음");
    return "no recognition cache; other tab removed the photo";
  } finally { await close(); }
});

await record(2, "이야기 찾기 뒤 다른 탭의 전체 삭제", async () => {
  const { a, b, close } = await pages();
  try {
    await seed(a, { photos: [photo] });
    await openGame(a); await toPhotos(a);
    await openGame(b);
    await a.getByRole("button", { name: "이야기를 찾는다", exact: true }).click();
    await a.getByRole("heading", { name: "확인할 장면", exact: true }).waitFor();
    await b.getByRole("button", { name: "이 기기의 기록 지우기", exact: true }).click();
    await b.getByRole("status").waitFor({ timeout: 15000 });
    await a.waitForTimeout(500);
    const state = await snap(a);
    if (state.cache.length || state.photos.length) throw new Error("전체 삭제 뒤 분석 또는 사진이 남음 " + JSON.stringify({ cache: state.cache, photos: state.photos }));
    return "vault stayed empty";
  } finally { await close(); }
});

await record(3, "확인 화면을 떠나도 인식 캐시가 생기지 않음", async () => {
  const { a, close } = await pages();
  try {
    await seed(a, { photos: [photo] });
    await openGame(a); await toPhotos(a);
    await a.getByRole("button", { name: "이야기를 찾는다", exact: true }).click();
    await a.getByRole("heading", { name: "확인할 장면", exact: true }).waitFor();
    await a.getByRole("button", { name: "돌아가기", exact: true }).click();
    await a.getByRole("button", { name: "새 게임", exact: true }).waitFor();
    const state = await snap(a);
    if (state.cache.length) throw new Error("화면을 떠난 뒤 인식 캐시가 남음 " + state.cache.join(","));
    return "leaving the review stored no recognition cache";
  } finally { await close(); }
});

await record(4, "작품 저장 중 다른 탭의 사진 철회", async () => {
  const { a, b, close } = await pages();
  try {
    await seed(a, { photos: [photo], cache: true });
    await openGame(a); await toPhotos(a);
    await a.getByRole("button", { name: "이야기를 찾는다", exact: true }).click();
    await a.getByRole("heading", { name: "확인할 장면", exact: true }).waitFor();
    await openGame(b); await toPhotos(b);
    await hold(a, "beforePackageWrite");
    await a.getByRole("button", { name: "이 확인으로 이야기를 고른다", exact: true }).click();
    await untilHeld(a, "beforePackageWrite");
    await photoRow(b, "눈길").getByRole("button", { name: "빼기", exact: true }).click();
    await photoRow(b, "눈길").waitFor({ state: "hidden", timeout: 15000 });
    await release(a, "beforePackageWrite");
    await a.waitForTimeout(1000);
    const state = await snap(a);
    if (state.packages.length) throw new Error("철회 뒤에 작품이 저장됨 " + state.packages.join(","));
    return "no package after withdrawal";
  } finally { await close(); }
});

await record(5, "프로필 저장 뒤 작품 삭제가 실패", async () => {
  const row = { hash: "pkg-name", storyId: "MS11", pkg: { hash: "pkg-name", lifeRefs: ["life.name"], records: [] }, boundPhotos: [], boundLife: { name: "처음" } };
  const { a, close } = await pages();
  try {
    await seed(a, { packages: [row] });
    await openGame(a);
    await fail(a, "deletePackages", true);
    await fail(a, "commitProfile", true);
    await replaceName(a, "처음", "나중");
    await a.getByRole("button", { name: "다음", exact: true }).click();
    await a.getByRole("status").waitFor({ timeout: 15000 });
    const state = await snap(a);
    if (state.profile.life === "나중" && state.packages.includes("pkg-name")) throw new Error("새 프로필만 저장되고 이전 작품이 남음");
    if (state.profile.life !== "처음" || !state.packages.includes("pkg-name")) throw new Error("실패한 저장이 저장소를 중간 상태로 둠 " + JSON.stringify({ name: state.profile.life, packages: state.packages }));
    return "profile and package stayed on the previous life";
  } finally { await close(); }
});

await record(6, "같은 철회를 다시 시도", async () => {
  const row = { hash: "pkg-name", storyId: "MS11", pkg: { hash: "pkg-name", lifeRefs: ["life.name"], records: [] }, boundPhotos: [], boundLife: { name: "처음" } };
  const { a, close } = await pages();
  try {
    await seed(a, { packages: [row] });
    await openGame(a);
    await fail(a, "deletePackages", true);
    await fail(a, "commitProfile", true);
    await replaceName(a, "처음", "나중");
    await a.getByRole("button", { name: "다음", exact: true }).click();
    await a.getByRole("status").waitFor({ timeout: 15000 });
    await fail(a, "deletePackages", false);
    await fail(a, "commitProfile", false);
    const again = a.getByRole("button", { name: "다음", exact: true });
    if (await again.count()) await again.click();
    else await a.getByRole("button", { name: "사진으로", exact: true }).click();
    await a.waitForTimeout(1000);
    const state = await snap(a);
    if (state.packages.includes("pkg-name")) throw new Error("재시도 뒤에도 이전 이름 작품이 남음");
    if (state.profile.life !== "나중") throw new Error("재시도가 새 이름을 저장하지 않음 " + state.profile.life);
    const hashes = Array.isArray(state.profile.retired) ? state.profile.retired : [];
    const listed = String(state.retired ?? "");
    if (!hashes.includes("pkg-name") && !listed.includes("pkg-name")) throw new Error("재시도가 폐기 기록에 해시를 남기지 않음");
    return "retry retired the package and stored the new name";
  } finally { await close(); }
});

await record(7, "폐기 목록과 봉인이 모두 실패", async () => {
  const { a, b, close } = await pages();
  try {
    await seed(a, { photos: [photo], cache: true });
    await assemble(a);
    await a.getByRole("button", { name: "이야기를 시작한다", exact: true }).click();
    await a.locator(".play-shell").waitFor();
    const before = await snap(a);
    const hash = before.packages[0];
    if (!hash || !before.save) throw new Error("재생 가능한 저장이 만들어지지 않음");
    await b.goto(origin);
    await a.evaluate(() => {
      const original = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key === "nowhere.retired.v1") throw new DOMException("injected", "UnknownError");
        return original.call(this, key, value);
      };
    });
    await a.getByRole("button", { name: "멈춤", exact: true }).click();
    await a.getByRole("button", { name: "타이틀로", exact: true }).click();
    await openGame(a);
    await toPhotos(a);
    await photoRow(a, "눈길").getByRole("button", { name: "빼기", exact: true }).click();
    await a.waitForTimeout(1000);
    await b.getByRole("button", { name: "이어하기", exact: true }).click();
    await b.waitForTimeout(1500);
    if (await b.locator(".play-shell").count()) throw new Error("목록 저장이 실패했는데 임베드된 작품이 열림");
    const state = await snap(a);
    const journal = Array.isArray(state.profile.retired) ? state.profile.retired : [];
    if (!journal.includes(hash)) throw new Error("IndexedDB 폐기 기록에 해시가 없음");
    return "resume blocked by the indexed journal";
  } finally { await close(); }
});

await record(8, "이어하기 중 다른 탭이 작품을 삭제", async () => {
  const { a, b, close } = await pages();
  try {
    await seed(a, { photos: [photo], cache: true });
    await assemble(a);
    await a.getByRole("button", { name: "이야기를 시작한다", exact: true }).click();
    await a.locator(".play-shell").waitFor();
    await a.getByRole("button", { name: "멈춤", exact: true }).click();
    await a.getByRole("button", { name: "타이틀로", exact: true }).click();
    await a.reload();
    await openGame(b);
    await toPhotos(b);
    await hold(a, "resumeLoad");
    await a.getByRole("button", { name: "이어하기", exact: true }).click();
    await untilHeld(a, "resumeLoad");
    await photoRow(b, "눈길").getByRole("button", { name: "빼기", exact: true }).click();
    await b.getByRole("status").waitFor({ timeout: 15000 });
    await release(a, "resumeLoad");
    await a.waitForTimeout(1500);
    if (await a.locator(".play-shell").count()) throw new Error("철회된 작품의 이어하기가 재생을 시작함");
    return "resume did not open";
  } finally { await close(); }
});

await record(9, "세이브 작성 중 전체 삭제", async () => {
  const { a, b, close } = await pages();
  try {
    await seed(a, { photos: [photo], cache: true });
    await assemble(a);
    await a.getByRole("button", { name: "이야기를 시작한다", exact: true }).click();
    await a.locator(".play-shell").waitFor();
    await openGame(b);
    await hold(a, "saveProgress");
    const advance = a.getByRole("button", { name: /계속|마치기/ });
    if (await advance.count()) await advance.click();
    else await a.locator(".choices button:enabled").first().click();
    await untilHeld(a, "saveProgress");
    await b.getByRole("button", { name: "이 기기의 기록 지우기", exact: true }).click();
    await b.getByText("지웠습니다.").waitFor({ timeout: 15000 });
    await release(a, "saveProgress");
    await a.waitForTimeout(1000);
    const state = await snap(b);
    if (state.save) throw new Error("전체 삭제 뒤 늦은 저장이 진행 기록을 다시 씀");
    if (state.packages.length || state.photos.length) throw new Error("전체 삭제 뒤 저장소에 작품 또는 사진이 남음");
    return "late save did not restore the record";
  } finally { await close(); }
});

await record(10, "시작 직전 개인정보 철회", async () => {
  const { a, b, close } = await pages();
  try {
    await seed(a, { photos: [photo], cache: true });
    await assemble(a);
    await openGame(b);
    await toPhotos(b);
    await hold(a, "openPrepared");
    await a.getByRole("button", { name: "이야기를 시작한다", exact: true }).click();
    await untilHeld(a, "openPrepared");
    await photoRow(b, "눈길").getByRole("button", { name: "빼기", exact: true }).click();
    await b.getByRole("status").waitFor({ timeout: 15000 });
    await release(a, "openPrepared");
    await a.waitForTimeout(1500);
    if (await a.locator(".play-shell").count()) throw new Error("철회된 준비 작품이 재생을 시작함");
    return "prepared work did not start";
  } finally { await close(); }
});

await record(11, "두 탭이 서로 다른 작품을 동시에 폐기", async () => {
  const packages = ["pkg-a", "pkg-b"].map((hash, index) => ({
    hash, storyId: "MS11",
    pkg: { hash, records: [`photo-${index}`] },
    boundPhotos: [`photo-${index}`],
  }));
  const photos = [{ id: "photo-0", name: "왼쪽" }, { id: "photo-1", name: "오른쪽" }];
  const { a, b, close } = await pages();
  try {
    await seed(a, { photos, packages, cache: true });
    await b.goto(origin);
    await openGame(a); await toPhotos(a);
    await openGame(b); await toPhotos(b);
    await hold(a, "markRetiredWrite");
    await hold(b, "markRetiredWrite");
    await photoRow(a, "왼쪽").getByRole("button", { name: "빼기", exact: true }).click();
    await photoRow(b, "오른쪽").getByRole("button", { name: "빼기", exact: true }).click();
    await untilHeld(a, "markRetiredWrite");
    await untilHeld(b, "markRetiredWrite");
    await release(a, "markRetiredWrite");
    await release(b, "markRetiredWrite");
    await a.waitForTimeout(800);
    const state = await snap(a);
    const journal = Array.isArray(state.profile.retired) ? state.profile.retired : [];
    const listed = String(state.retired ?? "");
    const blocked = hash => journal.includes(hash) || listed.includes(hash);
    if (!blocked("pkg-a") || !blocked("pkg-b")) throw new Error("한쪽 폐기 기록이 사라짐 " + JSON.stringify({ journal, listed }));
    await a.evaluate(() => localStorage.setItem("nowhere.play.v1", JSON.stringify({ kind: "local", entryId: "local:pkg-a", packageHash: "pkg-a", storyId: "MS11" })));
    await a.goto(origin);
    await a.getByRole("button", { name: "이어하기", exact: true }).click();
    await a.waitForTimeout(800);
    if (await a.locator(".play-shell").count()) throw new Error("pkg-a 가 열림");
    await b.evaluate(() => localStorage.setItem("nowhere.play.v1", JSON.stringify({ kind: "local", entryId: "local:pkg-b", packageHash: "pkg-b", storyId: "MS11" })));
    await b.goto(origin);
    await b.getByRole("button", { name: "이어하기", exact: true }).click();
    await b.waitForTimeout(800);
    if (await b.locator(".play-shell").count()) throw new Error("pkg-b 가 열림");
    return "both retirements kept";
  } finally { await close(); }
});

await record(12, "정상 작품의 저장과 이어하기", async () => {
  const { a, close } = await pages();
  try {
    await seed(a, { photos: [photo], cache: true });
    await assemble(a);
    await a.getByRole("button", { name: "이야기를 시작한다", exact: true }).click();
    await a.locator(".play-shell").waitFor();
    await a.waitForFunction(() => localStorage.getItem("nowhere.play.v1") !== null);
    const first = await snap(a);
    if (!first.save) throw new Error("시작 직후 저장이 없음");
    for (let index = 0; index < 3; index++) {
      const choice = a.locator(".choices button:enabled");
      if (await choice.count()) await choice.first().click();
      else await a.getByRole("button", { name: /계속|마치기/ }).click();
      await a.waitForTimeout(500);
    }
    const played = await snap(a);
    await a.reload();
    await a.getByRole("button", { name: "이어하기", exact: true }).click();
    await a.locator(".play-shell").waitFor({ timeout: 15000 });
    const resumed = await snap(a);
    if (!resumed.save || resumed.save === first.save) throw new Error("이어하기 뒤 진행 저장이 유지되지 않음");
    if (played.save !== resumed.save) throw new Error("새로고침이 저장을 바꿈");
    return "save and resume kept the same record";
  } finally { await close(); }
});

writeFileSync(join(out, `${phase}.json`), JSON.stringify({ phase, results }, null, 2));
await context.close();
const failed = results.filter(item => !item.pass);
if (failed.length) {
  console.log(`${phase}: ${results.length - failed.length}/${results.length} passed`);
  process.exit(1);
}
console.log(`${phase}: ${results.length}/${results.length} passed`);
