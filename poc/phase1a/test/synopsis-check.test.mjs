import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { checkSynopsis } from "../src/synopsis-check.mjs";

const dataset = JSON.parse(readFileSync(new URL("../memories/dataset-a.json", import.meta.url)));

function draft() {
  return {
    mystery: {
      question: "빈 종이컵은 왜 축제 손목띠와 같은 밤에 다시 나타나는가",
      twist: "손목띠의 번호는 도서관 반납 도장의 번호와 같고, 그 일치는 허구의 표식이다",
      hospitalPhoto: "not_cited",
    },
    summary: "10대의 축제와 30대의 도서관이 같은 번호를 다른 의미로 읽게 한다.",
    chapters: [
      { lifeStageId: "teens", genre: "단서 추리", structure: "축적", plot: "손목띠와 종이컵이 같은 질문을 남긴다.", memoryIds: ["mem-a-03", "mem-a-05"] },
      { lifeStageId: "thirties", genre: "직장 미스터리", structure: "회수", plot: "반납 도장이 옛 번호의 의미를 비튼다.", memoryIds: ["mem-a-10", "mem-a-11"] },
    ],
    foreshadow: { plantMemoryId: "mem-a-03", plantDetail: "손목띠 안쪽의 숫자", payoffTarget: "chapter-2", payoffDetail: "반납 도장과 겹친다" },
    hidden: { premise: "숫자가 적힌 쪽지가 반납함 뒤에 있다.", reveal: "숫자는 친구가 남긴 편지가 아니라 실습 카드의 번호다.", memoryIds: ["mem-a-06"] },
  };
}

test("최소 시놉시스는 통과한다", () => {
  assert.equal(checkSynopsis(draft(), dataset).ok, true);
});

test("한 챕터와 틀린 나이의 기억과 제목 노출을 거부한다", () => {
  const broken = draft();
  broken.chapters = [broken.chapters[0]];
  broken.mystery.question = "NOW HERE에서 끝난다";
  broken.chapters[0].memoryIds = ["mem-a-01"];
  const result = checkSynopsis(broken, dataset);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((error) => error.includes("챕터는 둘")));
  assert.ok(result.errors.some((error) => error.includes("NOW HERE")));
  assert.ok(result.errors.some((error) => error.includes("mem-a-01")));
});

test("병원 사진을 근거로 쓰면 거부한다", () => {
  const broken = draft();
  broken.chapters[1].memoryIds = ["mem-a-09", "mem-a-10"];
  broken.mystery.hospitalPhoto = "not_cited";
  const result = checkSynopsis(broken, dataset);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((error) => error.includes("setting_only")));
});
