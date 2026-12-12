export type Derivative =
  | "none"
  | "mono"
  | "sepia"
  | "film"
  | "grade"
  | "focus"
  | "printFrame"
  | "parallax"
  | "phoneScreen"
  | "monitor"
  | "viewfinder";

export type DerivativeView = {
  filter: string;
  frame: Derivative;
  objectFit: "contain";
  label: string;
};

const FILTERS: Record<Derivative, string> = {
  none: "none",
  mono: "grayscale(1)",
  sepia: "sepia(0.72)",
  film: "sepia(0.28) contrast(1.06) saturate(0.86)",
  grade: "saturate(1.08) contrast(1.04) brightness(1.02)",
  focus: "blur(1.6px)",
  printFrame: "none",
  parallax: "none",
  phoneScreen: "none",
  monitor: "contrast(1.05) saturate(0.92)",
  viewfinder: "none",
};

export function derivativeStyle(kind: Derivative = "none"): DerivativeView {
  return {
    filter: FILTERS[kind] ?? "none",
    frame: kind,
    objectFit: "contain",
    label: kind === "none" ? "필터 없는 표시본" : "표시용 연출",
  };
}

export function unfilteredDisplayUrl(blob: Blob) {
  return URL.createObjectURL(blob);
}

export async function renderDerivative(blob: Blob, kind: Derivative = "none"): Promise<Blob> {
  const bitmap = await createImageBitmap(blob, { imageOrientation: "from-image" });
  const pad = kind === "printFrame" ? Math.round(Math.max(bitmap.width, bitmap.height) * 0.06) : 0;
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width + pad * 2;
  canvas.height = bitmap.height + pad * 2;
  const context = canvas.getContext("2d");
  if (!context) {
    bitmap.close();
    return blob;
  }
  if (kind === "printFrame") {
    context.fillStyle = "#f7f1e4";
    context.fillRect(0, 0, canvas.width, canvas.height);
  }
  context.filter = FILTERS[kind] ?? "none";
  context.drawImage(bitmap, pad, pad);
  bitmap.close();
  const out = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", 0.85));
  return out ?? blob;
}

export async function recoverUnfilteredDisplay(blob: Blob) {
  return blob;
}
