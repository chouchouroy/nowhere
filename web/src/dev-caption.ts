// Dev-only caption runners. vision.ts does not import this file.
// Florence follows the ONNX model card plus the Transformers.js WebGPU dtype example.
// SmolVLM follows the official web benchmark: revision, q4 modules, chat template, generate.
import {
  AutoModelForVision2Seq,
  AutoProcessor,
  AutoTokenizer,
  Florence2ForConditionalGeneration,
  RawImage,
  type Florence2Processor,
} from "@huggingface/transformers";

type FileTotal = { file: string; total: number };

function track(onFile?: (file: string, total: number) => void) {
  const seen = new Map<string, number>();
  return {
    seen,
    progress_callback(info: { status?: string; file?: string; total?: number }) {
      if (info?.file && info.total) {
        seen.set(info.file, info.total);
        onFile?.(info.file, info.total);
      }
    },
    files(): FileTotal[] {
      return [...seen.entries()].map(([file, total]) => ({ file, total }));
    },
    bytes() {
      return [...seen.values()].reduce((sum, value) => sum + value, 0);
    },
  };
}

const FLORENCE_ID = "onnx-community/Florence-2-base-ft";
const FLORENCE_DTYPE = {
  embed_tokens: "fp16",
  vision_encoder: "fp16",
  encoder_model: "q4",
  decoder_model_merged: "q4",
} as const;

export async function loadFlorence(device: "webgpu" | "wasm") {
  const files = track();
  const model = await Florence2ForConditionalGeneration.from_pretrained(FLORENCE_ID, {
    dtype: FLORENCE_DTYPE,
    device,
    progress_callback: files.progress_callback,
  });
  const processor = await AutoProcessor.from_pretrained(FLORENCE_ID, {
    progress_callback: files.progress_callback,
  }) as Florence2Processor;
  const tokenizer = await AutoTokenizer.from_pretrained(FLORENCE_ID, {
    progress_callback: files.progress_callback,
  });
  return {
    id: FLORENCE_ID,
    device,
    dtype: FLORENCE_DTYPE,
    bytes: files.bytes(),
    files: files.files(),
    async tasks(blob: Blob, tasks: string[]) {
      const image = await RawImage.fromBlob(blob);
      const outputs: Record<string, unknown> = {};
      for (const task of tasks) {
        const prompts = processor.construct_prompts(task);
        const textInputs = tokenizer(prompts);
        const visionInputs = await processor(image);
        const generated = await model.generate({
          ...textInputs,
          ...visionInputs,
          max_new_tokens: task.includes("DETAILED") || task === "<OD>" ? 128 : 48,
        });
        const text = tokenizer.batch_decode(generated as number[][], { skip_special_tokens: false })[0];
        outputs[task] = processor.post_process_generation(text, task, image.size);
      }
      return outputs;
    },
  };
}

const SMOL_ID = "HuggingFaceTB/SmolVLM-256M-Instruct";
const SMOL_REVISION = "refs/pr/11";
const SMOL_DTYPE = {
  embed_tokens: "q4",
  vision_encoder: "q4",
  decoder_model_merged: "q4",
} as const;

const STRUCTURED_PROMPT = [
  "Reply with one JSON object and no other text.",
  "place must be one of: home, classroom, schoolyard, school_gym, library, park, cafe, restaurant, office, warehouse, street, bus, station, beach, market, convenience_store, print_shop, radio_booth, hospital_corridor, unknown.",
  "objects is an array of visible things, using book, bag, bicycle, car, toy, food, cup, letter, ticket, instrument, sports, album when they fit, otherwise a short English noun.",
  "actions is an array of visible actions, or empty.",
  "event is one of birthday, wedding, graduation, meal, sports, travel, ceremony, market, unknown.",
  "weather is one of rain, snow, clear, indoor, unknown.",
  "time is one of day, night, unknown.",
  "Do not state a name, job, family relation, disease, death, divorce, or emotion as a fact.",
].join(" ");

export async function loadSmol(device: "webgpu" | "wasm", modelId = SMOL_ID, revision = SMOL_REVISION) {
  const files = track();
  const processor = await AutoProcessor.from_pretrained(modelId, {
    revision,
    progress_callback: files.progress_callback,
  });
  const model = await AutoModelForVision2Seq.from_pretrained(modelId, {
    dtype: SMOL_DTYPE,
    device,
    revision,
    progress_callback: files.progress_callback,
  });
  async function ask(blob: Blob, prompt: string, maxNewTokens: number) {
    const image = await RawImage.fromBlob(blob);
    const messages = [{
      role: "user",
      content: [
        { type: "image" },
        { type: "text", text: prompt },
      ],
    }];
    const text = processor.apply_chat_template(messages, { add_generation_prompt: true, tokenize: false });
    const inputs = await processor(text, [image], { do_image_splitting: true });
    const generated = await model.generate({
      ...inputs,
      max_new_tokens: maxNewTokens,
    });
    const decoded = processor.batch_decode(generated as number[][], { skip_special_tokens: true });
    return Array.isArray(decoded) ? decoded[0] : String(decoded);
  }
  return {
    id: modelId,
    revision,
    device,
    dtype: SMOL_DTYPE,
    bytes: files.bytes(),
    files: files.files(),
    describe: (blob: Blob) => ask(blob, "Can you describe this image?", 96),
    structured: (blob: Blob) => ask(blob, STRUCTURED_PROMPT, 160),
  };
}

export async function deviceInfo() {
  const nav = navigator as Navigator & { gpu?: { requestAdapter: () => Promise<unknown> } };
  const gpu = nav.gpu ? await nav.gpu.requestAdapter() : null;
  return { webgpu: Boolean(gpu), gpu: gpu ? "adapter" : "none" };
}
