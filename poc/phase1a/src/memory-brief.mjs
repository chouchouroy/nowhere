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
        memory.objects.join(", "),
        writerStatement(memory.userStatement) ? `confirmed: ${writerStatement(memory.userStatement)}` : "confirmed: none",
        `uncertain: ${uncertain.join(" / ")}`,
      ].join(" | "),
    );
  }
  return lines.join("\n");
}

export function briefPolicy(dataset) {
  return dataset.memories.map((memory) => ({
    id: memory.id,
    photoIncluded: memory.sensitivity?.photoExcluded !== true,
    inferenceBan: inferenceBan(memory),
  }));
}
