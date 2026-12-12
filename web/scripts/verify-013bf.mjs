import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { NODES, STORY } from "../../poc/phase1b/013bf/story.mjs";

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
      const choice = wanted ? options.find(item => item.label.includes(wanted)) : options[0];
      assert.ok(choice, `choice '${wanted}' unavailable at ${node.id}`);
      Object.assign(flags, choice.set || {});
      id = choice.next || node.next;
    } else {
      id = node.next;
    }
  }
  throw new Error("path did not end");
}

const morning = run({ ch2_book: "갈게요", ch3_source: "이름", ch5_reply: "서우 아빠", ch6_school: "흔들린", ch7_final: "건넨다" });
assert.ok(morning.visited.includes("ch5a_camera"));
assert.equal(morning.flags.book, "go");
assert.equal(morning.flags.callSource, "memory");
assert.equal(morning.flags.credit, "role");

const late = run({ ch2_book: "모르겠어요", ch3_source: "말없이", ch4_childhood: "모르겠다", ch4_pose: "딴 데", ch5b_late: "셀카", ch5_reply: "손님", ch6_school: "현관 셀카", ch7_hall: "바로", ch7_final: "두 팔" });
assert.ok(late.visited.includes("ch5b_late"));
assert.ok(late.visited.includes("ch5b_shop"));
assert.ok(late.visited.includes("ch5b_finish"));
assert.equal(late.flags.book, "unsure");
assert.equal(late.flags.end, "selfie");
assert.equal(late.flags.credit, "guest");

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
