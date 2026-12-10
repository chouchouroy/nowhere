// NOWHERE-010-B photo requirement, import, and withdrawal checks in a real browser.
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { chromium } from "playwright-core";

const out = fileURLToPath(new URL("../evidence/010b/", import.meta.url));
mkdirSync(out, { recursive: true });
const origin = "http://127.0.0.1:5173/";
const vision = "Xenova/clip-vit-base-patch32:q8:0.1.0";
const edge = process.env.NOWHERE_EDGE_PATH ?? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const jpeg = Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wCEAAkGBxMTEhUTExMWFRUXGBcYGBgYGBgYGBgYGBgYGBgYGBgYHSggGBolHRgYITEhJSkrLi4uFx8zODMtNygtLisBCgoKDg0OGxAQGy0lHyUtLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLf/AABEIAAEAAQMBIgACEQEDEQH/xAAbAAABBQEBAAAAAAAAAAAAAAADAAIEBQYBB//EABQBAQAAAAAAAAAAAAAAAAAAAAD/xAAUAQEAAAAAAAAAAAAAAAAAAAAA/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEQMRAD8A1p/9k=", "base64");
const profileDir = join(tmpdir(), "nowhere-010b-profile-" + process.pid);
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
    consent: { parents: "refused", partner: "refused", children: "refused", separation: "refused" },
    relationships: [],
  };
}

async function pages() {
  const a = await context.newPage();
  const b = await context.newPage();
  return { a, b, close: async () => { await a.close().catch(() => {}); await b.close().catch(() => {}); } };
}
async function hold(page, label) {
  await page.evaluate(label => { window.nowhereVaultTest.hold[label] = true; }, label);
}
async function untilHeld(page, label) {
  await page.waitForFunction(label => (window.nowhereVaultTest?.held?.[label] ?? 0) > 0, label, { timeout: 30000 });
}
async function release(page, label) {
  await page.evaluate(label => {
    const waiting = window.nowhereVaultTest.release[label] ?? [];
    window.nowhereVaultTest.hold[label] = false;
    window.nowhereVaultTest.release[label] = [];
    waiting.forEach(resolve => resolve());
  }, label);
}
async function openGame(page) {
  if (!page.url().startsWith(origin)) await page.goto(origin);
  await page.getByRole("button", { name: "새 게임", exact: true }).click();
  await page.getByLabel("생년월일").waitFor();
}
async function toPhotos(page) {
  await page.getByRole("button", { name: "다음", exact: true }).click();
  await page.getByRole("button", { name: "사진으로", exact: true }).click();
  await page.getByRole("heading", { name: "사진", exact: true }).waitFor();
}
async function seed(page, { photos = [], packages = [], cache = false, save = null, profile = life() } = {}) {
  await page.goto(origin);
  await page.evaluate(async ({ photos, packages, cache, profile, save, jpegBytes, vision }) => {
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
    const blob = new Blob([Uint8Array.from(jpegBytes)], { type: "image/jpeg" });
    await new Promise((resolve, reject) => {
      const tx = db.transaction(["profile", "photos", "packages", "cache"], "readwrite");
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.objectStore("profile").put(1, "epoch");
      tx.objectStore("profile").put(profile, "life");
      for (const photo of photos) {
        tx.objectStore("photos").put({ id: photo.id, blob, meta: photo.meta }, photo.id);
        if (cache) tx.objectStore("cache").put({ placeType: "unspecified", placeLabel: "미분류", explicitTags: [], objects: [], decided: false }, `${photo.id}:${vision}`);
      }
      for (const row of packages) tx.objectStore("packages").put(row, row.hash);
    });
    if (save) localStorage.setItem("nowhere.play.v1", save);
  }, { photos, packages, cache, profile, save, jpegBytes: [...jpeg], vision });
  await page.reload();
}
function datedMeta(name) {
  return { id: "photo-one", name, capturedAt: "2015-01-15", capturedClock: null, timePrecision: "day", dateUncertainty: "exact", dateSource: "user_confirmed" };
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

await record(1, "사진 없이 이야기를 찾지 않음", async () => {
  const page = await context.newPage();
  try {
    await seed(page);
    await openGame(page);
    await toPhotos(page);
    if (await page.getByRole("button", { name: "개발용 샘플" }).count()) throw new Error("개발 샘플이 사진 화면에 있음");
    const button = page.getByRole("button", { name: "이야기를 찾는다", exact: true });
    if (await button.isEnabled()) throw new Error("사진 없이 이야기 찾기가 켜짐");
    return "find story stayed disabled";
  } finally { await page.close(); }
});

await record(2, "열리지 않는 파일만 있으면 시작하지 않음", async () => {
  const page = await context.newPage();
  try {
    await seed(page);
    await openGame(page);
    await toPhotos(page);
    await page.locator("[data-import=files]").setInputFiles({ name: "note.txt", mimeType: "text/plain", buffer: Buffer.from("hello") });
    await page.getByText("열 수 없는 파일").waitFor();
    if (await page.getByRole("button", { name: "이야기를 찾는다", exact: true }).isEnabled()) throw new Error("손상 파일로 이야기가 켜짐");
    return "unsupported file did not start a game";
  } finally { await page.close(); }
});

await record(3, "Takeout 촬영 시각과 파일 수정 시각을 구분", async () => {
  const page = await context.newPage();
  try {
    await seed(page);
    await openGame(page);
    await toPhotos(page);
    const made = async (color) => Buffer.from(await page.evaluate(async fill => {
      const canvas = document.createElement("canvas");
      canvas.width = 12; canvas.height = 12;
      const context = canvas.getContext("2d");
      context.fillStyle = fill;
      context.fillRect(0, 0, 12, 12);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", 0.9));
      return [...new Uint8Array(await blob.arrayBuffer())];
    }, color));
    const door = await made("#864832");
    const plain = await made("#3286a0");
    await page.locator("[data-import=files]").setInputFiles([
      { name: "door.jpg", mimeType: "image/jpeg", buffer: door },
      { name: "door.jpg.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ title: "door.jpg", photoTakenTime: { timestamp: "1450137600" }, creationTime: { timestamp: "1600000000" } })) },
    ]);
    const row = page.locator("li", { hasText: "door.jpg" });
    await row.waitFor();
    const value = await row.getByLabel("촬영 날짜").inputValue();
    if (value !== "2015-12-15") throw new Error("Takeout 촬영일이 반영되지 않음 " + value);
    await page.locator("[data-import=files]").setInputFiles({ name: "plain.jpg", mimeType: "image/jpeg", buffer: plain });
    const plainRow = page.locator("li", { hasText: "plain.jpg" });
    await plainRow.waitFor();
    if (await plainRow.getByLabel("촬영 날짜").inputValue()) throw new Error("파일 수정 시각이 촬영일이 됨");
    return value;
  } finally { await page.close(); }
});

await record(4, "모든 사진을 빼면 작품을 저장하지 않음", async () => {
  const page = await context.newPage();
  try {
    await seed(page, { photos: [{ id: "photo-one", meta: datedMeta("눈길") }], cache: true });
    await openGame(page);
    await toPhotos(page);
    await page.getByRole("button", { name: "이야기를 찾는다", exact: true }).click();
    await page.getByRole("heading", { name: "확인할 장면", exact: true }).waitFor();
    await page.getByRole("button", { name: "이 장면은 쓰지 않기", exact: true }).click();
    await page.getByRole("button", { name: "이 확인으로 이야기를 고른다", exact: true }).click();
    await page.getByText("빼 두었습니다").waitFor();
    if (await page.getByRole("button", { name: "이야기를 시작한다", exact: true }).count()) throw new Error("제외된 사진으로 시작 버튼이 생김");
    return "excluded photos did not start";
  } finally { await page.close(); }
});

await record(5, "세이브만 남은 작품과 사진 없는 패키지를 열지 않음", async () => {
  const page = await context.newPage();
  try {
    const save = JSON.stringify({ kind: "local", entryId: "local:missing", packageHash: "missing", storyId: "MS11" });
    await seed(page, { save });
    await page.goto(origin);
    await page.getByRole("button", { name: "이어하기", exact: true }).click();
    await page.getByText("함께 남아 있지").waitFor();
    if (await page.locator(".play-shell").count()) throw new Error("없는 패키지가 재생됨");
    const row = { hash: "pkg-empty", storyId: "MS11", pkg: { hash: "pkg-empty", records: ["gone"] }, boundPhotos: ["gone"] };
    await seed(page, { packages: [row], save: JSON.stringify({ kind: "local", entryId: "local:pkg-empty", packageHash: "pkg-empty", storyId: "MS11" }) });
    await page.goto(origin);
    await page.getByRole("button", { name: "이어하기", exact: true }).click();
    await page.getByText("함께 남아 있지").waitFor();
    if (await page.locator(".play-shell").count()) throw new Error("사진 없는 패키지가 재생됨");
    return "local save alone did not restore a work";
  } finally { await page.close(); }
});

await record(6, "전체 삭제 뒤 오래된 세이브로 시작하지 않음", async () => {
  const page = await context.newPage();
  try {
    const row = { hash: "pkg-one", storyId: "MS11", pkg: { hash: "pkg-one", records: ["photo-one"] }, boundPhotos: ["photo-one"] };
    const save = JSON.stringify({ kind: "local", entryId: "local:pkg-one", packageHash: "pkg-one", storyId: "MS11" });
    await seed(page, { photos: [{ id: "photo-one", meta: datedMeta("눈길") }], packages: [row], save });
    await openGame(page);
    await page.getByRole("button", { name: "이 기기의 기록 지우기", exact: true }).click();
    await page.getByText("지웠습니다.").waitFor();
    await page.evaluate(value => localStorage.setItem("nowhere.play.v1", value), save);
    await page.goto(origin);
    await page.getByRole("button", { name: "이어하기", exact: true }).click();
    await page.getByText("함께 남아 있지").waitFor();
    if (await page.locator(".play-shell").count()) throw new Error("삭제 후 세이브가 작품을 되살림");
    return "erased package stayed closed";
  } finally { await page.close(); }
});

await record(7, "가져오기 취소와 다른 탭의 삭제가 사진을 남기지 않음", async () => {
  const { a, b, close } = await pages();
  try {
    await seed(a);
    await openGame(a);
    await toPhotos(a);
    await hold(a, "inspectPhoto");
    await a.locator("[data-import=files]").setInputFiles({ name: "late.jpg", mimeType: "image/jpeg", buffer: jpeg });
    await untilHeld(a, "inspectPhoto");
    await a.getByRole("button", { name: "취소", exact: true }).click();
    await release(a, "inspectPhoto");
    await a.waitForTimeout(400);
    if (await a.getByText("late.jpg").count()) throw new Error("취소한 사진이 목록에 남음");
    await hold(a, "inspectPhoto");
    const again = a.locator("[data-import=files]").setInputFiles({ name: "race.jpg", mimeType: "image/jpeg", buffer: jpeg });
    await untilHeld(a, "inspectPhoto");
    await openGame(b);
    await b.getByRole("button", { name: "이 기기의 기록 지우기", exact: true }).click();
    await b.getByText("지웠습니다.").waitFor();
    await release(a, "inspectPhoto");
    await again.catch(() => {});
    await a.waitForTimeout(500);
    const photos = await a.evaluate(() => new Promise(resolve => {
      const request = indexedDB.open("nowhere.vault.v1");
      request.onsuccess = () => {
        const tx = request.result.transaction("photos", "readonly");
        const keys = tx.objectStore("photos").getAllKeys();
        keys.onsuccess = () => resolve(keys.result.map(String));
      };
    }));
    if (photos.length) throw new Error("삭제 중 가져온 사진이 저장됨 " + photos.join(","));
    if (await a.getByText("race.jpg").count()) throw new Error("다른 탭이 지운 뒤 사진이 화면에 남음");
    return "cancel and erase dropped the import";
  } finally { await close(); }
});

await record(8, "날짜 없는 사진 한 장과 주제 거부로도 사진 관문을 통과", async () => {
  const page = await context.newPage();
  try {
    const meta = { id: "photo-one", name: "창", capturedAt: null, capturedClock: null, timePrecision: "missing", dateUncertainty: "missing", dateSource: "missing" };
    await seed(page, { photos: [{ id: "photo-one", meta }], cache: true });
    await openGame(page);
    await toPhotos(page);
    const find = page.getByRole("button", { name: "이야기를 찾는다", exact: true });
    if (!await find.isEnabled()) throw new Error("날짜 없는 사진에서 이야기 찾기가 꺼짐");
    await find.click();
    await page.getByRole("heading", { name: "확인할 장면", exact: true }).waitFor();
    await page.getByRole("button", { name: "이 확인으로 이야기를 고른다", exact: true }).click();
    await page.waitForFunction(() => {
      const heading = document.querySelector("h1")?.textContent ?? "";
      return heading !== "확인할 장면" && heading !== "사진";
    }, null, { timeout: 30000 });
    const heading = await page.locator("h1").innerText();
    if (heading.includes("사진 한 장")) throw new Error("날짜 없는 사진을 없는 사진으로 봄");
    const body = await page.locator(".foyer-inner").innerText();
    if (body.includes("빼 두었습니다") || body.includes("사진 파일 없이")) throw new Error("맞는 작품 없음과 사진 부재를 섞음 " + heading);
    return heading;
  } finally { await page.close(); }
});

await record(9, "폴더와 앨범과 Google Photos를 구분해서 안내", async () => {
  const page = await context.newPage();
  try {
    await seed(page);
    await openGame(page);
    await toPhotos(page);
    const text = await page.locator(".foyer-inner").innerText();
    if (!text.includes("폴더를 고르면 하위 폴더까지")) throw new Error("데스크톱 폴더 안내가 없음");
    if (!text.includes("앨범 전체를 항상 가져오지는 않습니다")) throw new Error("앨범 전체 지원처럼 읽힘");
    if (!text.includes("Google Photos 직접 연결은 켜 두지 않았습니다")) throw new Error("Google Photos 상태가 없음");
    if (await page.getByRole("button", { name: "개발용 샘플" }).count()) throw new Error("개발 샘플이 일반 흐름에 있음");
    if (!await page.getByRole("button", { name: "폴더 더하기", exact: true }).count()) throw new Error("폴더 추가가 없음");
    return "desktop guidance matched the supported inputs";
  } finally { await page.close(); }
});

await record(10, "대량 읽기 시간", async () => {
  const page = await context.newPage();
  try {
    await page.goto(origin);
    const bench = await page.evaluate(async jpegBytes => {
      const { inspectFile, chooseRepresentatives } = await import("/src/import-bench.ts");
      const counts = [10, 100, 500, 1000, 5000];
      const rows = [];
      for (const count of counts) {
        let maxGap = 0;
        let last = performance.now();
        const timer = setInterval(() => {
          const now = performance.now();
          maxGap = Math.max(maxGap, now - last);
          last = now;
        }, 50);
        const started = performance.now();
        const drafts = [];
        let failed = 0;
        const canvas = document.createElement("canvas");
        canvas.width = 16;
        canvas.height = 16;
        const context = canvas.getContext("2d");
        for (let index = 0; index < count; index += 1) {
          const tone = index + 1;
          context.fillStyle = `rgb(${tone & 255}, ${(tone >> 8) & 255}, ${(tone * 13) & 255})`;
          context.fillRect(0, 0, 8, 16);
          context.fillStyle = `rgb(${(tone * 17) & 255}, ${(tone * 19) & 255}, ${(tone >> 4) & 255})`;
          context.fillRect(8, 0, 8, 16);
          const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", 0.8));
          const file = new File([blob], `p${index}.jpg`, { type: "image/jpeg", lastModified: 1450137600000 });
          const draft = await inspectFile(file, "1990-01-01", "2026-12-10");
          if (draft.status !== "ready") failed += 1;
          drafts.push({ id: draft.id, hash: draft.hash, phash: draft.phash, sharpness: draft.sharpness, bytes: draft.blob?.size ?? 0 });
        }
        clearInterval(timer);
        const inspected = performance.now() - started;
        const selectStarted = performance.now();
        const selected = chooseRepresentatives(drafts);
        const unique = new Set(drafts.map(item => item.id)).size;
        const stored = drafts.reduce((sum, item) => sum + item.bytes, 0);
        rows.push({
          count, inspectedMs: Math.round(inspected), selectMs: Math.round(performance.now() - selectStarted),
          representatives: selected.analyzed.length, unique, failed, storedBytes: stored, maxGapMs: Math.round(maxGap),
          heap: performance.memory ? performance.memory.usedJSHeapSize : null,
        });
      }
      return rows;
    }, [...jpeg]);
    writeFileSync(join(out, "bench.json"), JSON.stringify(bench, null, 2));
    if (bench.some(row => row.failed)) throw new Error("일부 파일이 열리지 않음 " + JSON.stringify(bench));
    if (bench.find(row => row.count === 5000).unique < 5000) throw new Error("서로 다른 파일이 한 장으로 접힘");
    return JSON.stringify(bench);
  } finally { await page.close(); }
});

writeFileSync(join(out, "results.json"), JSON.stringify(results, null, 2));
await context.close();
const failed = results.filter(item => !item.pass);
console.log(`010b: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
