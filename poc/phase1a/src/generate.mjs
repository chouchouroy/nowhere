import { execFile } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { buildScaffold } from "./scaffold.mjs";
import {
  approachAOneshot,
  approachAPackage,
  approachAPackageEn,
  approachAPlan,
  approachAPlanEn,
  approachBPackage,
  approachCPlanEn,
  localizeKo,
  repairPrompt,
  repairPromptEn,
} from "./prompts.mjs";
import { validatePackage } from "./validate.mjs";
import { attachKoreanDisplay, missingDisplayIds } from "./locale.mjs";

const root = path.resolve(import.meta.dirname, "..");
const ollamaExe = process.env.OLLAMA_EXE || path.join(process.env.LOCALAPPDATA || "", "Programs", "Ollama", "ollama.exe");
const host = process.env.OLLAMA_HOST || "http://127.0.0.1:11434";
const datasets = {
  A: "dataset-a.json",
  B: "dataset-b.json",
  C: "dataset-c.json",
};

const SHARED_OPTIONS = {
  temperature: 0.8,
  top_p: 0.9,
  top_k: 40,
  repeat_penalty: 1.05,
  num_ctx: 12288,
};

function argValue(flag) {
  const index = process.argv.indexOf(flag);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

async function loadDataset(letter) {
  const file = datasets[letter];
  if (!file) throw new Error(`알 수 없는 데이터셋 ${letter}`);
  return JSON.parse(await readFile(path.join(root, "memories", file), "utf8"));
}

function extractJson(text) {
  const stripped = String(text || "").replace(/<think>[\s\S]*?<\/think>/g, "").trim();
  const start = stripped.indexOf("{");
  const end = stripped.lastIndexOf("}");
  if (start < 0 || end <= start) {
    const error = new Error("JSON 객체가 없다");
    error.raw = stripped.slice(0, 2000);
    throw error;
  }
  try {
    return JSON.parse(stripped.slice(start, end + 1));
  } catch (cause) {
    const error = new Error(`JSON 파싱 실패: ${cause.message}`);
    error.raw = stripped.slice(start, start + 2000);
    throw error;
  }
}

function ramSample() {
  return new Promise((resolve) => {
    execFile(
      "powershell",
      [
        "-NoProfile",
        "-Command",
        "Get-Process | Where-Object { $_.ProcessName -like 'ollama*' } | Measure-Object WorkingSet64 -Sum | Select-Object -ExpandProperty Sum",
      ],
      { timeout: 15000 },
      (error, stdout) => {
        const value = Number(String(stdout || "").trim());
        resolve(!error && Number.isFinite(value) ? Math.round(value / 1024 / 1024) : null);
      },
    );
  });
}

function ollamaPs() {
  return new Promise((resolve) => {
    execFile(ollamaExe, ["ps"], { timeout: 15000 }, (error, stdout) => {
      resolve(error ? "" : stdout);
    });
  });
}

function asArray(value) {
  if (Array.isArray(value)) return value;
  if (value && typeof value === "object") return Object.values(value);
  return [];
}

export function coercePackage(input) {
  const changes = [];
  const pkg = structuredClone(input);
  if (pkg.mystery && typeof pkg.mystery === "object" && !pkg.masterStory) {
    pkg.masterStory = {
      mystery: pkg.mystery.centralQuestion || JSON.stringify(pkg.mystery),
      summary: pkg.masterSummary?.narrativeArc || "",
    };
    changes.push("plan-shaped mystery moved toward masterStory");
  }
  if (pkg.masterStory && typeof pkg.masterStory.mystery === "object") {
    pkg.masterStory.mystery = pkg.masterStory.mystery.centralQuestion || JSON.stringify(pkg.masterStory.mystery);
    changes.push("masterStory.mystery object stringified");
  }
  for (const key of ["chapters", "characters", "timeline", "foreshadowing", "reveals", "assertions"]) {
    if (pkg[key] && !Array.isArray(pkg[key])) {
      pkg[key] = asArray(pkg[key]);
      changes.push(`${key} object to array`);
    }
  }
  for (const chapter of pkg.chapters || []) {
    if (chapter.scenes && !Array.isArray(chapter.scenes)) {
      chapter.scenes = asArray(chapter.scenes);
      changes.push(`${chapter.id || "chapter"}.scenes object to array`);
    }
  }
  if (pkg.hidden?.scenes && !Array.isArray(pkg.hidden.scenes)) {
    pkg.hidden.scenes = asArray(pkg.hidden.scenes);
    changes.push("hidden.scenes object to array");
  }
  return { pkg, changes };
}

async function chat(model, content, seed, numPredict) {
  const peaks = [];
  const timer = setInterval(() => {
    ramSample().then((value) => {
      if (value != null) peaks.push(value);
    });
  }, 4000);
  const started = Date.now();
  const chunks = [];
  let thinking = "";
  let meta = {};
  try {
    const response = await fetch(`${host}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        stream: true,
        format: "json",
        think: false,
        messages: [{ role: "user", content }],
        options: { ...SHARED_OPTIONS, seed, num_predict: numPredict },
      }),
      signal: AbortSignal.timeout(20 * 60 * 1000),
    });
    if (!response.ok) {
      const body = await response.text();
      throw new Error(body || `Ollama HTTP ${response.status}`);
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";
      for (const line of lines) {
        if (!line.trim()) continue;
        const event = JSON.parse(line);
        if (event.message?.content) chunks.push(event.message.content);
        if (event.message?.thinking) thinking += event.message.thinking;
        if (event.done) meta = event;
      }
    }
    const seconds = (Date.now() - started) / 1000;
    return {
      content: chunks.join(""),
      thinking,
      seconds,
      promptTokens: meta.prompt_eval_count ?? null,
      outputTokens: meta.eval_count ?? null,
      totalNs: meta.total_duration ?? null,
      loadNs: meta.load_duration ?? null,
      promptNs: meta.prompt_eval_duration ?? null,
      evalNs: meta.eval_duration ?? null,
      peakRamMb: peaks.length ? Math.max(...peaks) : await ramSample(),
      processor: await ollamaPs(),
    };
  } finally {
    clearInterval(timer);
  }
}

async function save(dir, name, value) {
  await mkdir(dir, { recursive: true });
  const text = typeof value === "string" ? value : JSON.stringify(value, null, 2);
  await writeFile(path.join(dir, name), text, "utf8");
}

function planUsable(plan) {
  if (!plan || typeof plan !== "object") return false;
  const chapters = Array.isArray(plan.chapters) ? plan.chapters : plan.chapters && typeof plan.chapters === "object" ? Object.values(plan.chapters) : [];
  return chapters.length >= 2 && (plan.mystery || plan.masterSummary || plan.masterStory);
}

async function runPackageAttempts(dir, dataset, model, seed, firstPrompt, label, repairBuilder = repairPrompt) {
  const attempts = [];
  let pkg = null;
  let validation = null;
  let prompt = firstPrompt;
  for (let index = 0; index < 3; index += 1) {
    console.log(`${label} attempt ${index} start`);
    const call = await chat(model, prompt, seed, 3200);
    let parsed = null;
    let parseError = null;
    try {
      parsed = extractJson(call.content);
    } catch (error) {
      parseError = error.message;
    }
    let coercion = [];
    if (parsed) {
      const raw = validatePackage(parsed, dataset);
      const shaped = coercePackage(parsed);
      coercion = shaped.changes;
      validation = shaped.changes.length ? validatePackage(shaped.pkg, dataset) : raw;
      validation.rawOk = raw.ok;
      validation.coercion = coercion;
      if (shaped.changes.length) parsed = shaped.pkg;
    } else {
      validation = { ok: false, rawOk: false, errors: [{ code: "json", detail: parseError }], warnings: [], coercion };
    }
    const record = {
      index,
      label,
      parseError,
      rawOk: Boolean(validation.rawOk),
      coerced: coercion,
      ok: validation.ok,
      errorCount: validation.errors.length,
      warningCount: validation.warnings.length,
      seconds: call.seconds,
      promptTokens: call.promptTokens,
      outputTokens: call.outputTokens,
      peakRamMb: call.peakRamMb,
      processor: call.processor,
      totalNs: call.totalNs,
      loadNs: call.loadNs,
      promptNs: call.promptNs,
      evalNs: call.evalNs,
      hadThinking: Boolean(call.thinking),
    };
    attempts.push(record);
    console.log(`${label} attempt ${index} ok=${record.ok} raw=${record.rawOk} tokens=${record.outputTokens} seconds=${record.seconds.toFixed(1)}`);
    await save(dir, `attempt-${index}-call.json`, { ...record, content: call.content, thinking: call.thinking });
    if (parsed) await save(dir, `attempt-${index}-package.json`, parsed);
    await save(dir, `attempt-${index}-validation.json`, validation);
    if (validation.ok) {
      pkg = parsed;
      break;
    }
    if (index === 2) break;
    prompt = repairBuilder(dataset, parsed || { raw: call.content.slice(0, 4000) }, validation.errors);
    await save(dir, `repair-${index + 1}-prompt.txt`, prompt);
  }
  return { attempts, pkg, validation };
}

async function runOne(spec) {
  const dir = path.join(root, "runs", spec.id);
  const dataset = await loadDataset(spec.dataset);
  const language = spec.language || "ko";
  const repairBuilder = language === "en-ko" ? repairPromptEn : repairPrompt;
  await save(dir, "config.json", { ...spec, language, sharedOptions: SHARED_OPTIONS, think: false, format: "json", host });
  let plan = null;
  let planAttempts = [];
  if (spec.approach === "A-staged") {
    let prompt = language === "ko" ? approachAPlan(dataset) : language === "mixed" ? approachCPlanEn(dataset) : approachAPlanEn(dataset);
    await save(dir, "stage1-prompt.txt", prompt);
    for (let index = 0; index < 2; index += 1) {
      console.log(`${spec.id} stage1 attempt ${index} start`);
      const call = await chat(spec.model, prompt, spec.seed, 1400);
      let parsed = null;
      let parseError = null;
      try {
        parsed = extractJson(call.content);
      } catch (error) {
        parseError = error.message;
      }
      planAttempts.push({
        index,
        parseError,
        usable: planUsable(parsed),
        seconds: call.seconds,
        promptTokens: call.promptTokens,
        outputTokens: call.outputTokens,
        peakRamMb: call.peakRamMb,
        processor: call.processor,
      });
      await save(dir, `stage1-attempt-${index}.json`, { content: call.content, parsed, parseError });
      if (planUsable(parsed)) {
        plan = parsed;
        break;
      }
      prompt = language === "ko"
        ? `이전 설계 JSON을 고치라. mystery와 서로 다른 생애 챕터 둘이 필요하다. JSON만 출력하라.\n오류: ${parseError || "chapters가 2개 미만"}\n이전:\n${call.content.slice(0, 4000)}`
        : `Repair the design JSON. It needs mystery and two different life-stage chapters. JSON only.\nError: ${parseError || "fewer than 2 chapters"}\nPrevious:\n${call.content.slice(0, 4000)}`;
    }
    if (!plan) plan = { mystery: "설계 생성 실패", chapters: [] };
  }

  let firstPrompt;
  if (spec.approach === "A-staged") {
    if (language === "en-ko") firstPrompt = approachAPackageEn(dataset, plan);
    else firstPrompt = approachAPackage(dataset, plan);
  } else if (spec.approach === "A-oneshot") {
    firstPrompt = approachAOneshot(dataset);
  } else if (spec.approach === "B") {
    firstPrompt = approachBPackage(dataset, buildScaffold(dataset));
    await save(dir, "scaffold.json", buildScaffold(dataset));
  } else {
    throw new Error(`알 수 없는 접근 ${spec.approach}`);
  }
  await save(dir, "package-prompt.txt", firstPrompt);
  const result = await runPackageAttempts(dir, dataset, spec.model, spec.seed, firstPrompt, spec.approach, repairBuilder);
  let localization = null;
  if (language === "en-ko" && result.pkg) {
    const before = result.pkg;
    const call = await chat(spec.model, localizeKo(dataset, before), spec.seed, 2800);
    let parsed = null;
    let parseError = null;
    try {
      parsed = extractJson(call.content);
    } catch (error) {
      parseError = error.message;
    }
    const missing = parsed ? missingDisplayIds(before, parsed) : ["parse"];
    const attached = parsed ? attachKoreanDisplay(before, parsed) : null;
    localization = {
      parseError,
      missing,
      canonicalUnchanged: attached ? attached.unchanged : false,
      seconds: call.seconds,
      promptTokens: call.promptTokens,
      outputTokens: call.outputTokens,
      peakRamMb: call.peakRamMb,
    };
    await save(dir, "localization.json", { ...localization, content: call.content, parsed });
    if (attached?.unchanged && missing.length === 0) result.pkg = attached.pkg;
  }
  const first = result.attempts[0];
  const summary = {
    id: spec.id,
    model: spec.model,
    approach: spec.approach,
    language,
    dataset: spec.dataset,
    datasetId: dataset.id,
    seed: spec.seed,
    planAttempts,
    rawFirstPassOk: Boolean(first?.rawOk),
    firstPassOk: Boolean(first?.ok),
    repairedOk: result.attempts.some((attempt) => attempt.ok),
    repairCount: Math.max(0, result.attempts.length - 1),
    localization,
    attempts: result.attempts,
    finalErrorCodes: result.validation?.errors?.map((error) => error.code) || [],
    finalWarnings: result.validation?.warnings || [],
    status: result.pkg ? "schema_pass" : "schema_fail",
  };
  if (result.pkg) await save(path.join(dir, "final"), "package.json", result.pkg);
  await save(path.join(dir, "final"), "validation.json", result.validation);
  await save(dir, "summary.json", summary);
  console.log(`${spec.id} ${summary.status} repairs=${summary.repairCount} seconds=${result.attempts.reduce((sum, attempt) => sum + attempt.seconds, 0).toFixed(1)}`);
  return summary;
}

async function showModel(model) {
  const response = await fetch(`${host}/api/show`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: model }),
  });
  const body = await response.json();
  await save(path.join(root, "runs"), `model-${model.replaceAll(":", "-")}.json`, {
    model,
    parameters: body.parameters,
    details: body.details,
    modifiedAt: body.modified_at,
    capabilities: body.capabilities,
  });
}

const only = argValue("--run");
const queue = JSON.parse(await readFile(path.join(root, "queue.json"), "utf8"));
const selected = only ? queue.filter((item) => item.id === only) : queue;
if (!selected.length) throw new Error(`실행 항목이 없다: ${only || "queue"}`);
const seen = new Set();
for (const item of selected) {
  if (!seen.has(item.model)) {
    await showModel(item.model);
    seen.add(item.model);
  }
  try {
    await runOne(item);
  } catch (error) {
    const dir = path.join(root, "runs", item.id);
    await save(dir, "summary.json", {
      id: item.id,
      model: item.model,
      approach: item.approach,
      dataset: item.dataset,
      seed: item.seed,
      status: "runtime_error",
      error: error.message,
    });
    console.error(`${item.id} runtime_error ${error.message}`);
  }
}
