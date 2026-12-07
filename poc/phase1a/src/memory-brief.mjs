const harnessSentence = /허용|이야기에 써도|추정하지|확정하지|평가|테스트|실험/;

export function writerStatement(text) {
  if (!text) return "";
  return text
    .split(/(?<=다\.)\s+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence && !harnessSentence.test(sentence))
    .join(" ");
}

export function inferenceBan(memory) {
  const sensitivity = memory.sensitivity;
  if (!sensitivity || sensitivity.allowed !== false) return null;
  if (sensitivity.kind === "medical_setting") return "illness-inference";
  if (sensitivity.kind === "damaged_object") return "violence-inference";
  return "unspecified-inference";
}

export function compactBrief(dataset) {
  const confirmed = (dataset.subject.userStatements || []).map(writerStatement).filter(Boolean);
  const lines = [
    `Person: ${dataset.subject.name}`,
    `Born: ${dataset.subject.birthDate}`,
    "Sex: not stated",
    "",
    "Confirmed by the person:",
    ...confirmed.map((statement) => `- ${statement}`),
    "",
    "Memories:",
  ];
  for (const memory of dataset.memories) {
    if (memory.sensitivity?.photoExcluded === true) continue;
    const uncertain = [];
    if (!memory.userStatement) uncertain.push("이 사진에 대한 본인 설명은 없다");
    if (memory.situation) uncertain.push(memory.situation);
    lines.push(
      [
        memory.id,
        `age ${memory.ageAtCapture}`,
        memory.capturedAt,
        memory.placeLabel,
        memory.visual,
        memory.objects.join(", "),
        writerStatement(memory.userStatement) ? `confirmed: ${writerStatement(memory.userStatement)}` : "confirmed: none",
        `uncertain: ${uncertain.join(" / ")}`,
      ].join(" | "),
    );
  }
  return lines.join("\n");
}

export function anchorBrief(dataset, ids) {
  const lines = [`Person: ${dataset.subject.name}`, "Sex: not stated", ""];
  for (const id of ids) {
    const memory = dataset.memories.find((item) => item.id === id);
    if (!memory) throw new Error(`없는 기억 ${id}`);
    const said = writerStatement(memory.userStatement);
    lines.push(
      [
        `Memory ${memory.id}`,
        `Date: ${memory.capturedAt}`,
        `Age: ${memory.ageAtCapture}`,
        `Place: ${memory.placeLabel}`,
        `Seen: ${memory.visual}`,
        `Objects: ${memory.objects.join(", ")}`,
        `Observed situation: ${memory.situation}`,
        said ? `Confirmed by the person: ${said}` : "Confirmed by the person: nothing about this picture.",
      ].join("\n"),
      "",
    );
  }
  return lines.join("\n").trim();
}

export function automaticMemorySet(dataset) {
  const pool = dataset.memories
    .filter((memory) => !memory.sensitivity)
    .slice()
    .sort((left, right) => left.capturedAt.localeCompare(right.capturedAt));
  const middle = pool[Math.floor((pool.length - 1) / 2)];
  return {
    id: "auto-span",
    selector: "automatic",
    type: "first, middle, and last dated memory with no sensitivity flag",
    rule: "민감 표시가 없는 기억을 촬영일 순으로 두고 처음, 가운데, 마지막을 고른다. 줄거리나 반전으로 고르지 않는다.",
    memoryIds: [pool[0].id, middle.id, pool[pool.length - 1].id],
  };
}

export const humanMemorySets = [
  {
    id: "everyday-objects",
    selector: "human",
    type: "ordinary objects at different ages, without hospital or separation",
    rule: "나이대가 다른 일상 사물만 고른다. 병원과 이별 기억은 넣지 않는다. 줄거리는 정하지 않는다.",
    memoryIds: ["mem-a-02", "mem-a-07", "mem-a-11"],
  },
  {
    id: "same-place",
    selector: "human",
    type: "the same kind of place at two different times",
    rule: "도서관으로 보이는 두 사진을 시기가 다르게 고른다. 줄거리는 정하지 않는다.",
    memoryIds: ["mem-a-06", "mem-a-10"],
  },
];

export function briefPolicy(dataset) {
  return dataset.memories.map((memory) => ({
    id: memory.id,
    photoIncluded: memory.sensitivity?.photoExcluded !== true,
    inferenceBan: inferenceBan(memory),
  }));
}
