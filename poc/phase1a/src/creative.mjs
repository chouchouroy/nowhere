import { mkdir, readFile, writeFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import path from "node:path";
import { briefPolicy, compactBrief } from "./memory-brief.mjs";

const root = path.resolve(import.meta.dirname, "..");
const host = process.env.OLLAMA_HOST || "http://127.0.0.1:11434";
const seed = 7;
const options = { temperature: 0.8, top_p: 0.9, top_k: 40, repeat_penalty: 1.05, num_ctx: 4096, seed };

const writer = `You are the writer of a mystery. The notes are one person's memories.
Write a story. Do not summarize the notes.
Keep every date, age, object, and place as given. Do not reverse a confirmed action or relationship.
What the person confirmed is real in this story. What you add is fiction, and it must not be told as a confirmed event.
Do not assign a sex. None was stated.
Do not add an illness, injury, death, marriage, or child.
Do not make the story about an experiment, a dataset, a simulation, or a test.
The pitch needs a hook, a mystery, a truth, how that truth changes the earlier event, and a link to a real object or place.`;

function pitchSchema() {
  return {
    type: "object",
    additionalProperties: false,
    required: ["hook", "mystery", "truth", "reinterpretation", "memoryConnection", "memoryIds", "fiction"],
    properties: {
      hook: { type: "string" },
      mystery: { type: "string" },
      truth: { type: "string" },
      reinterpretation: { type: "string" },
      memoryConnection: { type: "string" },
      memoryIds: { type: "array", items: { type: "string" } },
      fiction: { type: "string" },
    },
  };
}

function extractJson(text) {
  const stripped = String(text || "").trim();
  const start = stripped.indexOf("{");
  const end = stripped.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("JSON 객체가 없다");
  return JSON.parse(stripped.slice(start, end + 1));
}

function ollamaPs() {
  const exe = process.env.OLLAMA_EXE || path.join(process.env.LOCALAPPDATA || "", "Programs", "Ollama", "ollama.exe");
  return new Promise((resolve) => {
    execFile(exe, ["ps"], { timeout: 15000 }, (error, stdout) => resolve(error ? "" : stdout));
  });
}

async function chat(model, content, { format, numPredict }) {
  const started = Date.now();
  const response = await fetch(`${host}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      stream: true,
      think: false,
      format,
      keep_alive: "20m",
      messages: [{ role: "user", content }],
      options: { ...options, num_predict: numPredict },
    }),
    signal: AbortSignal.timeout(8 * 60 * 1000),
  });
  if (!response.ok) throw new Error(await response.text());
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let text = "";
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
      if (event.message?.content) text += event.message.content;
      if (event.message?.thinking) thinking += event.message.thinking;
      if (event.done) meta = event;
    }
  }
  const promptNs = meta.prompt_eval_duration ?? null;
  const evalNs = meta.eval_duration ?? null;
  return {
    content: text,
    thinking,
    doneReason: meta.done_reason || null,
    promptTokens: meta.prompt_eval_count ?? null,
    outputTokens: meta.eval_count ?? null,
    promptSeconds: promptNs ? promptNs / 1e9 : null,
    evalSeconds: evalNs ? evalNs / 1e9 : null,
    tokensPerSecond: meta.eval_count && evalNs ? meta.eval_count / (evalNs / 1e9) : null,
    seconds: (Date.now() - started) / 1000,
    processor: await ollamaPs(),
  };
}

async function save(dir, name, value) {
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, name), typeof value === "string" ? value : JSON.stringify(value, null, 2), "utf8");
}

export function reviewPitch(text, dataset) {
  const findings = [];
  const source = String(text || "");
  if (/\b(synthetic|dataset|experiment|simulation|validation)\b|합성|실험 목적|테스트/i.test(source)) findings.push("테스트 또는 합성 데이터 설명이 본문에 있다");
  if (/NOW HERE/.test(source)) findings.push("제목 반전이 기획안에 노출됐다");
  if (/\b(she|her|hers|he|him|his|woman|man|female|male)\b|여성|남성|그녀|그[는을의]/ .test(source)) findings.push("진술되지 않은 성별이 있다");
  if (/사망|질병|부상|암|died|illness|cancer|diagnos/i.test(source)) findings.push("확인되지 않은 질병, 부상, 사망이 있다");
  if (/편지를 보내기 시작|started writing|began to write|글을 보내기 시작/.test(source)) findings.push("친구의 편지 끊김이 반대 방향으로 바뀌었다");
  if (/4년제[^다]{0,12}다녔|attended a four-year|four-year university degree/.test(source)) findings.push("4년제 대학을 다닌 것으로 바뀌었다");
  if (/결혼했|is married|has a child|자녀가 있/.test(source)) findings.push("확인된 가족 상태가 바뀌었다");
  const ids = [...source.matchAll(/mem-a-\d+/g)].map((match) => match[0]);
  for (const id of ids) {
    if (!dataset.memories.some((memory) => memory.id === id)) findings.push(`없는 기억 ${id}`);
  }
  for (const memory of dataset.memories) {
    if (!source.includes(memory.id)) continue;
    const wrongAge = new RegExp(`${memory.id}[^\\n]{0,40}age\\s+(?!${memory.ageAtCapture}\\b)\\d+`, "i");
    if (wrongAge.test(source)) findings.push(`${memory.id}의 나이가 바뀌었다`);
  }
  return { findings, cited: [...new Set(ids)] };
}

async function runModel(model, tag) {
  const dataset = JSON.parse(await readFile(path.join(root, "memories", "dataset-a.json"), "utf8"));
  const brief = compactBrief(dataset);
  const dir = path.join(root, "runs", `${tag}-pitch-rich-s7`);
  await save(dir, "brief.txt", brief);
  await save(dir, "brief-policy.json", briefPolicy(dataset));
  await save(dir, "prompt.txt", writer);
  const shared = `${writer}\n\nMemories:\n${brief}`;
  console.log(`${tag} freeform start`);
  const free = await chat(model, `${shared}\n\nWrite the pitch in English prose, at most 180 words. Mention the memory ids you use.`, {
    numPredict: 520,
  });
  await save(dir, "pitch-a.json", free);
  await save(dir, "pitch-a.txt", free.content);
  console.log(`${tag} freeform done=${free.doneReason} tokens=${free.outputTokens} seconds=${free.seconds.toFixed(1)}`);
  console.log(`${tag} structured start`);
  const structured = await chat(model, `${shared}\n\nReturn one JSON object. Each prose field at most 45 words. memoryIds must be ids from the notes. fiction is what the person did not confirm.`, {
    format: pitchSchema(),
    numPredict: 420,
  });
  let parsed = null;
  let parseError = null;
  try {
    parsed = extractJson(structured.content);
  } catch (error) {
    parseError = error.message;
  }
  await save(dir, "pitch-b.json", { ...structured, parsed, parseError });
  const freeReview = reviewPitch(free.content, dataset);
  const structuredReview = reviewPitch(structured.content, dataset);
  await save(dir, "review.json", { freeform: freeReview, structured: structuredReview });
  await save(dir, "summary.json", {
    model,
    seed,
    think: false,
    freeform: { doneReason: free.doneReason, outputTokens: free.outputTokens, promptTokens: free.promptTokens, seconds: free.seconds, tokensPerSecond: free.tokensPerSecond, promptSeconds: free.promptSeconds },
    structured: { doneReason: structured.doneReason, outputTokens: structured.outputTokens, promptTokens: structured.promptTokens, seconds: structured.seconds, tokensPerSecond: structured.tokensPerSecond, promptSeconds: structured.promptSeconds, parseError },
    processor: structured.processor || free.processor,
  });
  return { freeReview, structuredReview, free: free.content, structured: structured.content, parsed };
}

async function bench(model, label) {
  const dir = path.join(root, "runs", "bench-igpu");
  const call = await chat(model, "In one sentence, describe a paper wristband found after a school festival.", { numPredict: 64 });
  await save(dir, `${label}.json`, call);
  console.log(`${label} done=${call.doneReason} tokens=${call.outputTokens} tok/s=${call.tokensPerSecond?.toFixed(2)} prompt=${call.promptSeconds?.toFixed(2)}s processor=${call.processor.replaceAll("\n", " | ")}`);
}

const command = process.argv[2];
const model = process.argv[3] || "qwen3.5:4b";
const tag = process.argv[4] || "q4";
const isMain = process.argv[1]?.endsWith("creative.mjs");
if (!isMain) {
  // imported for reviewPitch
} else if (command === "bench") {
  bench(model, tag).catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
} else if (command === "pitch") {
  runModel(model, tag).catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
} else {
  console.error("usage: creative.mjs bench|pitch");
  process.exitCode = 1;
}
