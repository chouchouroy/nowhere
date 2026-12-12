import { inspectFile, type PhotoDraft } from "./photos";

export type PickKind = "selected" | "cancelled" | "denied" | "unselected" | "empty" | "failed";

export type PickResult = {
  kind: PickKind;
  distinguishable: boolean;
  file?: File;
  files?: File[];
};

export type InspectedPick = {
  kind: PickKind | "ready" | "unsupported" | "too_large" | "decode_error";
  distinguishable: boolean;
  draft?: PhotoDraft;
  reason?: string;
};

const ACCEPT = "image/jpeg,image/png,image/webp,image/heic,image/heif,image/*";

export function pickPhotoFromSystem(options: { capture?: boolean; signal?: AbortSignal } = {}): Promise<PickResult> {
  return new Promise(resolve => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ACCEPT;
    input.multiple = false;
    if (options.capture) input.setAttribute("capture", "environment");
    input.setAttribute("aria-hidden", "true");
    input.style.position = "fixed";
    input.style.left = "-9999px";
    document.body.appendChild(input);

    let settled = false;
    const finish = (result: PickResult) => {
      if (settled) return;
      settled = true;
      options.signal?.removeEventListener("abort", onAbort);
      window.removeEventListener("focus", onFocus);
      input.remove();
      resolve(result);
    };
    const onAbort = () => finish({ kind: "unselected", distinguishable: false });
    if (options.signal?.aborted) { onAbort(); return; }
    options.signal?.addEventListener("abort", onAbort, { once: true });

    const onFocus = () => {
      window.setTimeout(() => {
        if (settled) return;
        if (!input.files || input.files.length === 0) finish({ kind: "cancelled", distinguishable: false });
      }, 400);
    };

    input.addEventListener("change", () => {
      const files = input.files ? [...input.files] : [];
      if (!files.length) finish({ kind: "empty", distinguishable: true });
      else finish({ kind: "selected", distinguishable: true, file: files[0], files });
    });
    input.addEventListener("cancel", () => finish({ kind: "cancelled", distinguishable: true }));
    input.addEventListener("error", () => finish({ kind: "failed", distinguishable: false }));

    try {
      input.click();
      window.addEventListener("focus", onFocus);
    } catch (error) {
      const name = error instanceof DOMException ? error.name : "";
      if (name === "NotAllowedError" || name === "SecurityError") finish({ kind: "denied", distinguishable: true });
      else finish({ kind: "failed", distinguishable: false });
    }
  });
}

export async function inspectPickedFile(file: File, birthDate: string, today: string): Promise<InspectedPick> {
  try {
    const draft = await inspectFile(file, birthDate, today);
    if (draft.status === "ready") return { kind: "ready", distinguishable: true, draft };
    const reason = draft.status === "unsupported"
      ? "이 형식은 열 수 없습니다. JPEG, PNG, WebP를 골라 주세요."
      : draft.status === "too_large"
        ? "파일이 너무 큽니다."
        : "사진을 열지 못했습니다.";
    return { kind: draft.status, distinguishable: true, draft, reason };
  } catch (error) {
    const name = error instanceof DOMException ? error.name : "";
    if (name === "NotAllowedError" || name === "SecurityError") {
      return { kind: "denied", distinguishable: true, reason: "사진을 열 수 없습니다." };
    }
    return { kind: "decode_error", distinguishable: true, reason: "사진을 열지 못했습니다." };
  }
}

export function pickFailureMessage(kind: string, distinguishable: boolean) {
  if (kind === "denied" && distinguishable) return "사진을 열 수 없습니다. 다시 고르거나 나중에 이어갈 수 있습니다.";
  if (kind === "cancelled" || kind === "unselected" || kind === "empty" || kind === "denied") {
    return "사진을 고르지 않았습니다. 다시 고르거나 저장한 뒤 멈출 수 있습니다.";
  }
  if (kind === "unsupported") return "이 형식은 열 수 없습니다. JPEG, PNG, WebP를 골라 주세요.";
  if (kind === "too_large") return "파일이 너무 큽니다.";
  if (kind === "decode_error" || kind === "failed") return "사진을 열지 못했습니다. 다시 고르거나 저장한 뒤 멈출 수 있습니다.";
  return "사진을 고르지 않았습니다.";
}
