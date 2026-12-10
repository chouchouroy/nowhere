// NOWHERE-010-C-B. A normal new game does not call an image model.
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { chromium } from "playwright-core";

const out = fileURLToPath(new URL("../evidence/010cb/", import.meta.url));
mkdirSync(out, { recursive: true });
const origin = "http://127.0.0.1:5173/";
const edge = process.env.NOWHERE_EDGE_PATH ?? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const profileDir = join(tmpdir(), "nowhere-010cb-profile-" + process.pid);
const context = await chromium.launchPersistentContext(profileDir, { executablePath: edge, headless: true, viewport: { width: 1280, height: 900 } });
const results = [];

function watch(page) {
  const hits = [];
  page.on("request", request => {
    const url = request.url();
    if (/huggingface|hf\.co|xenova|\.onnx|wasm/i.test(url) && !url.startsWith(origin)) hits.push(url);
  });
  return hits;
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

async function birthAndPhotos(page) {
  await page.goto(origin);
  await page.evaluate(() => new Promise(resolve => {
    const request = indexedDB.deleteDatabase("nowhere.vault.v1");
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
    request.onblocked = () => resolve();
  }));
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByRole("button", { name: "새 게임", exact: true }).click();
  await page.getByLabel("생년월일").fill("1990-05-02");
  await page.getByRole("button", { name: "다음", exact: true }).click();
  await page.getByRole("button", { name: "건너뛰기", exact: true }).click();
  await page.getByRole("heading", { name: "사진", exact: true }).waitFor();
}

async function addPhotos(page, count) {
  await page.evaluate(async count => {
    const input = document.querySelector("[data-import=files]");
    const list = new DataTransfer();
    for (let index = 0; index < count; index++) {
      const canvas = document.createElement("canvas");
      canvas.width = 32;
      canvas.height = 32;
      const context = canvas.getContext("2d");
      context.fillStyle = `rgb(${index % 255}, ${(index * 17) % 255}, ${(index * 29) % 255})`;
      context.fillRect(0, 0, 32, 32);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", 0.85));
      list.items.add(new File([blob], `frame-${index}.jpg`, { type: "image/jpeg" }));
    }
    input.files = list.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }, count);
  await page.getByText(new RegExp(`${count}장`)).first().waitFor({ timeout: 60000 });
}

await record(1, "사진 없이 이야기를 찾지 않음", async () => {
  const page = await context.newPage();
  try {
    await birthAndPhotos(page);
    if (await page.getByRole("button", { name: "이야기를 찾는다", exact: true }).isEnabled()) throw new Error("사진 없이 버튼이 켜짐");
    if (await page.getByRole("button", { name: "확인 없이 이야기를 고른다", exact: true }).isEnabled()) throw new Error("사진 없이 건너뛰기가 켜짐");
    return "both actions stayed off";
  } finally { await page.close(); }
});

await record(2, "새 게임은 모델을 받지 않고 사진이 장면에 닿음", async () => {
  const page = await context.newPage();
  const hits = watch(page);
  try {
    const started = Date.now();
    await birthAndPhotos(page);
    await addPhotos(page, 1);
    await page.getByRole("button", { name: "이야기를 찾는다", exact: true }).click();
    await page.getByRole("heading", { name: "확인할 장면", exact: true }).waitFor();
    const rows = await page.locator(".review-row").count();
    if (rows !== 1) throw new Error("사진 1장의 검토 수가 " + rows);
    const body = await page.locator(".foyer-inner").innerText();
    if (body.includes("모델의 추정") || body.includes("분석을 완료") || body.includes("분석이 완료")) throw new Error("모델 완료 문구가 있음");
    if (!body.includes("장소는 비어 있습니다")) throw new Error("빈 장소 안내가 없음");
    await page.screenshot({ path: join(out, "review.png") });
    await page.getByRole("button", { name: "적지 않고 이야기를 고른다", exact: true }).click();
    await page.waitForFunction(() => {
      const heading = document.querySelector("h1")?.textContent ?? "";
      return heading !== "확인할 장면" && heading !== "사진";
    });
    const meter = await page.locator("[data-screen=profile]").evaluate(node => ({
      calls: node.getAttribute("data-model-calls"),
      questions: node.getAttribute("data-questions"),
      confirmed: node.getAttribute("data-confirmed"),
      clicks: node.getAttribute("data-clicks"),
      elapsed: node.getAttribute("data-elapsed"),
    }));
    if (meter.calls !== "0") throw new Error("인식 호출 " + meter.calls);
    if (meter.questions !== "0") throw new Error("건너뛰었는데 질문이 " + meter.questions);
    if (meter.confirmed !== "0") throw new Error("확인하지 않은 장소가 사실로 남음 " + meter.confirmed);
    if (hits.length) throw new Error("모델 요청 " + hits.join(" "));
    await page.getByRole("button", { name: "사진으로 돌아간다", exact: true }).click();
    await page.context().setOffline(true);
    await page.getByRole("button", { name: "확인 없이 이야기를 고른다", exact: true }).click();
    await page.waitForFunction(() => {
      const heading = document.querySelector("h1")?.textContent ?? "";
      return heading && heading !== "사진";
    });
    await page.context().setOffline(false);
    if (hits.length) throw new Error("오프라인 재추천 중 모델 요청 " + hits.join(" "));
    const start = page.getByRole("button", { name: "이야기를 시작한다", exact: true });
    if (!await start.count()) {
      await page.screenshot({ path: join(out, "result.png") });
      throw new Error("맞는 작품이 없어 사진이 장면에 닿지 않음");
    }
    await page.screenshot({ path: join(out, "result.png") });
    await start.click();
    const confirm = page.getByRole("button", { name: "새 게임 시작", exact: true });
    if (await confirm.count()) await confirm.click();
    await page.locator(".play-shell").waitFor();
    let src = null;
    for (let step = 0; step < 80 && !src; step++) {
      if (await page.locator(".photo-reveal").count()) {
        const image = page.locator(".photo-reveal img");
        await image.waitFor();
        src = await image.getAttribute("src");
        break;
      }
      const finale = page.getByRole("button", { name: "엔딩으로", exact: true });
      if (await finale.count()) { await finale.click(); await page.locator("button.continue, .memory-card").first().waitFor({ timeout: 8000 }); continue; }
      const chapter = page.locator(".chapter-node:enabled").first();
      if (await chapter.count()) {
        await chapter.click();
        await page.locator("button.continue, .choices button").first().waitFor({ timeout: 5000 }).catch(() => {});
        continue;
      }
      const choice = page.locator(".choices button:enabled").first();
      if (await choice.count()) {
        await choice.click();
        await page.locator("button.continue, .chapter-node, .ended").first().waitFor({ timeout: 8000 });
        continue;
      }
      const next = page.locator("button.continue");
      if (await next.count()) {
        const before = await page.locator(".reading").innerText();
        await next.click();
        await page.waitForFunction(text => (document.querySelector(".reading, .timeline, .ended")?.textContent ?? "") !== text, before, { timeout: 4000 }).catch(() => {});
        continue;
      }
      break;
    }
    if (!src) throw new Error("재생 화면에 사진이 없음 " + (await page.locator(".play-shell").innerText()).slice(0, 240));
    if (!src.startsWith("blob:")) throw new Error("가져온 사진이 장면에 없음 " + src);
    const visual = await page.evaluate(() => {
      const pkg = JSON.parse(localStorage.getItem("nowhere.play.v1"))?.pkg;
      return pkg?.frame.finale.flatMap(beat => beat.blocks)
        .flatMap(block => block.credits?.entries ?? [])
        .find(entry => pkg.records.includes(entry.photoRef))?.visual;
    });
    if (visual !== "확인되지 않은 장면") throw new Error("확인하지 않은 사진이 특정 장소로 저장됨 " + visual);
    const reveal = await page.locator(".photo-reveal").innerText();
    if (/미분류|확인되지 않은 장면/.test(reveal)) throw new Error("사진 공개에 내부 분류가 표시됨");
    await page.screenshot({ path: join(out, "play.png") });
    return `offline re-recommend ok, ${Date.now() - started}ms, questions ${meter.questions}, clicks ${meter.clicks}, elapsed ${meter.elapsed}`;
  } finally {
    await page.context().setOffline(false);
    await page.close();
  }
});

await record(3, "대표 확인은 기본 3장이고 더 볼 수 있음", async () => {
  const page = await context.newPage();
  const hits = watch(page);
  try {
    await birthAndPhotos(page);
    await addPhotos(page, 8);
    await page.getByRole("button", { name: "이야기를 찾는다", exact: true }).click();
    await page.getByRole("heading", { name: "확인할 장면", exact: true }).waitFor();
    const first = await page.locator(".review-row").count();
    if (first !== 3) throw new Error("기본 확인이 3장이 아님 " + first);
    const asked = await page.locator("[data-screen=profile]").getAttribute("data-questions");
    if (asked !== "3") throw new Error("질문 수가 " + asked);
    await page.getByRole("button", { name: "대표 사진을 더 본다", exact: true }).click();
    const more = await page.locator(".review-row").count();
    if (more <= 3) throw new Error("더 보기가 늘지 않음 " + more);
    if (hits.length) throw new Error("모델 요청 " + hits[0]);
    return `shown ${first} then ${more}`;
  } finally { await page.close(); }
});

await record(4, "예전 모델 추정과 캐시와 옛 패키지를 새 사실로 쓰지 않음", async () => {
  const page = await context.newPage();
  const hits = watch(page);
  try {
    await page.goto(origin);
    await page.evaluate(async () => {
      await new Promise(resolve => {
        const request = indexedDB.deleteDatabase("nowhere.vault.v1");
        request.onsuccess = () => resolve();
        request.onerror = () => resolve();
        request.onblocked = () => resolve();
      });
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
      const canvas = document.createElement("canvas");
      canvas.width = 16;
      canvas.height = 16;
      canvas.getContext("2d").fillRect(0, 0, 16, 16);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", 0.8));
      await new Promise((resolve, reject) => {
        const tx = db.transaction(["profile", "photos", "packages", "cache"], "readwrite");
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.objectStore("profile").put(1, "epoch");
        tx.objectStore("profile").put([], "retired");
        tx.objectStore("profile").put({
          id: "local-user", birthDate: "1990-05-02", name: "처음", honorific: null, address: null,
          marriage: { state: "not_provided", year: null, name: null },
          children: { state: "not_provided", people: [] },
          places: [], jobs: [], interests: [],
          declined: {}, consent: { parents: "refused", partner: "refused", children: "refused", separation: "refused" },
          relationships: [],
        }, "life");
        tx.objectStore("photos").put({
          id: "old-photo", blob,
          meta: {
            id: "old-photo", name: "옛사진.jpg", capturedAt: "2015-06-01", capturedClock: null, timePrecision: "day",
            dateUncertainty: "exact", dateSource: "photo_metadata",
            edit: {
              placeType: "cafe", placeLabel: "카페", placeSource: "model_estimate", decided: true,
              tags: [{ tag: "meal", source: "model_estimate" }], objects: [{ value: "컵", source: "model_estimate" }],
              note: "창가에 앉았다", excluded: false, dismissedTags: ["rain"], dismissedObjects: [],
            },
          },
        }, "old-photo");
        tx.objectStore("cache").put({ placeType: "cafe" }, "old-photo:Xenova/clip-vit-base-patch32:q8:0.1.0");
        tx.objectStore("packages").put({
          hash: "old-save", storyId: "MS11", storyVersion: "1.0.0",
          pkg: { hash: "old-save", records: ["old-photo"], factUses: [{ id: "old-photo.placeType", source: "model_estimate" }] },
          boundPhotos: ["old-photo"],
        }, "old-save");
      });
    });
    await page.reload();
    await page.getByRole("button", { name: "새 게임", exact: true }).click();
    await page.getByRole("button", { name: "다음", exact: true }).click();
    await page.getByRole("button", { name: "건너뛰기", exact: true }).click();
    await page.getByRole("heading", { name: "사진", exact: true }).waitFor();
    await page.getByRole("button", { name: "이야기를 찾는다", exact: true }).click();
    await page.getByRole("heading", { name: "확인할 장면", exact: true }).waitFor();
    const place = await page.getByLabel("장소").inputValue();
    if (place !== "unspecified") throw new Error("모델 장소가 선택되어 있음 " + place);
    const note = await page.getByLabel("짧은 기억").inputValue();
    if (note !== "창가에 앉았다") throw new Error("직접 적은 기억이 사라짐");
    await page.getByRole("button", { name: "적지 않고 이야기를 고른다", exact: true }).click();
    await page.waitForFunction(() => (document.querySelector("h1")?.textContent ?? "") !== "확인할 장면");
    const stored = await page.evaluate(() => new Promise(resolve => {
      const request = indexedDB.open("nowhere.vault.v1");
      request.onsuccess = () => {
        const tx = request.result.transaction(["packages", "cache"], "readonly");
        const packages = tx.objectStore("packages").getAllKeys();
        packages.onsuccess = () => {
          const cache = tx.objectStore("cache").getAllKeys();
          cache.onsuccess = () => resolve({ packages: packages.result.map(String), cache: cache.result.map(String) });
        };
      };
    }));
    if (!stored.packages.includes("old-save")) throw new Error("옛 패키지가 지워짐 " + stored.packages.join(","));
    if (hits.length) throw new Error("캐시가 있는데 모델을 다시 받음");
    return `old package kept, cache keys ${stored.cache.length}, model requests 0`;
  } finally { await page.close(); }
});

async function timeBatch(count) {
  const page = await context.newPage();
  const hits = watch(page);
  try {
    await birthAndPhotos(page);
    const importedAt = Date.now();
    await addPhotos(page, count);
    const imported = Date.now() - importedAt;
    const recommendAt = Date.now();
    await page.getByRole("button", { name: "확인 없이 이야기를 고른다", exact: true }).click();
    await page.waitForFunction(() => {
      const heading = document.querySelector("h1")?.textContent ?? "";
      return Boolean(heading) && heading !== "사진";
    }, null, { timeout: 60000 });
    return { imported, recommend: Date.now() - recommendAt, hits: hits.length };
  } finally { await page.close(); }
}

await record(5, "합성 10장과 100장의 추천까지 시간", async () => {
  const ten = await timeBatch(10);
  const hundred = await timeBatch(100);
  if (ten.hits || hundred.hits) throw new Error("많은 사진에서 모델 요청이 생김");
  return `synthetic jpeg, not a phone camera. 10 import ${ten.imported}ms recommend ${ten.recommend}ms. 100 import ${hundred.imported}ms recommend ${hundred.recommend}ms`;
});

writeFileSync(join(out, "results.json"), JSON.stringify({ phase: "010-C-B", results }, null, 2));
await context.close();
const failed = results.filter(item => !item.pass);
console.log(`010-C-B: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
