export function checkSynopsis(draft, dataset) {
  const errors = [];
  const text = JSON.stringify(draft);
  if (text.includes("NOW HERE")) errors.push("NOW HERE는 시놉시스에 쓰지 않는다");
  const mystery = draft?.mystery;
  const chapters = draft?.chapters;
  if (!mystery || typeof mystery.question !== "string" || mystery.question.trim().length < 8) errors.push("미스터리 문장이 없다");
  if (!mystery || typeof mystery.twist !== "string" || mystery.twist.trim().length < 8) errors.push("반전 문장이 없다");
  if (typeof draft?.summary !== "string" || draft.summary.trim().length < 8) errors.push("전체 요약이 없다");
  if (!Array.isArray(chapters) || chapters.length !== 2) errors.push("생애 챕터는 둘이어야 한다");
  const stages = new Set();
  for (const chapter of chapters || []) {
    if (!chapter.lifeStageId || stages.has(chapter.lifeStageId)) errors.push("두 챕터의 생애 구간이 달라야 한다");
    stages.add(chapter.lifeStageId);
    const stage = dataset.lifeStages.find((item) => item.id === chapter.lifeStageId);
    if (!stage) errors.push(`알 수 없는 생애 구간 ${chapter.lifeStageId}`);
    if (!chapter.genre || !chapter.structure || chapter.genre === chapter.structure) errors.push("장르와 구조는 서로 다른 문장이어야 한다");
    if (typeof chapter.plot !== "string" || chapter.plot.trim().length < 8) errors.push("챕터 줄거리가 없다");
    if (!Array.isArray(chapter.memoryIds) || chapter.memoryIds.length < 1) errors.push("챕터는 기억을 하나 이상 인용한다");
    for (const memoryId of chapter.memoryIds || []) {
      const memory = dataset.memories.find((item) => item.id === memoryId);
      if (!memory) {
        errors.push(`없는 기억 ${memoryId}`);
        continue;
      }
      if (stage && (memory.ageAtCapture < stage.ageStart || memory.ageAtCapture > stage.ageEnd)) {
        errors.push(`${memoryId}의 만 ${memory.ageAtCapture}세는 ${chapter.lifeStageId}에 들어가지 않는다`);
      }
    }
    if (chapters?.length === 2 && chapter === chapters[0] && chapters[1] && chapter.genre === chapters[1].genre) {
      errors.push("두 챕터의 장르가 같다");
    }
    if (chapters?.length === 2 && chapter === chapters[0] && chapters[1] && chapter.structure === chapters[1].structure) {
      errors.push("두 챕터의 구조가 같다");
    }
  }
  const foreshadow = draft?.foreshadow;
  const firstIds = new Set(chapters?.[0]?.memoryIds || []);
  if (!foreshadow || !firstIds.has(foreshadow.plantMemoryId)) errors.push("복선은 첫 챕터가 인용한 기억에서 심어야 한다");
  if (!["chapter-2", "hidden"].includes(foreshadow?.payoffTarget)) errors.push("복선 회수 위치는 chapter-2 또는 hidden이다");
  if (typeof foreshadow?.plantDetail !== "string" || typeof foreshadow?.payoffDetail !== "string") errors.push("복선 설명이 없다");
  const hidden = draft?.hidden;
  if (typeof hidden?.premise !== "string" || hidden.premise.trim().length < 8) errors.push("히든 줄거리가 없다");
  if (typeof hidden?.reveal !== "string" || hidden.reveal.trim().length < 8) errors.push("히든이 여는 정보가 없다");
  for (const memoryId of hidden?.memoryIds || []) {
    if (!dataset.memories.some((item) => item.id === memoryId)) errors.push(`히든의 없는 기억 ${memoryId}`);
  }
  const cited = new Set([
    ...(chapters || []).flatMap((chapter) => chapter.memoryIds || []),
    ...(hidden?.memoryIds || []),
    foreshadow?.plantMemoryId,
  ]);
  if (cited.has("mem-a-09") && mystery?.hospitalPhoto !== "setting_only") {
    errors.push("병원 복도 사진은 질병이나 사망의 근거가 아니다. hospitalPhoto는 setting_only여야 한다");
  }
  if (!cited.has("mem-a-09") && mystery?.hospitalPhoto !== "not_cited") {
    errors.push("병원 사진을 쓰지 않으면 hospitalPhoto는 not_cited다");
  }
  return { ok: errors.length === 0, errors };
}
