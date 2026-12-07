export function buildScaffold(dataset) {
  const stages = dataset.lifeStages
    .map((stage) => ({
      ...stage,
      memoryIds: dataset.memories
        .filter((memory) => memory.ageAtCapture >= stage.ageStart && memory.ageAtCapture <= stage.ageEnd)
        .map((memory) => memory.id),
    }))
    .filter((stage) => stage.memoryIds.length > 0);

  if (stages.length < 2) {
    throw new Error(`${dataset.id}에서 기억이 있는 생애 구간이 2개보다 적다.`);
  }

  const picked = [stages[0], stages[stages.length - 1]];
  return {
    role: "engine-constraint",
    note: "생애 구간, 사용 가능한 기억, 시간 제약만 정한다. 미스터리와 반전과 대사와 인물은 모델이 창작한다.",
    chapters: picked.map((stage) => ({
      lifeStageId: stage.id,
      label: stage.label,
      ageStart: stage.ageStart,
      ageEnd: stage.ageEnd,
      allowedMemoryIds: stage.memoryIds,
    })),
    gaps: dataset.gaps,
    forbiddenInferences: dataset.forbiddenInferences,
    rules: [
      "두 챕터의 genre와 structure 문자열은 서로 달라야 한다.",
      "kind가 actual인 시간선 사건은 입력 기억 id만 참조하고, 그 기억의 연도와 만 나이를 그대로 쓴다.",
      "gaps 안의 연도를 actual 사건으로 만들지 않는다.",
      "복선 하나를 첫 챕터 장면에 심고, 둘째 챕터나 히든 장면에서 회수한다.",
      "선택지 하나는 effectKind가 event, perspective, information, foreshadow, ending 중 하나이고 nextSceneId가 그 장면의 nextSceneId와 달라야 한다.",
      "사용자 진술이 없는 질병, 사망, 결혼, 출산, 군 복무, 진학, 가족관계는 basis를 fiction으로 두거나 쓰지 않는다.",
      "사진 공백을 비극의 사실로 쓰지 않는다.",
      "NOW HERE는 ending.prose에만 쓴다.",
      "ending.titleDevice는 NOWHERE_TO_NOW_HERE이다.",
    ],
  };
}
