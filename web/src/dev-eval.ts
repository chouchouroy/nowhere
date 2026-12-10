// Dev-only comparison entry. The game loader in vision.ts does not import this file.
import { pipeline } from "@huggingface/transformers";
import { OBJECTS, PLACES, SITUATIONS, readObservation } from "../../poc/phase1b/005/engine/labels.mjs";

type Rows = { label: string; score: number }[];

export async function loadEvalClassifier(id: string, dtype: string, onFile?: (file: string, total: number) => void) {
  const seen = new Map<string, number>();
  const classifier = await pipeline("zero-shot-image-classification", id, {
    dtype: dtype as "q8",
    device: "wasm",
    progress_callback: (info: { file?: string; total?: number; status?: string }) => {
      if (info.file && info.total) {
        seen.set(info.file, info.total);
        onFile?.(info.file, info.total);
      }
    },
  });
  return {
    bytes: [...seen.values()].reduce((sum, value) => sum + value, 0),
    files: [...seen.entries()].map(([file, total]) => ({ file, total })),
    classify: async (blob: Blob) => {
      const url = URL.createObjectURL(blob);
      try {
        const options = { hypothesis_template: "{}" };
        const place = await classifier(url, PLACES.map(item => item.prompt), options) as Rows;
        const objects = await classifier(url, OBJECTS.map(item => item.prompt), options) as Rows;
        const situations = await classifier(url, SITUATIONS.map(item => item.prompt), options) as Rows;
        const align = (rows: Rows, list: readonly { id: string; prompt: string }[]) =>
          list.map(item => ({ id: item.id, score: rows.find(row => row.label === item.prompt)?.score ?? 0 }));
        return readObservation(align(place, PLACES), align(objects, OBJECTS), align(situations, SITUATIONS), { alreadyShare: true });
      } finally {
        URL.revokeObjectURL(url);
      }
    },
  };
}

export async function probeSiglip(bytes: number[]) {
  const { pipeline } = await import("@huggingface/transformers");
  const out: Record<string, unknown> = {};
  try {
    const classifier = await pipeline("zero-shot-image-classification", "onnx-community/siglip2-base-patch16-224-ONNX", { dtype: "uint8", device: "wasm" });
    const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: "image/jpeg" }));
    try { out.one = await classifier(url, ["a photo inside a library"]); }
    catch (error) { out.oneError = String(error); }
    try { out.emptyTemplate = await classifier(url, ["a photo inside a library"], { hypothesis_template: "{}" }); }
    catch (error) { out.emptyTemplateError = String(error); }
    URL.revokeObjectURL(url);
  } catch (error) { out.loadError = String(error); }
  return out;
}

export async function probeSiglipLength(bytes: number[]) {
  const { pipeline } = await import("@huggingface/transformers");
  const out: Record<string, unknown> = { modelMaxBefore: null };
  const classifier = await pipeline("zero-shot-image-classification", "onnx-community/siglip2-base-patch16-224-ONNX", { dtype: "uint8", device: "wasm" }) as {
    tokenizer?: { model_max_length?: number };
    model?: { tokenizer?: { model_max_length?: number } };
    (image: string, labels: string[], options?: Record<string, unknown>): Promise<unknown>;
  };
  const tokenizer = classifier.tokenizer ?? classifier.model?.tokenizer;
  out.hasTokenizer = Boolean(tokenizer);
  out.modelMaxBefore = tokenizer?.model_max_length ?? null;
  try {
    if (tokenizer) tokenizer.model_max_length = 64;
    out.assigned = true;
  } catch (error) {
    out.assignError = error instanceof Error ? error.message : String(error);
  }
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: "image/jpeg" }));
  try {
    out.one = await classifier(url, ["a photo inside a library"], { max_length: 64, truncation: true, padding: "max_length" });
  } catch (error) {
    out.oneError = error instanceof Error ? error.message : String(error);
  } finally {
    URL.revokeObjectURL(url);
  }
  return out;
}

export async function deviceInfo() {
  const nav = navigator as Navigator & { gpu?: { requestAdapter: () => Promise<unknown> } };
  const gpu = nav.gpu ? await nav.gpu.requestAdapter() : null;
  return { webgpu: Boolean(gpu), gpu: gpu ? "adapter" : "none" };
}
