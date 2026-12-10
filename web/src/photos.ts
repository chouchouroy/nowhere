import exifr from "exifr";
import { sha256Bytes } from "../../poc/phase1b/005/engine/sha256.mjs";
import { dHash, laplacianVariance } from "../../poc/phase1b/005/engine/select.mjs";
import { interpretCapture } from "../../poc/phase1b/005/engine/life.mjs";
import { chooseCapture } from "../../poc/phase1b/005/engine/import-policy.mjs";

export type PhotoDraft = {
  id: string;
  name: string;
  status: "ready" | "unsupported" | "too_large" | "decode_error";
  type: string;
  capturedAt?: string | null;
  capturedClock?: string | null;
  timePrecision?: "instant" | "day" | "year" | "missing";
  timeZone?: "unspecified";
  dateUncertainty?: string;
  stage?: string | null;
  age?: number | null;
  ownLife?: boolean;
  dateSource?: "exif" | "user_confirmed" | "takeout_photo_taken" | "missing";
  phash?: string;
  sharpness?: number;
  hash?: string;
  width?: number;
  height?: number;
  blob?: Blob;
};

const TYPES: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", heic: "image/heic", heif: "image/heif" };
const SUPPORTED = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_BYTES = 40 * 1024 * 1024;

function fileType(file: File) {
  if (file.type) return file.type.toLowerCase();
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  return TYPES[ext] ?? "";
}

function exifClock(value: unknown) {
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) return null;
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  const hours = String(value.getHours()).padStart(2, "0");
  const minutes = String(value.getMinutes()).padStart(2, "0");
  const seconds = String(value.getSeconds()).padStart(2, "0");
  const dated = `${value.getFullYear()}-${month}-${day}`;
  const hasClock = hours + minutes + seconds !== "000000" || value.getMilliseconds() !== 0;
  return { capturedAt: dated, capturedClock: hasClock ? `${hours}:${minutes}:${seconds}` : null, timePrecision: hasClock ? "instant" as const : "day" as const, timeZone: "unspecified" as const };
}

function gray(image: ImageBitmap, width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(image, 0, 0, width, height);
  const data = context.getImageData(0, 0, width, height).data;
  const pixels = new Uint8Array(width * height);
  for (let index = 0; index < pixels.length; index++) {
    const offset = index * 4;
    pixels[index] = Math.round(data[offset] * 0.299 + data[offset + 1] * 0.587 + data[offset + 2] * 0.114);
  }
  return pixels;
}

async function displayBlob(image: ImageBitmap) {
  const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", 0.85));
  return blob;
}

export async function inspectFile(file: File, birthDate: string, today: string, takeout: { status?: string; capturedAt?: string } | null = null): Promise<PhotoDraft> {
  const type = fileType(file);
  if (!SUPPORTED.has(type)) return { id: "unsupported:" + file.name + ":" + file.size, name: file.name, status: "unsupported", type: type || "unknown" };
  if (file.size > MAX_BYTES) return { id: "large:" + file.name, name: file.name, status: "too_large", type };
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const hash = sha256Bytes(bytes);
    const id = "sha256:" + hash;
    let clock: ReturnType<typeof exifClock> = null;
    try {
      const exif = await exifr.parse(bytes, { pick: ["DateTimeOriginal", "CreateDate"] });
      clock = exifClock(exif?.DateTimeOriginal) ?? exifClock(exif?.CreateDate);
    } catch { clock = null; }
    const chosen = chooseCapture({ exif: clock?.capturedAt ?? null, takeout, fileModified: new Date(file.lastModified).toISOString() });
    const when = interpretCapture({ exifDate: chosen.capturedAt, birthDate, today, mtime: null });
    const bitmap = await createImageBitmap(new Blob([bytes], { type }), { imageOrientation: "from-image" });
    const tiny = gray(bitmap, 9, 8);
    const sample = gray(bitmap, 64, 64);
    const blob = await displayBlob(bitmap);
    const width = bitmap.width;
    const height = bitmap.height;
    bitmap.close();
    if (!tiny || !sample || !blob) return { id, name: file.name, status: "decode_error", type };
    return {
      id, name: file.name, status: "ready", type, hash, width, height, blob,
      capturedAt: when.capturedAt, capturedClock: chosen.dateSource === "exif" ? clock?.capturedClock ?? null : null, timePrecision: chosen.dateSource === "exif" ? clock?.timePrecision ?? "missing" : when.dateUncertainty === "exact" ? "day" : when.dateUncertainty === "year" ? "year" : "missing", timeZone: "unspecified", dateUncertainty: when.dateUncertainty, dateSource: when.dateUncertainty === "exact" ? chosen.dateSource === "takeout_photo_taken" ? "takeout_photo_taken" : "exif" : "missing", stage: when.stage,
      age: when.age, ownLife: when.ownLife, phash: dHash(tiny), sharpness: laplacianVariance(sample, 64, 64),
    };
  } catch {
    return { id: "error:" + file.name + ":" + file.size, name: file.name, status: "decode_error", type };
  }
}
