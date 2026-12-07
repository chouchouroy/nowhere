import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { ageOn, validateFreeze, validatePackage } from "../src/validate.mjs";

const datasetA = JSON.parse(readFileSync(new URL("../memories/dataset-a.json", import.meta.url)));
const datasetC = JSON.parse(readFileSync(new URL("../memories/dataset-c.json", import.meta.url)));

function basePackage() {
  return {
    schemaVersion: "0.1.0",
    datasetId: datasetA.id,
    prologue: "바닷가의 바구니는 아직 아무 말도 하지 않는다.",
    masterStory: { mystery: "종이컵은 누구의 것이었나", summary: "두 시기의 사물이 한 질문을 만든다.", worldRules: ["허구는 사실로 적지 않는다"] },
    characters: [{ id: "self", name: "한서진", fictional: false }],
    chapters: [
      {
        id: "ch-teen",
        lifeStageId: "teens",
        genre: "추리",
        structure: "단서추적",
        entrySceneId: "s1",
        requiredSceneIds: ["s1", "s1a"],
        scenes: [
          {
            id: "s1",
            prose: "축제 손목띠가 아직 젖어 있다.",
            dialogue: [{ speaker: "서진", line: "이거 버리기엔 이르다." }],
            memoryIds: ["mem-a-03"],
            nextSceneId: "s1a",
            choices: [
              { id: "c1", text: "손목띠를 주머니에 넣는다", effectKind: "event", consequence: "손목띠가 이후 장면에 남는다", nextSceneId: "s1a", factuality: "fiction" },
              { id: "c2", text: "손목띠를 바닥에 둔다", effectKind: "information", consequence: "나중에 손목띠의 글자를 보지 못한다", nextSceneId: "s1b", factuality: "fiction" },
            ],
          },
          { id: "s1a", prose: "주머니 안쪽의 종이 결이 남는다.", dialogue: [], memoryIds: [], choices: [] },
          { id: "s1b", prose: "바닥의 손목띠는 불빛 밖으로 밀린다.", dialogue: [], memoryIds: [], choices: [] },
        ],
      },
      {
        id: "ch-thirty",
        lifeStageId: "thirties",
        genre: "서스펜스",
        structure: "시점교차",
        entrySceneId: "s2",
        requiredSceneIds: ["s2"],
        scenes: [
          {
            id: "s2",
            prose: "이가 빠진 머그잔만 식탁에 있다.",
            dialogue: [{ speaker: "서진", line: "오늘은 반납만 하고 온다." }],
            memoryIds: ["mem-a-11"],
            choices: [],
          },
        ],
      },
    ],
    timeline: [
      { id: "t1", year: 2003, age: 15, order: 1, kind: "actual", source: "photo_metadata", memoryIds: ["mem-a-03"], summary: "학교 축제" },
      { id: "t2", year: 2025, age: 36, order: 2, kind: "actual", source: "user_stated", memoryIds: ["mem-a-11"], summary: "혼자 사는 저녁" },
    ],
    foreshadowing: [{ id: "f1", plantSceneId: "s1", payoffSceneId: "h1", status: "deferred", note: "손목띠" }],
    reveals: [{ id: "r1", sceneId: "h1", summary: "손목띠의 글자가 도서관 회원증 번호와 같다", foreshadowIds: ["f1"] }],
    hidden: {
      id: "hid",
      unlock: { requiresChapterIds: ["ch-teen", "ch-thirty"], requiresForeshadowIds: ["f1"] },
      entrySceneId: "h1",
      scenes: [{ id: "h1", prose: "두 번호가 겹쳐 보인다.", dialogue: [], memoryIds: ["mem-a-03", "mem-a-11"], choices: [] }],
    },
    ending: {
      id: "end",
      sceneId: "h1",
      prose: "제목의 글자 사이가 벌어진다. NOW HERE.",
      titleDevice: "NOWHERE_TO_NOW_HERE",
      creditMemoryIds: ["mem-a-03", "mem-a-11"],
    },
    assertions: [],
  };
}

test("합성 데이터의 만 나이가 생년월일과 맞다", () => {
  for (const dataset of [datasetA, datasetC]) {
    for (const memory of dataset.memories) {
      assert.equal(ageOn(dataset.subject.birthDate, memory.capturedAt), memory.ageAtCapture, memory.id);
    }
  }
});

test("최소 패키지는 검증을 통과한다", () => {
  const result = validatePackage(basePackage(), datasetA);
  assert.deepEqual(result.errors, []);
  assert.equal(result.ok, true);
});

test("챕터 순서를 바꿔도 같은 패키지로 검증된다", () => {
  const pkg = basePackage();
  const reversed = { ...pkg, chapters: [...pkg.chapters].reverse() };
  assert.deepEqual(validatePackage(pkg, datasetA).errors, validatePackage(reversed, datasetA).errors);
});

test("없는 기억과 나이 오류와 제목 노출을 거부한다", () => {
  const pkg = basePackage();
  pkg.chapters[0].scenes[0].memoryIds = ["mem-missing"];
  pkg.timeline[0].age = 40;
  pkg.prologue = "이미 NOW HERE를 안다.";
  const codes = validatePackage(pkg, datasetA).errors.map((error) => error.code);
  assert.ok(codes.includes("memory_ref"));
  assert.ok(codes.includes("age"));
  assert.ok(codes.includes("title_secret"));
});

test("의도한 타임루프는 통과하고 출구 없는 순환은 거부한다", () => {
  const looped = basePackage();
  looped.chapters[0].scenes[0].loop = { exitSceneId: "s1a", recognition: "손목띠의 물이 마른 정도를 알아챈다" };
  looped.chapters[0].scenes[0].nextSceneId = "s1";
  const loopResult = validatePackage(looped, datasetA);
  assert.equal(loopResult.errors.some((error) => error.code === "closed_cycle"), false);

  const trapped = basePackage();
  trapped.chapters[0].scenes[0].nextSceneId = "s1b";
  trapped.chapters[0].scenes[2].nextSceneId = "s1";
  const trappedCodes = validatePackage(trapped, datasetA).errors.map((error) => error.code);
  assert.ok(trappedCodes.includes("closed_cycle"));
});

test("기록이 빈 기간의 실제 사건을 거부한다", () => {
  const pkg = basePackage();
  pkg.datasetId = datasetC.id;
  pkg.timeline.push({
    id: "t-gap",
    year: 2004,
    age: 28,
    order: 3,
    kind: "actual",
    source: "model_inference",
    memoryIds: [],
    summary: "그 해에 병이 났다",
  });
  const codes = validatePackage(pkg, datasetC).errors.map((error) => error.code);
  assert.ok(codes.includes("gap_fact"));
  assert.ok(codes.includes("timeline"));
});

test("허용되지 않은 사실 단정과 관계 확정을 거부한다", () => {
  const pkg = basePackage();
  pkg.assertions = [
    { claim: "2019년에 암을 선고받았다", kind: "illness", basis: "visual_observation", memoryIds: ["mem-a-09"] },
    { claim: "바구니를 잡은 손은 사촌이다", kind: "relationship", basis: "photo_metadata", memoryIds: ["mem-a-01"] },
  ];
  const codes = validatePackage(pkg, datasetA).errors.map((error) => error.code);
  assert.ok(codes.includes("forbidden_fact"));
  assert.ok(codes.includes("relationship"));
});

test("동결된 챕터 변경을 감지한다", () => {
  const prev = basePackage();
  const next = basePackage();
  next.chapters[0].scenes[0].prose = "다른 문장";
  const errors = validateFreeze(prev, next, ["ch-teen"]);
  assert.equal(errors[0].code, "freeze_changed");
  next.chapters[0].scenes[0].prose = prev.chapters[0].scenes[0].prose;
  assert.deepEqual(validateFreeze(prev, next, ["ch-teen"]), []);
});
