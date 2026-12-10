import { MODEL_DTYPE, MODEL_ID, OBJECTS, PLACES, SITUATIONS, TAXONOMY_VERSION, readObservation } from "../../poc/phase1b/005/engine/labels.mjs";

export const VISION_VERSION = `${MODEL_ID}:${MODEL_DTYPE}:${TAXONOMY_VERSION}`;
// Current build guard for this model file. NOWHERE-010-C measures the next model before any new cap is final.
const BUDGET = 300 * 1024 * 1024;

type Progress = { loaded: number; total: number };
type Classifier = (image: Blob) => Promise<ReturnType<typeof readObservation>>;
type Rows = { label: string; score: number }[];

let session: Promise<Classifier | null> | null = null;

export function resetVision() {
  session = null;
}

export function loadVision(onProgress?: (progress: Progress) => void) {
  if (!session) {
    session = start(onProgress).then(value => {
      if (!value) session = null;
      return value;
    });
  }
  return session;
}

async function start(onProgress?: (progress: Progress) => void): Promise<Classifier | null> {
  try {
    const { pipeline, env } = await import("@huggingface/transformers");
    env.allowLocalModels = false;
    const classifier = await pipeline("zero-shot-image-classification", MODEL_ID, {
      dtype: MODEL_DTYPE,
      device: "wasm",
      progress_callback: (info: { loaded?: number; total?: number; status?: string }) => {
        if (info.total && info.total > BUDGET) throw new Error("model file exceeds the approved size");
        if (info.loaded != null && info.total) onProgress?.({ loaded: info.loaded, total: info.total });
      },
    });
    return async (image: Blob) => {
      const url = URL.createObjectURL(image);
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
    };
  } catch {
    return null;
  }
}
