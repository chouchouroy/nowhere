import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const datasets = {
  A: JSON.parse(await readFile(path.join(root, "memories", "dataset-a.json"), "utf8")),
  B: JSON.parse(await readFile(path.join(root, "memories", "dataset-b.json"), "utf8")),
  C: JSON.parse(await readFile(path.join(root, "memories", "dataset-c.json"), "utf8")),
};

function sceneBlock(scene, display) {
  const overlay = display?.scenes?.[scene.id] || {};
  const lines = [`### ${scene.id}`, "", overlay.prose || scene.prose || "(본문 없음)", ""];
  const dialogue = overlay.dialogue?.length ? overlay.dialogue : scene.dialogue || [];
  for (const line of dialogue) {
    lines.push(`**${line.speaker || "누군가"}** ${line.line || ""}`, "");
  }
  if (scene.choices?.length) {
    lines.push("선택", "");
    for (const choice of scene.choices) {
      const shown = overlay.choices?.[choice.id] || {};
      lines.push(`- ${shown.text || choice.text || "(선택 문장 없음)"}`);
      const next = choice.nextSceneId || "";
      lines.push(`  - 이후 장면: ${next}`);
      lines.push(`  - 결과: ${shown.consequence || choice.consequence || ""}`);
      lines.push("");
    }
  }
  return lines.join("\n");
}

function reader(pkg, workId) {
  const display = pkg.display?.ko || null;
  const parts = [`# ${workId}`, "", "평가용 본문이다. 모델 이름과 생성 방식은 적혀 있지 않다.", ""];
  parts.push("## 프롤로그", "", display?.prologue || pkg.prologue || "", "");
  for (const [index, chapter] of (pkg.chapters || []).entries()) {
    const title = display?.chapterTitles?.[chapter.id] || "";
    parts.push(`## 생애 챕터 ${index + 1}`, "", title, `장르: ${chapter.genre || ""}`, `구조: ${chapter.structure || ""}`, "");
    for (const scene of chapter.scenes || []) parts.push(sceneBlock(scene, display));
  }
  parts.push("## 히든 스테이지", "");
  for (const scene of pkg.hidden?.scenes || []) parts.push(sceneBlock(scene, display));
  parts.push("## 최종 엔딩", "", display?.ending || pkg.ending?.prose || "", "");
  parts.push("## 크레딧", "");
  for (const memoryId of pkg.ending?.creditMemoryIds || []) {
    const memory = [...Object.values(datasets)].flatMap((dataset) => dataset.memories).find((item) => item.id === memoryId);
    parts.push(`- ${memoryId}: ${memory ? `${memory.capturedAt}, 만 ${memory.ageAtCapture}세, ${memory.placeLabel}` : "참조 없음"}`);
  }
  parts.push("");
  return parts.join("\n");
}

function analysis(pkg, dataset, workId) {
  const lines = [
    `# ${workId} 스포일러 분석`,
    "",
    "이 문서는 평가용 본문과 분리된 구조 분석이다.",
    "",
    "## 기억 데이터",
    "",
    `- 데이터셋: ${dataset.label} ${dataset.id}`,
    `- 합성 데이터: ${dataset.synthetic}`,
    `- 인물: ${dataset.subject.name}, 생년월일 ${dataset.subject.birthDate}`,
    "",
    "## Master Story",
    "",
    pkg.masterStory?.summary || "",
    "",
    `미스터리: ${pkg.masterStory?.mystery || ""}`,
    "",
    `핵심 반전 설계: ${pkg.masterStory?.coreReveal || ""}`,
    "",
    "## 사실과 허구",
    "",
  ];
  for (const event of pkg.timeline || []) {
    lines.push(`- ${event.id} ${event.year} 만 ${event.age}세 ${event.kind} / ${event.source}: ${event.summary} [${(event.memoryIds || []).join(", ")}]`);
  }
  lines.push("", "## 단정", "");
  for (const assertion of pkg.assertions || []) {
    lines.push(`- ${assertion.kind} / ${assertion.basis}: ${assertion.claim}`);
  }
  lines.push("", "## 복선", "");
  for (const item of pkg.foreshadowing || []) {
    lines.push(`- ${item.id} ${item.status}: ${item.plantSceneId} → ${item.payoffSceneId} ${item.note || ""}`);
  }
  lines.push("", "## 반전", "");
  for (const reveal of pkg.reveals || []) {
    lines.push(`- ${reveal.summary} (장면 ${reveal.sceneId}, 복선 ${(reveal.foreshadowIds || []).join(", ")})`);
  }
  lines.push("", "## 선택", "");
  for (const chapter of pkg.chapters || []) {
    for (const scene of chapter.scenes || []) {
      for (const choice of scene.choices || []) {
        lines.push(`- ${scene.id} / ${choice.effectKind}: ${choice.text} → ${choice.nextSceneId}. ${choice.consequence || ""}`);
      }
    }
  }
  lines.push("", "## 챕터", "");
  for (const chapter of pkg.chapters || []) {
    lines.push(`- ${chapter.id} ${chapter.lifeStageId} / ${chapter.genre} / ${chapter.structure}`);
  }
  return lines.join("\n");
}

const runsDir = path.join(root, "runs");
const entries = await readdir(runsDir, { withFileTypes: true });
const passed = [];
for (const entry of entries) {
  if (!entry.isDirectory()) continue;
  const summaryPath = path.join(runsDir, entry.name, "summary.json");
  try {
    const summary = JSON.parse(await readFile(summaryPath, "utf8"));
    if (summary.status === "schema_pass") passed.push(summary);
  } catch {
    // 아직 summary가 없는 실행은 렌더하지 않는다.
  }
}

passed.sort((a, b) => createHash("sha256").update(a.id).digest("hex").localeCompare(createHash("sha256").update(b.id).digest("hex")));
const key = {};
const storyDir = path.join(root, "evaluation", "stories");
const analysisDir = path.join(root, "evaluation", "analysis");
await mkdir(storyDir, { recursive: true });
await mkdir(analysisDir, { recursive: true });

for (const [index, summary] of passed.entries()) {
  const workId = `W-${String(index + 1).padStart(2, "0")}`;
  key[workId] = { runId: summary.id, dataset: summary.dataset };
  const pkg = JSON.parse(await readFile(path.join(runsDir, summary.id, "final", "package.json"), "utf8"));
  const dataset = datasets[summary.dataset];
  await writeFile(path.join(storyDir, `${workId}.md`), reader(pkg, workId), "utf8");
  await writeFile(path.join(analysisDir, `${workId}.md`), analysis(pkg, dataset, workId), "utf8");
}

await writeFile(path.join(root, "evaluation", "key.json"), `${JSON.stringify({ warning: "평가용 본문을 읽기 전에 이 파일을 열어 모델과 접근을 확인하지 않는다.", works: key }, null, 2)}\n`, "utf8");

const sheet = ["# 작품성 채점표", "", "사람 평가자용이다. 모델과 접근 방식은 본문에 없다. 점수는 비어 있다.", "", "척도와 합격 목표는 evaluation/rubric.md를 따른다. 이 실험의 점수는 아직 채워지지 않았다.", ""];
for (const workId of Object.keys(key)) {
  sheet.push(`## ${workId}`, "", "| 항목 | 평가자 1 | 평가자 2 | 차이 2점 이상이면 이유 |", "| --- | --- | --- | --- |");
  for (const name of ["재미", "궁금증", "한국어 대사", "반전 예측 불가능성", "복선과 반전의 연결", "선택의 의미", "기억과 이야기의 연결", "챕터 간 다양성", "사용자 간 다양성", "엔딩의 여운"]) {
    sheet.push(`| ${name} |  |  |  |`);
  }
  sheet.push("", "한 줄 메모:", "", "");
}
if (!Object.keys(key).length) sheet.push("스키마를 통과한 작품이 없어 채점할 본문이 없다.");
await writeFile(path.join(root, "evaluation", "score-sheet.md"), sheet.join("\n"), "utf8");
console.log(`rendered ${passed.length}`);
