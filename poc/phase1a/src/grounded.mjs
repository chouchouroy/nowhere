import { execFile } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { anchorBrief, automaticMemorySet, humanMemorySets } from "./memory-brief.mjs";

const root = path.resolve(import.meta.dirname, "..");
const host = process.env.OLLAMA_HOST || "http://127.0.0.1:11434";
const seed = 7;
const options = { temperature: 0.8, top_p: 0.9, top_k: 40, repeat_penalty: 1.05, num_ctx: 4096, seed };

export const groundedPrompt = `You write a fictional mystery for a game.
The memories below are fixed records: the date, the age, what is visible, the place, and what the person confirmed.
Build a fictional world around those records.
Invent a strange event in the game world, a question the player has to answer, a hidden truth, the recorded detail that becomes a clue, and how that clue means something new once the truth is known.
A recorded object or place may take on a new role in the fiction. Add new fictional events freely.
Do not say the photograph contains an object, a count, a place, or a confirmed action that the record does not contain.
Return one JSON object with event, question, truth, clueMemoryId, clueDetail, and reinterpretation.`;

function schema() {
  return {
    type: "object",
    additionalProperties: false,
    required: ["event", "question", "truth", "clueMemoryId", "clueDetail", "reinterpretation"],
    properties: {
      event: { type: "string" },
      question: { type: "string" },
      truth: { type: "string" },
      clueMemoryId: { type: "string" },
      clueDetail: { type: "string" },
      reinterpretation: { type: "string" },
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

function runnerMemory() {
  return new Promise((resolve) => {
    execFile(
      "powershell",
      ["-NoProfile", "-Command", "(Get-Process llama-server -ErrorAction SilentlyContinue | Measure-Object WorkingSet64 -Maximum).Maximum"],
      { timeout: 15000 },
      (error, stdout) => {
        const value = Number(String(stdout || "").trim());
        resolve(!error && Number.isFinite(value) ? Math.round(value / 1024 / 1024) : null);
      },
    );
  });
}

function ollamaPs() {
  const exe = process.env.OLLAMA_EXE || path.join(process.env.LOCALAPPDATA || "", "Programs", "Ollama", "ollama.exe");
  return new Promise((resolve) => {
    execFile(exe, ["ps"], { timeout: 15000 }, (error, stdout) => resolve(error ? "" : stdout));
  });
}

async function chat(model, content, { think, numPredict }) {
  const started = Date.now();
  const response = await fetch(`${host}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      stream: true,
      think: Boolean(think),
      format: schema(),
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
  const loadNs = meta.load_duration ?? null;
  return {
    content: text,
    thinking,
    doneReason: meta.done_reason || null,
    promptTokens: meta.prompt_eval_count ?? null,
    outputTokens: meta.eval_count ?? null,
    promptSeconds: promptNs ? promptNs / 1e9 : null,
    evalSeconds: evalNs ? evalNs / 1e9 : null,
    loadSeconds: loadNs ? loadNs / 1e9 : null,
    tokensPerSecond: meta.eval_count && evalNs ? meta.eval_count / (evalNs / 1e9) : null,
    seconds: (Date.now() - started) / 1000,
    processor: await ollamaPs(),
    runnerWorkingSetMb: await runnerMemory(),
  };
}

async function save(dir, name, value) {
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, name), typeof value === "string" ? value : JSON.stringify(value, null, 2), "utf8");
}

function realitySnapshot(english, korean, ids) {
  return ids.map((id) => {
    const source = korean.memories.find((memory) => memory.id === id);
    const translated = english.memories.find((memory) => memory.id === id);
    return {
      id,
      date: source.capturedAt,
      age: source.ageAtCapture,
      placeKo: source.placeLabel,
      visualKo: source.visual,
      objectsKo: source.objects,
      situationKo: source.situation,
      userStatementKo: source.userStatement,
      placeEn: translated.placeLabel,
      visualEn: translated.visual,
      objectsEn: translated.objects,
    };
  });
}

async function runSet(model, tag, set, english, korean, { think = false, numPredict = 420 } = {}) {
  const brief = anchorBrief(english, set.memoryIds);
  const dir = path.join(root, "runs", `e-${tag}-${set.id}${think ? "-think" : ""}`);
  const prompt = `${groundedPrompt}\n\n${brief}`;
  await save(dir, "prompt.txt", prompt);
  await save(dir, "set.json", set);
  await save(dir, "reality.json", realitySnapshot(english, korean, set.memoryIds));
  console.log(`${tag} ${set.id} think=${think} start`);
  const call = await chat(model, prompt, { think, numPredict });
  let parsed = null;
  let parseError = null;
  try {
    parsed = extractJson(call.content);
  } catch (error) {
    parseError = error.message;
  }
  await save(dir, "output.json", { ...call, parsed, parseError });
  console.log(`${tag} ${set.id} done=${call.doneReason} tokens=${call.outputTokens} tok/s=${call.tokensPerSecond?.toFixed?.(2)} load=${call.loadSeconds} wall=${call.seconds.toFixed(1)} parsed=${Boolean(parsed)}`);
  return { set: set.id, parseError, doneReason: call.doneReason, outputTokens: call.outputTokens, seconds: call.seconds, tokensPerSecond: call.tokensPerSecond, loadSeconds: call.loadSeconds, promptSeconds: call.promptSeconds, runnerWorkingSetMb: call.runnerWorkingSetMb };
}

async function main() {
  const korean = JSON.parse(await readFile(path.join(root, "memories", "dataset-a.json"), "utf8"));
  const english = JSON.parse(await readFile(path.join(root, "memories", "dataset-a.en.json"), "utf8"));
  const sets = [...humanMemorySets, automaticMemorySet(korean)];
  const only = process.argv[2];
  const models = only ? [[only, process.argv[3] || "one"]] : [
    ["qwen3.5:4b", "q4"],
    ["gemma4:e4b", "e4b"],
  ];
  const summary = [];
  for (const [model, tag] of models) {
    for (const set of sets) {
      try {
        summary.push({ model, ...(await runSet(model, tag, set, english, korean)) });
      } catch (error) {
        summary.push({ model, set: set.id, error: error.message });
        console.error(`${tag} ${set.id} failed`, error.message);
      }
    }
  }
  if (!only) {
    try {
      summary.push({ model: "qwen3.5:4b", mode: "think", ...(await runSet("qwen3.5:4b", "q4", sets[0], english, korean, { think: true, numPredict: 700 })) });
    } catch (error) {
      summary.push({ model: "qwen3.5:4b", mode: "think", set: sets[0].id, error: error.message });
    }
  }
  await save(path.join(root, "runs", "e-summary"), "summary.json", {
    processorPlan: "OLLAMA_IGPU_ENABLE=1 for this process only",
    shortBenchmark: "Earlier warm 4B sentence: CPU 8.32 tok/s, GPU 12.19 tok/s. This file is the creative workload.",
    runs: summary,
  });
  console.log("grounded done");
}

const isMain = process.argv[1]?.endsWith("grounded.mjs");
if (isMain) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
