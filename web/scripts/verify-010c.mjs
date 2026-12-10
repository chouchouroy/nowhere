// NOWHERE-010-C exclusion withdrawal and large-file import checks. Desktop Edge only.
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { chromium } from "playwright-core";

const out = fileURLToPath(new URL("../evidence/010c/", import.meta.url));
mkdirSync(out, { recursive: true });
const origin = "http://127.0.0.1:5173/";
const edge = process.env.NOWHERE_EDGE_PATH ?? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const jpeg = Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wCEAAkGBxMTEhUTExMWFRUXGBcYGBgYGBgYGBgYGBgYGBgYGBgYHSggGBolHRgYITEhJSkrLi4uFx8zODMtNygtLisBCgoKDg0OGxAQGy0lHyUtLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLf/AABEIAAEAAQMBIgACEQEDEQH/xAAbAAABBQEBAAAAAAAAAAAAAAADAAIEBQYBB//EABQBAQAAAAAAAAAAAAAAAAAAAAD/xAAUAQEAAAAAAAAAAAAAAAAAAAAA/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEQMRAD8A1p/9k=", "base64");
const profileDir = join(tmpdir(), "nowhere-010c-profile-" + process.pid);
const context = await chromium.launchPersistentContext(profileDir, { executablePath: edge, headless: true, viewport: { width: 1280, height: 900 } });
const results = [];

function life() {
  return {
    id: "local-user", birthDate: "1990-05-02", name: "처음", honorific: null, address: null,
    marriage: { state: "not_provided", year: null, name: null },
    children: { state: "not_provided", people: [] },
    places: [], jobs: [], interests: [],
    declined: { honorific: false, marriage: false, children: false, places: false, jobs: false, interests: false },
    consent: { parents: "refused", partner: "refused", children: "refused", separation: "refused" },
    relationships: [],
  };
}
function meta(id, name) {
  return { id, name, capturedAt: "2015-01-15", capturedClock: null, timePrecision: "day", dateUncertainty: "exact", dateSource: "user_confirmed", edit: { excluded: false } };
}

async function seed(page, { photos, packages, save }) {
  await page.goto(origin);
  await page.evaluate(async ({ photos, packages, save, jpegBytes, profile }) => {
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
      tx.objectStore("profile").put([], "retired");
      tx.objectStore("profile").put(profile, "life");
      for (const photo of photos) tx.objectStore("photos").put({ id: photo.id, blob, meta: photo.meta }, photo.id);
      for (const row of packages) tx.objectStore("packages").put(row, row.hash);
    });
    if (save) localStorage.setItem("nowhere.play.v1", save);
  }, { photos, packages, save, jpegBytes: [...jpeg], profile: life() });
  await page.reload();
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

await record(1, "묶인 사진을 빼면 기존 세이브가 이어지지 않음", async () => {
  const page = await context.newPage();
  try {
    const both = { hash: "pkg-both", storyId: "MS11", pkg: { hash: "pkg-both", records: ["photo-a", "photo-b"] }, boundPhotos: ["photo-a", "photo-b"] };
    const onlyB = { hash: "pkg-b", storyId: "MS11", pkg: { hash: "pkg-b", records: ["photo-b"] }, boundPhotos: ["photo-b"] };
    const save = JSON.stringify({ kind: "local", entryId: "local:pkg-both", packageHash: "pkg-both", storyId: "MS11" });
    await seed(page, {
      photos: [{ id: "photo-a", meta: meta("photo-a", "가") }, { id: "photo-b", meta: meta("photo-b", "나") }],
      packages: [both, onlyB],
      save,
    });
    const gates = await page.evaluate(async () => {
      const [{ excludePhoto, packageGate }] = await Promise.all([import("/src/privacy.ts")]);
      const db = await new Promise((resolve, reject) => {
        const request = indexedDB.open("nowhere.vault.v1");
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      await new Promise((resolve, reject) => {
        const tx = db.transaction("photos", "readwrite");
        const get = tx.objectStore("photos").get("photo-a");
        get.onsuccess = () => {
          const row = get.result;
          row.meta.edit.excluded = true;
          tx.objectStore("photos").put(row, "photo-a");
        };
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      const removed = await excludePhoto("photo-a");
      return {
        removed: removed.retired,
        both: await packageGate("pkg-both"),
        onlyB: await packageGate("pkg-b"),
      };
    });
    if (!gates.removed.includes("pkg-both")) throw new Error("묶인 작품이 폐기되지 않음 " + JSON.stringify(gates));
    if (gates.removed.includes("pkg-b")) throw new Error("다른 사진의 작품까지 폐기됨");
    if (gates.both !== "retired") throw new Error("폐기 뒤 관문이 retired가 아님 " + gates.both);
    if (gates.onlyB !== "ok") throw new Error("남은 사진의 작품이 열리지 않음 " + gates.onlyB);
    await page.goto(origin);
    await page.getByRole("button", { name: "이어하기", exact: true }).click();
    await page.getByText("지운 정보가 들어간 작품").waitFor();
    if (await page.locator(".play-shell").count()) throw new Error("제외한 사진의 작품이 재생됨");
    const again = await page.evaluate(async () => {
      const db = await new Promise((resolve, reject) => {
        const request = indexedDB.open("nowhere.vault.v1");
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      await new Promise((resolve, reject) => {
        const tx = db.transaction("photos", "readwrite");
        const get = tx.objectStore("photos").get("photo-a");
        get.onsuccess = () => {
          const row = get.result;
          row.meta.edit.excluded = false;
          tx.objectStore("photos").put(row, "photo-a");
        };
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      const { packageGate } = await import("/src/privacy.ts");
      return { old: await packageGate("pkg-both"), kept: await packageGate("pkg-b") };
    });
    if (again.old !== "retired") throw new Error("다시 넣은 사진이 옛 작품을 되살림 " + again.old);
    if (again.kept !== "ok") throw new Error("남겨 둔 작품이 다시 넣기 뒤 막힘");
    return "excluded photo retired its package only";
  } finally { await page.close(); }
});

await record(2, "다른 탭이 뺀 사진의 작품은 오래된 화면에서 시작하지 않음", async () => {
  const a = await context.newPage();
  const b = await context.newPage();
  try {
    const row = { hash: "pkg-tab", storyId: "MS11", pkg: { hash: "pkg-tab", records: ["photo-a"] }, boundPhotos: ["photo-a"] };
    await seed(a, { photos: [{ id: "photo-a", meta: meta("photo-a", "가") }], packages: [row], save: JSON.stringify({ kind: "local", entryId: "local:pkg-tab", packageHash: "pkg-tab", storyId: "MS11" }) });
    await b.goto(origin);
    await b.evaluate(async () => {
      const db = await new Promise((resolve, reject) => {
        const request = indexedDB.open("nowhere.vault.v1");
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      await new Promise((resolve, reject) => {
        const tx = db.transaction("photos", "readwrite");
        const get = tx.objectStore("photos").get("photo-a");
        get.onsuccess = () => {
          const row = get.result;
          row.meta.edit.excluded = true;
          tx.objectStore("photos").put(row, "photo-a");
        };
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      const { excludePhoto } = await import("/src/privacy.ts");
      await excludePhoto("photo-a");
    });
    await a.goto(origin);
    await a.getByRole("button", { name: "이어하기", exact: true }).click();
    await a.getByText("지운 정보가 들어간 작품").waitFor();
    if (await a.locator(".play-shell").count()) throw new Error("다른 탭이 뺀 작품이 재생됨");
    return "other tab exclusion blocked the old save";
  } finally {
    await a.close();
    await b.close();
  }
});

await record(3, "HEIC는 지원되는 형식처럼 열리지 않음", async () => {
  const page = await context.newPage();
  try {
    await seed(page, { photos: [], packages: [], save: null });
    await page.getByRole("button", { name: "새 게임", exact: true }).click();
    await page.getByRole("button", { name: "다음", exact: true }).click();
    await page.getByRole("button", { name: "사진으로", exact: true }).click();
    await page.locator("[data-import=files]").setInputFiles({ name: "roll.heic", mimeType: "image/heic", buffer: Buffer.from("not-a-photo") });
    await page.getByText("HEIC와 HEIF").waitFor();
    if (await page.getByRole("button", { name: "이야기를 찾는다", exact: true }).isEnabled()) throw new Error("HEIC만으로 이야기 찾기가 켜짐");
    return "heic stayed out of the start path";
  } finally { await page.close(); }
});

await record(4, "12MP급 합성 JPEG의 표시용 변환", async () => {
  const page = await context.newPage();
  try {
    await page.goto(origin);
    const bench = await page.evaluate(async () => {
      const { inspectFile } = await import("/src/import-bench.ts");
      const rows = [];
      for (const count of [1, 4]) {
        const started = performance.now();
        let original = 0;
        let stored = 0;
        let failed = 0;
        let width = 0;
        for (let index = 0; index < count; index += 1) {
          const canvas = document.createElement("canvas");
          canvas.width = 4000;
          canvas.height = 3000;
          const context = canvas.getContext("2d");
          context.fillStyle = `rgb(${40 + index * 30}, 90, 140)`;
          context.fillRect(0, 0, 4000, 3000);
          context.fillStyle = "#f4efe6";
          context.fillRect(200 + index * 80, 400, 900, 600);
          const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", 0.85));
          original += blob.size;
          const file = new File([blob], `frame-${count}-${index}.jpg`, { type: "image/jpeg" });
          const draft = await inspectFile(file, "1990-01-01", "2026-12-10");
          if (draft.status !== "ready") failed += 1;
          stored += draft.blob?.size ?? 0;
          width = draft.width ?? width;
          canvas.width = 1;
          canvas.height = 1;
        }
        rows.push({
          count, ms: Math.round(performance.now() - started), failed, originalBytes: original, storedBytes: stored,
          width, heap: performance.memory ? performance.memory.usedJSHeapSize : null,
        });
      }
      return rows;
    });
    writeFileSync(join(out, "large.json"), JSON.stringify(bench, null, 2));
    if (bench.some(row => row.failed || row.width !== 4000 || !row.storedBytes)) throw new Error("12MP 파일이 원본 크기로 열리지 않음 " + JSON.stringify(bench));
    return JSON.stringify(bench);
  } finally { await page.close(); }
});

writeFileSync(join(out, "results.json"), JSON.stringify(results, null, 2));
await context.close();
const failed = results.filter(item => !item.pass);
console.log(`010c: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
