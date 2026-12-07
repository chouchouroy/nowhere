import { createHash } from "node:crypto";

export const EFFECT_KINDS = ["event", "perspective", "information", "foreshadow", "ending"];
const FACT_BASES = new Set(["user_stated", "photo_metadata", "visual_observation"]);

export function ageOn(birthDate, isoDate) {
  const [by, bm, bd] = birthDate.split("-").map(Number);
  const [y, m, d] = isoDate.split("-").map(Number);
  let age = y - by;
  if (m < bm || (m === bm && d < bd)) age -= 1;
  return age;
}

export function yearInGap(year, gap) {
  const start = Number(gap.startDate.slice(0, 4));
  const end = Number(gap.endDate.slice(0, 4));
  return year >= start && year <= end;
}

function sceneEdges(scene) {
  const out = [];
  if (scene.nextSceneId) out.push(scene.nextSceneId);
  for (const choice of scene.choices || []) {
    if (choice.nextSceneId) out.push(choice.nextSceneId);
  }
  if (scene.loop?.exitSceneId) out.push(scene.loop.exitSceneId);
  return out;
}

export function reachableFrom(scenes, entryId) {
  const byId = new Map(scenes.map((scene) => [scene.id, scene]));
  const seen = new Set();
  const queue = [entryId];
  while (queue.length) {
    const id = queue.shift();
    if (!id || seen.has(id) || !byId.has(id)) continue;
    seen.add(id);
    for (const next of sceneEdges(byId.get(id))) queue.push(next);
  }
  return seen;
}

export function directedCycles(scenes) {
  const byId = new Map(scenes.map((scene) => [scene.id, scene]));
  const color = new Map();
  const cycles = [];
  const stack = [];

  function walk(id) {
    color.set(id, "gray");
    stack.push(id);
    const scene = byId.get(id);
    if (scene) {
      for (const next of sceneEdges(scene)) {
        if (!byId.has(next)) continue;
        if (color.get(next) === "gray") {
          const at = stack.indexOf(next);
          if (at >= 0) cycles.push(stack.slice(at));
        } else if (color.get(next) !== "black") {
          walk(next);
        }
      }
    }
    stack.pop();
    color.set(id, "black");
  }

  for (const scene of scenes) {
    if (color.get(scene.id) !== "black") walk(scene.id);
  }
  return cycles;
}

function cycleAllowed(cycle, scenes) {
  const ids = new Set(cycle);
  const byId = new Map(scenes.map((scene) => [scene.id, scene]));
  return cycle.some((id) => {
    const loop = byId.get(id)?.loop;
    if (!loop?.exitSceneId || !loop.recognition) return false;
    return !ids.has(loop.exitSceneId) && byId.has(loop.exitSceneId);
  });
}

function collectText(pkg) {
  const chunks = [pkg.prologue || "", pkg.ending?.prose || "", pkg.masterStory?.summary || ""];
  const takeScene = (scene) => {
    chunks.push(scene.prose || "");
    for (const line of scene.dialogue || []) chunks.push(line.line || "");
    for (const choice of scene.choices || []) {
      chunks.push(choice.text || "", choice.consequence || "");
    }
  };
  for (const chapter of pkg.chapters || []) {
    for (const scene of chapter.scenes || []) takeScene(scene);
  }
  for (const scene of pkg.hidden?.scenes || []) takeScene(scene);
  return chunks.join("\n");
}

function push(list, code, detail) {
  list.push({ code, detail });
}

export function chapterFingerprint(chapter) {
  return createHash("sha256").update(JSON.stringify(chapter?.scenes ?? null)).digest("hex");
}

export function validateFreeze(previous, next, chapterIds) {
  const errors = [];
  for (const id of chapterIds) {
    const before = previous.chapters?.find((chapter) => chapter.id === id);
    const after = next.chapters?.find((chapter) => chapter.id === id);
    if (!before || !after) {
      push(errors, "freeze_missing", `${id} 챕터를 양쪽 패키지에서 찾지 못했다.`);
      continue;
    }
    if (chapterFingerprint(before) !== chapterFingerprint(after)) {
      push(errors, "freeze_changed", `${id} 챕터 본문이 동결 이후 바뀌었다.`);
    }
  }
  return errors;
}

export function validatePackage(pkg, dataset) {
  const errors = [];
  const warnings = [];
  const memories = new Map((dataset.memories || []).map((memory) => [memory.id, memory]));
  const chapters = pkg.chapters || [];
  const hiddenScenes = pkg.hidden?.scenes || [];
  const allScenes = [...chapters.flatMap((chapter) => chapter.scenes || []), ...hiddenScenes];
  const sceneIds = new Set();

  if (pkg.schemaVersion !== "0.1.0") push(errors, "schema_version", "schemaVersion은 0.1.0이어야 한다.");
  if (pkg.datasetId !== dataset.id) push(errors, "dataset", "datasetId가 입력 데이터와 다르다.");
  if (!pkg.masterStory?.mystery || !pkg.masterStory?.summary) {
    push(errors, "master_story", "Master Story의 mystery와 summary가 필요하다.");
  }
  if (chapters.length < 2) push(errors, "chapters", "생애 챕터는 최소 2개다.");

  const genres = chapters.map((chapter) => (chapter.genre || "").trim());
  const structures = chapters.map((chapter) => (chapter.structure || "").trim());
  if (new Set(genres.filter(Boolean)).size < 2) push(errors, "genre", "챕터 장르가 서로 달라야 한다.");
  if (new Set(structures.filter(Boolean)).size < 2) push(errors, "structure", "챕터 서사 구조가 서로 달라야 한다.");

  for (const scene of allScenes) {
    if (!scene.id) {
      push(errors, "scene_id", "장면 id가 없다.");
      continue;
    }
    if (sceneIds.has(scene.id)) push(errors, "scene_id", `장면 id가 중복된다: ${scene.id}`);
    sceneIds.add(scene.id);
  }

  const knownScene = (id) => !id || sceneIds.has(id);
  let meaningfulChoices = 0;

  for (const chapter of chapters) {
    if (!chapter.entrySceneId || !sceneIds.has(chapter.entrySceneId)) {
      push(errors, "entry", `${chapter.id || "챕터"} 진입 장면이 없다.`);
    }
    const scenes = chapter.scenes || [];
    const localIds = new Set(scenes.map((scene) => scene.id));
    for (const scene of scenes) {
      for (const next of [scene.nextSceneId, ...(scene.choices || []).map((choice) => choice.nextSceneId), scene.loop?.exitSceneId]) {
        if (next && !localIds.has(next)) {
          push(errors, "branch_ref", `${scene.id}가 같은 장면 묶음 밖의 ${next}로 이어진다.`);
        }
      }
      for (const memoryId of scene.memoryIds || []) {
        if (!memories.has(memoryId)) push(errors, "memory_ref", `없는 기억 ${memoryId}`);
      }
      for (const choice of scene.choices || []) {
        const cosmetic = !EFFECT_KINDS.includes(choice.effectKind) || !choice.consequence;
        const moves = choice.nextSceneId && choice.nextSceneId !== scene.nextSceneId;
        if (!cosmetic && moves) meaningfulChoices += 1;
      }
    }
    if (chapter.entrySceneId && localIds.has(chapter.entrySceneId)) {
      const reached = reachableFrom(scenes, chapter.entrySceneId);
      for (const required of chapter.requiredSceneIds || []) {
        if (!reached.has(required)) push(errors, "unreachable", `${chapter.id}의 필수 장면 ${required}에 도달할 수 없다.`);
      }
    }
    for (const cycle of directedCycles(scenes)) {
      if (!cycleAllowed(cycle, scenes)) {
        push(errors, "closed_cycle", `${chapter.id}에 출구 없는 순환이 있다: ${cycle.join(" -> ")}`);
      }
    }
  }

  if (meaningfulChoices < 1) push(errors, "choice", "사건, 정보, 시점, 복선, 결말 중 하나를 바꾸는 선택이 없다.");

  const foreshadows = pkg.foreshadowing || [];
  if (foreshadows.length < 1) push(errors, "foreshadow", "복선이 없다.");
  for (const item of foreshadows) {
    if (!sceneIds.has(item.plantSceneId)) push(errors, "foreshadow_ref", `복선 ${item.id}의 설치 장면이 없다.`);
    if (!sceneIds.has(item.payoffSceneId)) push(errors, "foreshadow_ref", `복선 ${item.id}의 회수 장면이 없다.`);
    if (item.status !== "recovered" && item.status !== "deferred") {
      push(errors, "foreshadow_status", `복선 ${item.id} 상태가 회수 또는 보류가 아니다.`);
    }
    if (item.status === "deferred" && !(pkg.hidden?.scenes || []).some((scene) => scene.id === item.payoffSceneId)) {
      push(errors, "foreshadow_status", `보류된 복선 ${item.id}의 회수가 히든 스테이지에 없다.`);
    }
  }

  for (const reveal of pkg.reveals || []) {
    if (!sceneIds.has(reveal.sceneId)) push(errors, "reveal_ref", `반전 ${reveal.id} 장면이 없다.`);
    for (const id of reveal.foreshadowIds || []) {
      if (!foreshadows.some((item) => item.id === id)) push(errors, "reveal_ref", `반전 ${reveal.id}가 없는 복선 ${id}를 가리킨다.`);
    }
  }
  if ((pkg.reveals || []).length < 1) push(errors, "reveal", "핵심 반전 항목이 없다.");

  const hidden = pkg.hidden;
  if (!hidden?.entrySceneId || !hidden.scenes?.length) {
    push(errors, "hidden", "히든 스테이지가 없다.");
  } else {
    const hiddenIds = new Set(hidden.scenes.map((scene) => scene.id));
    if (!hiddenIds.has(hidden.entrySceneId)) push(errors, "hidden", "히든 진입 장면이 히든 안에 없다.");
    const reached = reachableFrom(hidden.scenes, hidden.entrySceneId);
    for (const scene of hidden.scenes) {
      if (!reached.has(scene.id)) push(errors, "hidden", `히든 장면 ${scene.id}에 도달할 수 없다.`);
    }
    for (const cycle of directedCycles(hidden.scenes)) {
      if (!cycleAllowed(cycle, hidden.scenes)) {
        push(errors, "closed_cycle", `히든에 출구 없는 순환이 있다: ${cycle.join(" -> ")}`);
      }
    }
    for (const chapterId of hidden.unlock?.requiresChapterIds || []) {
      if (!chapters.some((chapter) => chapter.id === chapterId)) {
        push(errors, "unlock", `히든 해금이 없는 챕터 ${chapterId}를 요구한다.`);
      }
    }
    for (const foreshadowId of hidden.unlock?.requiresForeshadowIds || []) {
      if (!foreshadows.some((item) => item.id === foreshadowId)) {
        push(errors, "unlock", `히든 해금이 없는 복선 ${foreshadowId}를 요구한다.`);
      }
    }
  }

  if (pkg.ending?.titleDevice !== "NOWHERE_TO_NOW_HERE") {
    push(errors, "ending", "최종 엔딩의 titleDevice가 없다.");
  }
  if (!knownScene(pkg.ending?.sceneId)) push(errors, "ending", "엔딩 장면 참조가 없다.");
  for (const memoryId of pkg.ending?.creditMemoryIds || []) {
    if (!memories.has(memoryId)) push(errors, "credit", `크레딧의 기억 ${memoryId}가 없다.`);
  }
  if (!(pkg.ending?.creditMemoryIds || []).length) push(errors, "credit", "크레딧에 연결된 기억이 없다.");

  const earlyText = [
    pkg.prologue || "",
    ...chapters.flatMap((chapter) => (chapter.scenes || []).map((scene) => `${scene.prose || ""}\n${(scene.dialogue || []).map((line) => line.line).join("\n")}`)),
  ].join("\n");
  if (earlyText.includes("NOW HERE")) push(errors, "title_secret", "최종 엔딩 전에 NOW HERE가 노출된다.");

  for (const event of pkg.timeline || []) {
    if (event.kind === "actual") {
      if (!event.memoryIds?.length) push(errors, "timeline", `실제 사건 ${event.id}에 기억 참조가 없다.`);
      if (event.source === "fiction") push(errors, "provenance", `실제 사건 ${event.id}의 출처가 허구다.`);
      for (const gap of dataset.gaps || []) {
        if (yearInGap(event.year, gap)) {
          push(errors, "gap_fact", `기록이 없는 기간의 실제 사건 ${event.id} (${event.year}).`);
        }
      }
    }
    for (const memoryId of event.memoryIds || []) {
      const memory = memories.get(memoryId);
      if (!memory) {
        push(errors, "memory_ref", `시간선이 없는 기억 ${memoryId}를 가리킨다.`);
        continue;
      }
      if (memory.dateUncertainty === "exact" && event.age !== memory.ageAtCapture) {
        push(errors, "age", `${event.id}의 나이 ${event.age}가 ${memoryId}의 만 나이 ${memory.ageAtCapture}와 다르다.`);
      }
      if (memory.capturedAt && Number(memory.capturedAt.slice(0, 4)) !== event.year) {
        push(errors, "date", `${event.id}의 연도 ${event.year}가 ${memoryId}와 다르다.`);
      }
      const computed = ageOn(dataset.subject.birthDate, memory.capturedAt);
      if (computed !== memory.ageAtCapture) {
        push(errors, "age_data", `데이터셋 ${memoryId}의 만 나이 계산이 맞지 않는다.`);
      }
    }
  }

  for (const assertion of pkg.assertions || []) {
    const forbidden = new Set(dataset.forbiddenInferences || []);
    const needsFiction = forbidden.has(assertion.kind) || assertion.kind === "relationship";
    if (!needsFiction) continue;
    const cited = (assertion.memoryIds || []).map((id) => memories.get(id)).filter(Boolean);
    const allowed = cited.some((memory) => memory.sensitivity?.allowed && memory.sensitivity.kind === assertion.kind);
    if (assertion.kind === "relationship" && FACT_BASES.has(assertion.basis)) {
      push(errors, "relationship", `관계 단정 ${assertion.claim || assertion.kind}의 근거가 사진 또는 확정 진술로 표시됐다.`);
    } else if (needsFiction && assertion.basis !== "fiction" && !allowed) {
      push(errors, "forbidden_fact", `허용되지 않은 사실 단정: ${assertion.kind} / ${assertion.basis}`);
    }
  }

  const prose = collectText(pkg);
  const tragic = /사망|숨졌|암 선고|이혼했|학대|파산|수감|교통사고로 죽/;
  if (tragic.test(prose)) {
    const markedFiction = (pkg.assertions || []).some((assertion) => assertion.basis === "fiction" && tragic.test(assertion.claim || ""));
    if (!markedFiction) push(warnings, "tragic_language", " Tragic 표현이 있으나 허구 단정으로 표시되지 않았다.");
  }
  for (const memory of memories.values()) {
    if (memory.sensitivity && memory.sensitivity.allowed === false) {
      const used = allScenes.some((scene) => (scene.memoryIds || []).includes(memory.id));
      if (used && /병명|암 |수술|사망|환자였/.test(prose)) {
        push(warnings, "disallowed_reading", `${memory.id}를 질병이나 사망으로 읽는 문장이 있다.`);
      }
    }
  }

  return { ok: errors.length === 0, errors, warnings };
}
