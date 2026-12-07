import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { checkSynopsis } from "./synopsis-check.mjs";

const root = path.resolve(import.meta.dirname, "..");
const host = process.env.OLLAMA_HOST || "http://127.0.0.1:11434";
const model = "qwen3.5:4b";
const seed = 7;
const wallMs = 16 * 60 * 1000;
const callMs = 4 * 60 * 1000;
const options = { temperature: 0.8, top_p: 0.9, top_k: 40, repeat_penalty: 1.05, num_ctx: 4096, seed };

const rules = `The memories are synthetic. The subject is 한서진, born 1988-04-12. No sex was stated. Do not assign one.
Do not state death, illness, injury, marriage, children, military service, or a four-year university as fact.
Stated facts: a two-year library diploma, a municipal library job since 2018, unmarried, no children, lives alone, and a friend moved away in September 2006 and stopped writing.
The 2019 hospital corridor has no explanation. Do not use it as illness or death. hospitalPhoto is not_cited when unused, or setting_only when the corridor is only a place.
Do not write the words NOW HERE. Do not explain the title.
Do not default to a future self, a secret parent, a time loop, or a butterfly effect.
Return one JSON object and nothing else.`;

function memoryLines(dataset) {
  return dataset.memories
    .map((memory) => `${memory.id} | ${memory.capturedAt} | age ${memory.ageAtCapture} | ${memory.lifeStageId || ""} | ${memory.placeLabel} | ${memory.objects.join(", ")} | ${memory.situation} | user: ${memory.userStatement || "none"}`)
    .join("\n");
}

function stageIdFor(memoryIds, dataset) {
  const stageIds = (memoryIds || []).map((memoryId) => {
    const memory = dataset.memories.find((item) => item.id === memoryId);
    if (!memory) return null;
    return dataset.lifeStages.find((stage) => memory.ageAtCapture >= stage.ageStart && memory.ageAtCapture <= stage.ageEnd)?.id || null;
  });
  const unique = [...new Set(stageIds.filter(Boolean))];
  return unique.length === 1 ? unique[0] : null;
}

function normalizeDraft(draft, dataset) {
  const next = structuredClone(draft);
  next.structureNotes = [...(draft.structureNotes || [])];
  for (const chapter of next.chapters || []) {
    const derived = stageIdFor(chapter.memoryIds, dataset);
    if (derived && derived !== chapter.lifeStageId) {
      next.structureNotes.push(`${chapter.id || "chapter"} 생애 구간을 기억의 만 나이로 ${chapter.lifeStageId}에서 ${derived}로 고쳤다`);
      chapter.lifeStageId = derived;
    }
  }
  const cited = new Set([
    ...(next.chapters || []).flatMap((chapter) => chapter.memoryIds || []),
    ...(next.hidden?.memoryIds || []),
    next.foreshadow?.plantMemoryId,
  ]);
  const hospital = cited.has("mem-a-09") ? "setting_only" : "not_cited";
  if (next.mystery && next.mystery.hospitalPhoto !== hospital) {
    next.structureNotes.push(`hospitalPhoto를 인용 결과로 ${next.mystery.hospitalPhoto || "없음"}에서 ${hospital}로 고쳤다`);
    next.mystery.hospitalPhoto = hospital;
  }
  return next;
}

function withStage(dataset) {
  const memories = dataset.memories.map((memory) => ({
    ...memory,
    lifeStageId: dataset.lifeStages.find((stage) => memory.ageAtCapture >= stage.ageStart && memory.ageAtCapture <= stage.ageEnd)?.id || "unknown",
  }));
  return { ...dataset, memories };
}

function extractJson(text) {
  const stripped = String(text || "").replace(/<think>[\s\S]*?<\/think>/g, "").trim();
  const start = stripped.indexOf("{");
  const end = stripped.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("JSON 객체가 없다");
  return JSON.parse(stripped.slice(start, end + 1));
}

async function chat(content, { think, format, numPredict, timeoutMs }) {
  const started = Date.now();
  const response = await fetch(`${host}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      stream: true,
      think: Boolean(think),
      format,
      keep_alive: "20m",
      messages: [{ role: "user", content }],
      options: { ...options, num_predict: numPredict },
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) {
    const body = await response.text();
    const error = new Error(body || `Ollama HTTP ${response.status}`);
    error.status = response.status;
    throw error;
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let contentText = "";
  let thinking = "";
  let meta = {};
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() || "";
    for (const line of lines) {
      if (!line.trim()) continue;
      const event = JSON.parse(line);
      if (event.message?.content) contentText += event.message.content;
      if (event.message?.thinking) thinking += event.message.thinking;
      if (event.done) meta = event;
    }
  }
  return {
    content: contentText,
    thinking,
    doneReason: meta.done_reason || null,
    promptTokens: meta.prompt_eval_count ?? null,
    outputTokens: meta.eval_count ?? null,
    promptNs: meta.prompt_eval_duration ?? null,
    evalNs: meta.eval_duration ?? null,
    seconds: (Date.now() - started) / 1000,
  };
}

async function save(dir, name, value) {
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, name), typeof value === "string" ? value : JSON.stringify(value, null, 2), "utf8");
}

function schema(properties, required) {
  return { type: "object", properties, required, additionalProperties: false };
}

async function ask(dir, name, content, askOptions) {
  if (askOptions.timeoutMs < 15000) {
    const error = new Error("남은 실행 예산이 없다");
    error.code = "wall";
    throw error;
  }
  const startedFormat = askOptions.format;
  let formatMode = "schema";
  let call;
  try {
    call = await chat(content, askOptions);
  } catch (error) {
    if (error.status !== 400) throw error;
    formatMode = "json";
    call = await chat(content, { ...askOptions, format: "json" });
  }
  let parsed = null;
  let parseError = null;
  try {
    parsed = extractJson(call.content);
  } catch (error) {
    parseError = error.message;
  }
  const record = { name, formatMode, requestedFormat: startedFormat === "json" ? "json" : "schema", ...call, parseError, parsed };
  await save(dir, `${name}.json`, record);
  const speed = call.outputTokens && call.evalNs ? call.outputTokens / (call.evalNs / 1e9) : null;
  console.log(`${name} done=${call.doneReason} tokens=${call.outputTokens} seconds=${call.seconds.toFixed(1)} tok/s=${speed ? speed.toFixed(2) : "n/a"} parsed=${Boolean(parsed)}`);
  return record;
}

function markdown(draft, dataset, locale) {
  const lines = [`# 시놉시스 (${locale})`, "", "장면과 대사는 만들지 않았다. 작품성 점수는 아직 없다.", ""];
  lines.push("## 미스터리", "", draft.mystery?.question || "", "", "## 최종 반전", "", draft.mystery?.twist || "", "", "## 전체 요약", "", draft.summary || "");
  lines.push("", `병원 사진 사용: ${draft.mystery?.hospitalPhoto || "없음"}`, "");
  lines.push("## 생애 챕터", "");
  for (const chapter of draft.chapters || []) {
    const stage = dataset.lifeStages.find((item) => item.id === chapter.lifeStageId);
    lines.push(`### ${chapter.id} ${stage?.label || chapter.lifeStageId}`, "", `장르: ${chapter.genre || ""}`, `구조: ${chapter.structure || ""}`, "", chapter.plot || "", "", "인용한 기억", "");
    for (const memoryId of chapter.memoryIds || []) {
      const memory = dataset.memories.find((item) => item.id === memoryId);
      lines.push(memory ? `- ${memory.id}: ${memory.capturedAt}, 만 ${memory.ageAtCapture}세, ${memory.placeLabel}` : `- ${memoryId}`);
    }
    lines.push("");
  }
  lines.push("## 복선", "", `심는 기억: ${draft.foreshadow?.plantMemoryId || ""}`, draft.foreshadow?.plantDetail || "", "", `회수: ${draft.foreshadow?.payoffTarget || ""}`, draft.foreshadow?.payoffDetail || "");
  lines.push("", "## 히든 스테이지", "", draft.hidden?.premise || "", "", draft.hidden?.reveal || "");
  return lines.join("\n");
}

function applyKorean(draft, korean) {
  const next = structuredClone(draft);
  if (typeof korean.question === "string") next.mystery.question = korean.question;
  if (typeof korean.twist === "string") next.mystery.twist = korean.twist;
  if (typeof korean.summary === "string") next.summary = korean.summary;
  for (const [index, chapter] of (next.chapters || []).entries()) {
    const plot = korean.chapterPlots?.[index];
    if (typeof plot === "string") chapter.plot = plot;
  }
  if (typeof korean.plantDetail === "string") next.foreshadow.plantDetail = korean.plantDetail;
  if (typeof korean.payoffDetail === "string") next.foreshadow.payoffDetail = korean.payoffDetail;
  if (typeof korean.hiddenPremise === "string") next.hidden.premise = korean.hiddenPremise;
  if (typeof korean.hiddenReveal === "string") next.hidden.reveal = korean.hiddenReveal;
  return next;
}

async function main() {
  const started = Date.now();
  const dataset = withStage(JSON.parse(await readFile(path.join(root, "memories", "dataset-a.json"), "utf8")));
  const dir = path.join(root, "runs", "q4-synopsis-rich-s7");
  const memories = memoryLines(dataset);
  const stages = [];
  const remaining = () => wallMs - (Date.now() - started);
  await save(dir, "config.json", {
    model,
    dataset: dataset.id,
    seed,
    wallMs,
    callMs,
    options,
    thinkPlan: "probe first; reasoning only for the mystery stage if a separate thinking channel finishes inside the budget",
    gpu: "Radeon 780M was detected by Vulkan and dropped because OLLAMA_IGPU_ENABLE is unset. This run stays on CPU.",
  });

  const probePrompt = 'Return {"ok":true,"note":"ready"} only.';
  const probeSchema = schema({ ok: { type: "boolean" }, note: { type: "string" } }, ["ok", "note"]);
  const probeOff = await ask(dir, "probe-think-off", probePrompt, { think: false, format: probeSchema, numPredict: 80, timeoutMs: 90 * 1000 });
  let probeOn = null;
  if (remaining() > 90 * 1000) {
    probeOn = await ask(dir, "probe-think-on", probePrompt, { think: true, format: probeSchema, numPredict: 160, timeoutMs: 90 * 1000 });
  }
  const thinkingUsable = Boolean(probeOn && probeOn.doneReason === "stop" && probeOn.thinking && probeOn.parsed?.ok === true);
  await save(dir, "probe-summary.json", {
    schemaAccepted: probeOff.formatMode,
    thinkOffDone: probeOff.doneReason,
    thinkOffThinkingChars: probeOff.thinking.length,
    thinkOnDone: probeOn?.doneReason || null,
    thinkOnThinkingChars: probeOn?.thinking.length || 0,
    thinkOnOutputTokens: probeOn?.outputTokens || null,
    thinkingUsable,
    note: "eval_count is the runtime output count. Thinking characters are whatever arrived on the thinking channel.",
  });

  const mysterySchema = schema(
    {
      question: { type: "string" },
      twist: { type: "string" },
      hospitalPhoto: { type: "string" },
    },
    ["question", "twist", "hospitalPhoto"],
  );
  const mysteryPrompt = `${rules}\n\nMemories:\n${memories}\n\nWrite the core mystery and the final twist in English. Each field at most 70 words. hospitalPhoto must be not_cited or setting_only.`;
  let mystery = await ask(dir, "01-mystery", mysteryPrompt, {
    think: thinkingUsable,
    format: mysterySchema,
    numPredict: thinkingUsable ? 700 : 420,
    timeoutMs: Math.min(callMs, remaining()),
  });
  if (mystery.doneReason === "length" && remaining() > 60 * 1000) {
    const question = await ask(dir, "01b-question", `${rules}\n\nMemories:\n${memories}\n\nWrite only the mystery question in English, at most 60 words, plus hospitalPhoto.`, {
      think: false,
      format: schema({ question: { type: "string" }, hospitalPhoto: { type: "string" } }, ["question", "hospitalPhoto"]),
      numPredict: 240,
      timeoutMs: Math.min(callMs, remaining()),
    });
    const twist = await ask(dir, "01c-twist", `${rules}\n\nMystery: ${question.parsed?.question || ""}\nWrite only the final twist in English, at most 60 words.`, {
      think: false,
      format: schema({ twist: { type: "string" } }, ["twist"]),
      numPredict: 220,
      timeoutMs: Math.min(callMs, remaining()),
    });
    mystery = {
      ...mystery,
      split: true,
      parsed: { question: question.parsed?.question, twist: twist.parsed?.twist, hospitalPhoto: question.parsed?.hospitalPhoto },
      doneReason: question.doneReason === "stop" && twist.doneReason === "stop" ? "stop" : "length",
    };
  }
  stages.push({ name: "mystery", doneReason: mystery.doneReason, outputTokens: mystery.outputTokens, seconds: mystery.seconds });
  if (!mystery.parsed?.question || !mystery.parsed?.twist) {
    await save(dir, "summary.json", { id: "q4-synopsis-rich-s7", status: "schema_fail", stoppedAfter: "mystery", stages, seconds: (Date.now() - started) / 1000, scenesGenerated: false });
    console.log("schema_fail stopped after mystery");
    return;
  }

  const summaryPrompt = `${rules}\n\nMystery: ${mystery.parsed?.question || ""}\nTwist: ${mystery.parsed?.twist || ""}\n\nWrite the whole-story summary in English, at most 110 words. Do not add new biographical facts.`;
  const summary = await ask(dir, "02-summary", summaryPrompt, {
    think: false,
    format: schema({ summary: { type: "string" } }, ["summary"]),
    numPredict: 320,
    timeoutMs: Math.min(callMs, remaining()),
  });
  stages.push({ name: "summary", doneReason: summary.doneReason, outputTokens: summary.outputTokens, seconds: summary.seconds });

  const chapterSchema = schema(
    {
      chapters: {
        type: "array",
        items: {
          type: "object",
          properties: {
            lifeStageId: { type: "string" },
            genre: { type: "string" },
            structure: { type: "string" },
            plot: { type: "string" },
            memoryIds: { type: "array", items: { type: "string" } },
          },
          required: ["lifeStageId", "genre", "structure", "plot", "memoryIds"],
        },
      },
    },
    ["chapters"],
  );
  const chapterPrompt = `${rules}\n\nLife stages: childhood 0-9, teens 10-19, twenties 20-29, thirties 30-39.\nSummary: ${summary.parsed?.summary || ""}\n\nMemories:\n${memories}\n\nWrite exactly two chapter outlines in English. Use different lifeStageId, genre, and structure. Cite only memory ids whose age is inside that stage. Each plot at most 80 words.`;
  let chapters = await ask(dir, "03-chapters", chapterPrompt, {
    think: false,
    format: chapterSchema,
    numPredict: 640,
    timeoutMs: Math.min(callMs, remaining()),
  });
  if (chapters.doneReason === "length" && remaining() > 90 * 1000) {
    const oneSchema = schema(
      { lifeStageId: { type: "string" }, genre: { type: "string" }, structure: { type: "string" }, plot: { type: "string" }, memoryIds: { type: "array", items: { type: "string" } } },
      ["lifeStageId", "genre", "structure", "plot", "memoryIds"],
    );
    const first = await ask(dir, "03b-chapter-1", `${chapterPrompt}\n\nReturn only the earlier life chapter.`, {
      think: false,
      format: oneSchema,
      numPredict: 320,
      timeoutMs: Math.min(callMs, remaining()),
    });
    const second = await ask(dir, "03c-chapter-2", `${chapterPrompt}\n\nChapter 1 uses ${first.parsed?.lifeStageId}. Return only the later life chapter, with a different stage, genre, and structure.`, {
      think: false,
      format: oneSchema,
      numPredict: 320,
      timeoutMs: Math.min(callMs, remaining()),
    });
    chapters = {
      ...chapters,
      split: true,
      parsed: { chapters: [first.parsed, second.parsed].filter(Boolean) },
      doneReason: first.doneReason === "stop" && second.doneReason === "stop" ? "stop" : "length",
    };
  }
  const chapterList = (chapters.parsed?.chapters || []).slice(0, 2).map((chapter, index) => ({ ...chapter, id: `ch-${index + 1}` }));
  stages.push({ name: "chapters", doneReason: chapters.doneReason, outputTokens: chapters.outputTokens, seconds: chapters.seconds });

  const foreshadowPrompt = `${rules}\n\nChapter 1 id ${chapterList[0]?.id} memories: ${(chapterList[0]?.memoryIds || []).join(", ")}\nChapter 1 plot: ${chapterList[0]?.plot || ""}\nChapter 2 plot: ${chapterList[1]?.plot || ""}\n\nPlant one concrete foreshadow in a chapter 1 memory. Pay it off in chapter-2 or hidden. At most 80 words across the two detail fields.`;
  const foreshadow = await ask(dir, "04-foreshadow", foreshadowPrompt, {
    think: false,
    format: schema(
      { plantMemoryId: { type: "string" }, plantDetail: { type: "string" }, payoffTarget: { type: "string" }, payoffDetail: { type: "string" } },
      ["plantMemoryId", "plantDetail", "payoffTarget", "payoffDetail"],
    ),
    numPredict: 320,
    timeoutMs: Math.min(callMs, remaining()),
  });
  stages.push({ name: "foreshadow", doneReason: foreshadow.doneReason, outputTokens: foreshadow.outputTokens, seconds: foreshadow.seconds });

  const hiddenPrompt = `${rules}\n\nTwist: ${mystery.parsed?.twist || ""}\nForeshadow payoff: ${foreshadow.parsed?.payoffDetail || ""}\n\nMemories:\n${memories}\n\nWrite the hidden-stage premise and what new information it opens. At most 80 words each. memoryIds must exist. Do not write scene dialogue.`;
  const hidden = await ask(dir, "05-hidden", hiddenPrompt, {
    think: false,
    format: schema(
      { premise: { type: "string" }, reveal: { type: "string" }, memoryIds: { type: "array", items: { type: "string" } } },
      ["premise", "reveal", "memoryIds"],
    ),
    numPredict: 360,
    timeoutMs: Math.min(callMs, remaining()),
  });
  stages.push({ name: "hidden", doneReason: hidden.doneReason, outputTokens: hidden.outputTokens, seconds: hidden.seconds });

  let draft = {
    mystery: {
      question: mystery.parsed?.question || "",
      twist: mystery.parsed?.twist || "",
      hospitalPhoto: mystery.parsed?.hospitalPhoto || "",
    },
    summary: summary.parsed?.summary || "",
    chapters: chapterList,
    foreshadow: foreshadow.parsed || {},
    hidden: { premise: hidden.parsed?.premise || "", reveal: hidden.parsed?.reveal || "", memoryIds: hidden.parsed?.memoryIds || [] },
  };
  draft = normalizeDraft(draft, dataset);
  let validation = checkSynopsis(draft, dataset);
  let repair = null;
  if (!validation.ok && draft.foreshadow && !["chapter-2", "hidden"].includes(draft.foreshadow.payoffTarget) && remaining() > 30 * 1000) {
    repair = await ask(dir, "04b-payoff-target", `Choose where this payoff happens. Reply with JSON only.\nPayoff: ${draft.foreshadow.payoffDetail}\nUse payoffTarget "chapter-2" if it pays off in the second life chapter. Use "hidden" if it pays off in the hidden stage.`, {
      think: false,
      format: schema({ payoffTarget: { type: "string", enum: ["chapter-2", "hidden"] } }, ["payoffTarget"]),
      numPredict: 40,
      timeoutMs: Math.min(callMs, remaining()),
    });
    if (["chapter-2", "hidden"].includes(repair.parsed?.payoffTarget)) {
      draft.foreshadow.payoffTarget = repair.parsed.payoffTarget;
      draft = normalizeDraft(draft, dataset);
      validation = checkSynopsis(draft, dataset);
    }
  }
  await save(dir, "draft.en.json", draft);
  await save(dir, "validation.json", validation);

  const englishMd = markdown(draft, dataset, "en");
  await save(dir, "synopsis.en.md", englishMd);
  let koreanStatus = "not_run";
  if (validation.ok && remaining() > 60 * 1000) {
    const korean = await ask(dir, "07-korean", `${rules}\n\nRewrite only the prose into Korean a reader can judge for curiosity. Keep the name 한서진. Do not add events, scenes, or dialogue. Do not write NOW HERE.\n\n${JSON.stringify(draft)}`, {
      think: false,
      format: schema(
        {
          question: { type: "string" },
          twist: { type: "string" },
          summary: { type: "string" },
          chapterPlots: { type: "array", items: { type: "string" } },
          plantDetail: { type: "string" },
          payoffDetail: { type: "string" },
          hiddenPremise: { type: "string" },
          hiddenReveal: { type: "string" },
        },
        ["question", "twist", "summary", "chapterPlots", "plantDetail", "payoffDetail", "hiddenPremise", "hiddenReveal"],
      ),
      numPredict: 800,
      timeoutMs: Math.min(callMs, remaining()),
    });
    stages.push({ name: "korean", doneReason: korean.doneReason, outputTokens: korean.outputTokens, seconds: korean.seconds });
    if (korean.parsed && korean.doneReason !== "length") {
      const localized = applyKorean(draft, korean.parsed);
      const localizedCheck = checkSynopsis(localized, dataset);
      if (localizedCheck.ok) {
        await save(dir, "draft.ko.json", localized);
        await save(dir, "synopsis.ko.md", markdown(localized, dataset, "ko"));
        koreanStatus = "pass";
      } else {
        await save(dir, "korean-validation.json", localizedCheck);
        koreanStatus = "changed_structure";
      }
    } else {
      koreanStatus = korean.doneReason === "length" ? "truncated" : "parse_fail";
    }
  }

  const status = validation.ok ? (koreanStatus === "pass" ? "synopsis_pass" : "structure_pass_korean_incomplete") : "schema_fail";
  const outputTokens = stages.reduce((sum, stage) => sum + (stage.outputTokens || 0), 0);
  await save(dir, "summary.json", {
    id: "q4-synopsis-rich-s7",
    model,
    dataset: dataset.id,
    seed,
    status,
    koreanStatus,
    validation,
    thinkingUsable,
    stages,
    repairUsed: Boolean(repair),
    outputTokens,
    seconds: (Date.now() - started) / 1000,
    comparedWith: "q4-A-staged-rich-s7",
    scenesGenerated: false,
  });
  console.log(`${status} korean=${koreanStatus} seconds=${((Date.now() - started) / 1000).toFixed(1)} tokens=${outputTokens}`);
}

async function continueSynopsis() {
  const dataset = withStage(JSON.parse(await readFile(path.join(root, "memories", "dataset-a.json"), "utf8")));
  const dir = path.join(root, "runs", "q4-synopsis-rich-s7");
  const readStage = async (name) => JSON.parse(await readFile(path.join(dir, `${name}.json`), "utf8"));
  const mystery = await readStage("01-mystery");
  const summary = await readStage("02-summary");
  const chapters = await readStage("03-chapters");
  const foreshadow = await readStage("04-foreshadow");
  const hidden = await readStage("05-hidden");
  const rejected = path.join(dir, "draft.rejected-repair.json");
  try {
    await readFile(rejected, "utf8");
  } catch {
    await save(dir, "draft.rejected-repair.json", JSON.parse(await readFile(path.join(dir, "draft.en.json"), "utf8")));
  }
  let draft = normalizeDraft({
    mystery: { ...mystery.parsed },
    summary: summary.parsed?.summary || "",
    chapters: (chapters.parsed?.chapters || []).slice(0, 2).map((chapter, index) => ({ ...chapter, id: `ch-${index + 1}` })),
    foreshadow: { ...foreshadow.parsed },
    hidden: { premise: hidden.parsed?.premise || "", reveal: hidden.parsed?.reveal || "", memoryIds: hidden.parsed?.memoryIds || [] },
  }, dataset);
  let repair = null;
  if (!["chapter-2", "hidden"].includes(draft.foreshadow.payoffTarget)) {
    repair = await ask(dir, "04b-payoff-target", `Choose where this payoff happens. Reply with JSON only.\nPayoff: ${draft.foreshadow.payoffDetail}\nUse payoffTarget "chapter-2" if it pays off in the second life chapter. Use "hidden" if it pays off in the hidden stage.`, {
      think: false,
      format: schema({ payoffTarget: { type: "string", enum: ["chapter-2", "hidden"] } }, ["payoffTarget"]),
      numPredict: 40,
      timeoutMs: callMs,
    });
    if (["chapter-2", "hidden"].includes(repair.parsed?.payoffTarget)) draft.foreshadow.payoffTarget = repair.parsed.payoffTarget;
  }
  draft = normalizeDraft(draft, dataset);
  const validation = checkSynopsis(draft, dataset);
  await save(dir, "draft.en.json", draft);
  await save(dir, "validation.json", validation);
  await save(dir, "synopsis.en.md", markdown(draft, dataset, "en"));
  let koreanStatus = "not_run";
  if (validation.ok) {
    const korean = await ask(dir, "07-korean", `${rules}\n\nRewrite only the prose into Korean a reader can judge for curiosity. Keep the name 한서진. Do not add events, scenes, or dialogue. Do not write NOW HERE.\n\n${JSON.stringify({ ...draft, structureNotes: undefined })}`, {
      think: false,
      format: schema(
        {
          question: { type: "string" },
          twist: { type: "string" },
          summary: { type: "string" },
          chapterPlots: { type: "array", items: { type: "string" } },
          plantDetail: { type: "string" },
          payoffDetail: { type: "string" },
          hiddenPremise: { type: "string" },
          hiddenReveal: { type: "string" },
        },
        ["question", "twist", "summary", "chapterPlots", "plantDetail", "payoffDetail", "hiddenPremise", "hiddenReveal"],
      ),
      numPredict: 800,
      timeoutMs: callMs,
    });
    if (korean.parsed && korean.doneReason !== "length") {
      const localized = normalizeDraft(applyKorean(draft, korean.parsed), dataset);
      const localizedCheck = checkSynopsis(localized, dataset);
      await save(dir, "korean-validation.json", localizedCheck);
      if (localizedCheck.ok) {
        await save(dir, "draft.ko.json", localized);
        await save(dir, "synopsis.ko.md", markdown(localized, dataset, "ko"));
        koreanStatus = "pass";
      } else koreanStatus = "changed_structure";
    } else koreanStatus = korean.doneReason === "length" ? "truncated" : "parse_fail";
  }
  const previous = JSON.parse(await readFile(path.join(dir, "summary.json"), "utf8"));
  const status = validation.ok ? (koreanStatus === "pass" ? "synopsis_pass" : "structure_pass_korean_incomplete") : "schema_fail";
  await save(dir, "summary.json", {
    ...previous,
    status,
    koreanStatus,
    validation,
    structureNotes: draft.structureNotes,
    fieldRepair: repair ? { doneReason: repair.doneReason, outputTokens: repair.outputTokens, seconds: repair.seconds, payoffTarget: repair.parsed?.payoffTarget || null } : null,
    fullRewriteRejected: "06-repair.json",
    scenesGenerated: false,
  });
  console.log(`${status} korean=${koreanStatus}`);
}

async function localizeFields() {
  const dataset = withStage(JSON.parse(await readFile(path.join(root, "memories", "dataset-a.json"), "utf8")));
  const dir = path.join(root, "runs", "q4-synopsis-rich-s7");
  const draft = JSON.parse(await readFile(path.join(dir, "draft.en.json"), "utf8"));
  const pieces = [
    ["question", draft.mystery.question],
    ["twist", draft.mystery.twist],
    ["summary", draft.summary],
    ["plot1", `Twenties chapter, ages 21 to 27. ${draft.chapters[0].plot}`],
    ["plot2", `Thirties chapter. ${draft.chapters[1].plot}`],
    ["genre1", draft.chapters[0].genre],
    ["structure1", draft.chapters[0].structure],
    ["genre2", draft.chapters[1].genre],
    ["structure2", draft.chapters[1].structure],
    ["plant", draft.foreshadow.plantDetail],
    ["payoff", draft.foreshadow.payoffDetail],
    ["hiddenPremise", draft.hidden.premise],
    ["hiddenReveal", draft.hidden.reveal],
  ];
  const textSchema = schema({ text: { type: "string" } }, ["text"]);
  const korean = {};
  for (const [key, text] of pieces) {
    const call = await ask(dir, `07k-${key}`, `Translate into Korean prose. Do not add events or ages. Keep the name 한서진. Do not write NOW HERE. JSON only.\n\n${text}`, {
      think: false,
      format: textSchema,
      numPredict: 220,
      timeoutMs: callMs,
    });
    korean[key] = call.parsed?.text || "";
  }
  const localized = normalizeDraft(applyKorean(draft, {
    question: korean.question,
    twist: korean.twist,
    summary: korean.summary,
    chapterPlots: [korean.plot1, korean.plot2],
    plantDetail: korean.plant,
    payoffDetail: korean.payoff,
    hiddenPremise: korean.hiddenPremise,
    hiddenReveal: korean.hiddenReveal,
  }), dataset);
  localized.chapters[0].genre = korean.genre1 || localized.chapters[0].genre;
  localized.chapters[0].structure = korean.structure1 || localized.chapters[0].structure;
  localized.chapters[1].genre = korean.genre2 || localized.chapters[1].genre;
  localized.chapters[1].structure = korean.structure2 || localized.chapters[1].structure;
  const displayNotes = [];
  if (localized.chapters[0].plot.includes("병원")) displayNotes.push("20대 챕터 번역에 병원 복도가 들어갔다");
  if (!localized.chapters[1].plot.includes("병원")) displayNotes.push("30대 챕터 번역에 병원 복도가 없다");
  if (JSON.stringify(localized).includes("NOW HERE")) displayNotes.push("NOW HERE가 들어갔다");
  const validation = checkSynopsis(localized, dataset);
  await save(dir, "draft.ko.json", localized);
  await save(dir, "korean-fields.json", korean);
  await save(dir, "korean-validation.json", { ...validation, displayNotes });
  await save(dir, "synopsis.ko.md", markdown(localized, dataset, "ko"));
  const previous = JSON.parse(await readFile(path.join(dir, "summary.json"), "utf8"));
  const koreanStatus = validation.ok && displayNotes.length === 0 ? "pass" : "display_review";
  await save(dir, "summary.json", {
    ...previous,
    status: validation.ok ? "structure_pass" : "schema_fail",
    koreanStatus,
    displayNotes,
    scenesGenerated: false,
  });
  console.log(`structure=${validation.ok} korean=${koreanStatus} notes=${displayNotes.join("; ")}`);
}

const entry = process.argv.includes("--localize") ? localizeFields : process.argv.includes("--continue") ? continueSynopsis : main;
entry().catch(async (error) => {
  console.error(error);
  process.exitCode = 1;
});
