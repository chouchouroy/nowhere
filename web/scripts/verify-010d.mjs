// NOWHERE-010-D. A photo exclusion must not revive an older life at a newer epoch.
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";

const origin = "http://127.0.0.1:5173/";
const edge = process.env.NOWHERE_EDGE_PATH ?? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const context = await chromium.launchPersistentContext(join(tmpdir(), `nowhere-010d-privacy-${process.pid}`), {
  executablePath: edge,
  headless: true,
  viewport: { width: 1280, height: 800 },
});
const results = [];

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

async function seed(page) {
  await page.goto(origin);
  await page.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase("nowhere.vault.v1");
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  }));
  await page.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open("nowhere.vault.v1", 1);
    request.onupgradeneeded = () => {
      for (const name of ["profile", "photos", "packages", "cache"]) {
        if (!request.result.objectStoreNames.contains(name)) request.result.createObjectStore(name);
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction(["profile", "packages"], "readwrite");
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.objectStore("profile").put(1, "epoch");
      tx.objectStore("profile").put([], "retired");
      tx.objectStore("profile").put({ name: "first" }, "life");
      tx.objectStore("packages").put({ hash: "pkg-a", boundPhotos: ["photo-a"], pkg: { hash: "pkg-a", records: ["photo-a"] } }, "pkg-a");
    };
    request.onerror = () => reject(request.error);
  }));
}

async function snapshot(page) {
  return page.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open("nowhere.vault.v1");
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction(["profile", "packages"], "readonly");
      const epoch = tx.objectStore("profile").get("epoch");
      const life = tx.objectStore("profile").get("life");
      const packages = tx.objectStore("packages").getAll();
      tx.oncomplete = () => resolve({ epoch: epoch.result, name: life.result?.name, packages: packages.result.map(item => item.hash) });
      tx.onerror = () => reject(tx.error);
    };
    request.onerror = () => reject(request.error);
  }));
}

await record(1, "다른 탭이 epoch를 올린 뒤에는 옛 기준으로 사진을 빼지 않음", async () => {
  const page = await context.newPage();
  const other = await context.newPage();
  await seed(page);
  await other.goto(origin);
  await page.evaluate(() => {
    window.nowhereVaultTest = {
      hold: {},
      release: {},
      held: {},
      before(label) {
        if (!window.nowhereVaultTest.hold[label]) return;
        window.nowhereVaultTest.held[label] = true;
        return new Promise(resolve => { window.nowhereVaultTest.release[label] = resolve; });
      },
    };
    window.nowhereVaultTest.hold.retireBoundPhoto = true;
  });
  const pending = page.evaluate(async () => {
    const { excludePhoto } = await import("/src/privacy.ts");
    return excludePhoto("photo-a", 1);
  });
  await page.waitForFunction(() => window.nowhereVaultTest.held.retireBoundPhoto === true);
  await other.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open("nowhere.vault.v1");
    request.onsuccess = () => {
      const tx = request.result.transaction("profile", "readwrite");
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.objectStore("profile").put(9, "epoch");
      tx.objectStore("profile").put({ name: "erased" }, "life");
    };
  }));
  await page.evaluate(() => {
    window.nowhereVaultTest.hold.retireBoundPhoto = false;
    window.nowhereVaultTest.release.retireBoundPhoto?.();
  });
  const removed = await pending;
  const state = await snapshot(page);
  await page.close();
  await other.close();
  if (removed.ok) throw new Error("옛 epoch로 삭제가 진행됨 " + JSON.stringify(removed));
  if (removed.reason !== "stale") throw new Error("실패가 stale이 아님 " + JSON.stringify(removed));
  if (state.epoch !== 9 || state.name !== "erased" || !state.packages.includes("pkg-a")) throw new Error("다른 탭의 기록이 덮임 " + JSON.stringify(state));
  return `epoch ${state.epoch} name ${state.name}`;
});

await record(2, "배제 뒤에 다른 탭이 epoch를 올리면 옛 life는 그 epoch에 저장되지 않음", async () => {
  const page = await context.newPage();
  const other = await context.newPage();
  await seed(page);
  await other.goto(origin);
  const removed = await page.evaluate(async () => {
    const { excludePhoto } = await import("/src/privacy.ts");
    return excludePhoto("photo-a", 1);
  });
  if (!removed.ok || removed.epoch !== 2) throw new Error("배제 epoch " + JSON.stringify(removed));
  await other.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open("nowhere.vault.v1");
    request.onsuccess = () => {
      const tx = request.result.transaction("profile", "readwrite");
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.objectStore("profile").put(9, "epoch");
      tx.objectStore("profile").put({ name: "erased" }, "life");
    };
  }));
  const saved = await page.evaluate(async () => {
    const { commitProfile } = await import("/src/vault.ts");
    return commitProfile(2, () => ({ life: { name: "old" }, retire: [] }));
  });
  const state = await snapshot(page);
  await page.close();
  await other.close();
  if (saved.ok) throw new Error("옛 life가 저장됨");
  if (saved.reason !== "stale") throw new Error("저장 실패가 stale이 아님 " + JSON.stringify(saved));
  if (state.name !== "erased" || state.epoch !== 9) throw new Error("삭제된 기록이 되살아남 " + JSON.stringify(state));
  return `kept ${state.name} at ${state.epoch}`;
});

await context.close();
const failed = results.filter(item => !item.pass);
if (failed.length) {
  console.log(JSON.stringify(failed, null, 2));
  process.exit(1);
}
console.log(`010-D privacy ${results.length}/${results.length}`);
