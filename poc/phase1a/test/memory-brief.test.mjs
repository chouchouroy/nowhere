import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { briefPolicy, compactBrief, inferenceBan } from "../src/memory-brief.mjs";

const dataset = JSON.parse(readFileSync(new URL("../memories/dataset-a.json", import.meta.url)));

test("창작 브리프는 실험 표식을 빼고 병원 사진은 남긴다", () => {
  const hospital = dataset.memories.find((memory) => memory.id === "mem-a-09");
  assert.equal(inferenceBan(hospital), "illness-inference");
  const brief = compactBrief(dataset);
  assert.equal(brief.includes("synthetic"), false);
  assert.equal(brief.includes("sensitivity"), false);
  assert.equal(brief.includes("허용"), false);
  assert.equal(brief.includes("mem-a-09"), true);
  assert.equal(brief.includes("형광등"), true);
  assert.equal(brief.includes("질병"), false);
  const hospitalPolicy = briefPolicy(dataset).find((item) => item.id === "mem-a-09");
  assert.equal(hospitalPolicy.photoIncluded, true);
  assert.equal(hospitalPolicy.inferenceBan, "illness-inference");
  assert.match(brief, /가까운 친구가 다른 도시로 이사한 뒤 편지를 끊었다/);
  assert.equal(brief.includes("이야기에 써도"), false);
});
