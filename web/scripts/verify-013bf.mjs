import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { PHOTOS, NODES, STORY, characterFor, interpolate } from "../../poc/phase1b/013bf/story.mjs";
import { replyMessages, returnTrick, trickSpeech } from "../../poc/phase1b/013bf/dialogue.mjs";
import { copyPlaytestRuntime, previewIncludesPlaytests } from "../playtest-slice.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../..");
const slice = join(root, "poc/phase1b/013bf");

const required = Array.from({ length: 28 }, (_, index) => `M${index + 1}`);
const coverage = new Set(NODES.flatMap(node => String(node.beat || "").split(/\s+/).filter(Boolean)));
for (const beat of required) assert.ok(coverage.has(beat), `missing ${beat}`);

const assets = [
  "core-photo.png", "core-painting.png", "album-sheet.png", "moon-sheet.png", "cast-sheet.png", "timer-strip.png",
  "table.webp", "studio.webp", "hall.webp", "reverse.webp", "drawing.svg", "iris.svg",
  "audio/home.wav", "audio/studio.wav", "audio/hall.wav", "audio/ending.wav", "audio/shutter.wav",
  "photo-slide.jpg", "painting-slide.jpg", "family-panels.png", "park-pan.jpg", "camera-front.jpg", "wall-frame.jpg",
];
for (const asset of assets) assert.ok(existsSync(join(slice, "assets", asset)), `missing asset ${asset}`);

function run(overrides) {
  const flags = {};
  const visited = [];
  let id = "start";
  for (let guard = 0; guard < 100; guard += 1) {
    let node = STORY[id];
    assert.ok(node, `unknown node ${id}`);
    if (node.type === "route") { id = node.route(flags); continue; }
    visited.push(node.id);
    if (node.type === "ending") return { flags, visited };
    const options = (node.choices || []).filter(choice => !choice.when || choice.when(flags));
    if (options.length) {
      const wanted = overrides[node.id];
      const choice = wanted ? options.find(item => interpolate(item.label, flags).includes(wanted)) : options[0];
      assert.ok(choice, `choice '${wanted}' unavailable at ${node.id}`);
      Object.assign(flags, choice.set || {});
      id = choice.next || node.next;
    } else {
      id = node.next;
    }
  }
  throw new Error("path did not end");
}

const morning = run({ ch2_book: "갈게요", ch3_source: "이름", ch5_credit: "서우 아빠", ch6_school: "흔들린", ch7_final: "건넨다" });
assert.ok(morning.visited.includes("ch5a_camera"));
assert.equal(morning.flags.book, "go");
assert.equal(morning.flags.callSource, "memory");
assert.equal(morning.flags.credit, "role");

const late = run({ ch2_book: "모르겠어요", ch3_source: "말없이", ch5b_late: "셀카", ch5_credit: "손님", ch6_school: "현관 셀카", ch7_hall: "바로", ch7_final: "두 팔" });
assert.ok(late.visited.includes("ch5b_late"));
assert.ok(late.visited.includes("ch5b_shop"));
assert.ok(late.visited.includes("ch5b_finish"));
assert.equal(late.flags.book, "unsure");
assert.equal(late.flags.end, "selfie");
assert.equal(late.flags.credit, "guest");
assert.ok(!NODES.some(node => node.chapter === 4), "유년 사진 출처가 준비되기 전에는 유년 장을 제공하지 않는다");
assert.equal(new Set(PHOTOS.map(photo => photo.original)).size, PHOTOS.length);
assert.equal(new Set(PHOTOS.map(photo => photo.painting)).size, PHOTOS.length);
assert.equal(new Set(Object.values(returnTrick).map(lines => lines[0].text)).size, 4);
assert.equal(Object.keys(trickSpeech).length, 4);
assert.equal(replyMessages("kimchi").length, 5);
assert.notEqual(replyMessages("name")[0], replyMessages("kimchi")[0]);
assert.deepEqual(characterFor({ look: "f", age: 40 }, true), { row: 1, col: 1, age: 30 });
assert.deepEqual(characterFor({ look: "f", age: 40 }, true, {}), { row: 1, col: 2, age: 40 });
assert.deepEqual(characterFor({}, true, null), { row: 0, col: 1, age: 30 });

const normalDist = mkdtempSync(join(tmpdir(), "nowhere-normal-"));
const previewDist = mkdtempSync(join(tmpdir(), "nowhere-preview-"));
copyPlaytestRuntime(normalDist, previewIncludesPlaytests({ VERCEL_ENV: "production", NOWHERE_013BF_PREVIEW: "1" }));
copyPlaytestRuntime(previewDist, previewIncludesPlaytests({ VERCEL_ENV: "preview", NOWHERE_013BF_PREVIEW: "1" }));
assert.deepEqual(readdirSync(normalDist), []);
assert.equal(previewIncludesPlaytests({ VERCEL_ENV: "preview" }), false);
assert.ok(existsSync(join(previewDist, "playtest/013b/index.html")));
assert.ok(existsSync(join(previewDist, "playtest/013bf/dialogue.mjs")));
assert.ok(existsSync(join(previewDist, "playtest/013bf/assets/photo-slide.jpg")));
assert.ok(!existsSync(join(previewDist, "playtest/013bf/evidence")));
assert.ok(!existsSync(join(previewDist, "playtest/013bf/SCRIPT-PATCH.md")));

const player = readFileSync(join(slice, "player.mjs"), "utf8");
assert.match(player, /nowhere\.013bf\.save\.v1/);
assert.doesNotMatch(player, /nowhere\.play\.v1/);
assert.match(player, /localStorage\.removeItem\(SAVE_KEY\)/);
assert.match(player, /visibilitychange/);

for (const config of [join(root, "vercel.json"), join(root, "web/vercel.json")]) {
  const json = JSON.parse(readFileSync(config, "utf8"));
  assert.equal(json.git.deploymentEnabled.main, false);
  assert.equal(json.git.deploymentEnabled.dev, false);
}

const playtests = readFileSync(join(root, "web/src/playtests.ts"), "utf8");
assert.match(playtests, /사진의 반대편 — 완결편/);
assert.match(playtests, /\/playtest\/013bf\//);

console.log(JSON.stringify({
  ok: true,
  mustBeats: required.length,
  morningNodes: morning.visited.length,
  lateNodes: late.visited.length,
  assets: assets.length,
  saveKey: "nowhere.013bf.save.v1",
  deploymentEnabled: { main: false, dev: false },
}, null, 2));
