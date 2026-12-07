import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { anchorBrief, automaticMemorySet, briefPolicy, compactBrief, humanMemorySets, inferenceBan } from "../src/memory-brief.mjs";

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
  assert.match(brief, /젖은 모래/);
});

test("영어 fixture는 날짜와 나이와 사물 수를 유지하고 시각 정보를 담는다", () => {
  const english = JSON.parse(readFileSync(new URL("../memories/dataset-a.en.json", import.meta.url)));
  assert.equal(english.translation, "manual-fixture");
  for (const memory of dataset.memories) {
    const translated = english.memories.find((item) => item.id === memory.id);
    assert.equal(translated.capturedAt, memory.capturedAt);
    assert.equal(translated.ageAtCapture, memory.ageAtCapture);
    assert.equal(translated.objects.length, memory.objects.length);
    assert.equal(translated.userStatementOriginal, memory.userStatement);
    assert.ok(translated.visual.length > 10);
  }
  const brief = anchorBrief(english, ["mem-a-02", "mem-a-07"]);
  assert.match(brief, /Seen: On a desk, a milk carton/);
  assert.equal(brief.includes("mem-a-09"), false);
  assert.equal(brief.includes("synthetic"), false);
  const everyday = humanMemorySets[0];
  assert.equal(everyday.selector, "human");
  assert.equal(everyday.memoryIds.includes("mem-a-05"), false);
  assert.equal(everyday.memoryIds.includes("mem-a-09"), false);
  const automatic = automaticMemorySet(dataset);
  assert.deepEqual(automatic.memoryIds, ["mem-a-01", "mem-a-06", "mem-a-11"]);
  assert.equal(automatic.selector, "automatic");
});
