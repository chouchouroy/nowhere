import { normalizePath, planImport, readTakeoutDate, importSupport } from "../../poc/phase1b/005/engine/import-policy.mjs";
import { inspectFile, type PhotoDraft } from "./photos";
import { vaultGate } from "./vault";

export type Incoming = { file: File; relativePath: string };

export function filesFromList(list: FileList | File[]): Incoming[] {
  return [...list].map(file => ({ file, relativePath: file.webkitRelativePath || file.name }));
}

export function browserImportSupport() {
  const input = document.createElement("input");
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const picker = typeof (window as Window & { showDirectoryPicker?: unknown }).showDirectoryPicker === "function";
  return importSupport({ ios, directoryPicker: picker, webkitDirectory: "webkitdirectory" in input });
}

export type DirHandle = {
  entries: () => AsyncIterable<[string, { kind: "file" | "directory"; getFile: () => Promise<File> } & DirHandle]>;
};

export async function readDirectory(dir: DirHandle, alive: () => boolean, prefix = "", out: Incoming[] = []) {
  for await (const [name, handle] of dir.entries()) {
    if (!alive()) return out;
    const path = prefix ? `${prefix}/${name}` : name;
    if (handle.kind === "directory") await readDirectory(handle, alive, path, out);
    else out.push({ file: await handle.getFile(), relativePath: path });
    if (out.length % 40 === 0) await new Promise(resolve => setTimeout(resolve, 0));
  }
  return out;
}

async function takeoutFor(file: File | undefined, imageName: string) {
  if (!file || file.size > 1024 * 1024) return null;
  try { return readTakeoutDate(JSON.parse(await file.text()), imageName); }
  catch { return { status: "uncertain" }; }
}

export async function importImages(items: Incoming[], birthDate: string, today: string, alive: () => boolean, onProgress: (progress: { label: string; done: number; total: number }) => void) {
  const byPath = new Map(items.map(item => [normalizePath(item.relativePath), item]));
  const plan = planImport(items.map(item => ({ path: item.relativePath, name: item.file.name })));
  const drafts: PhotoDraft[] = [];
  let cursor = 0;
  const worker = async () => {
    while (cursor < plan.images.length) {
      if (!alive()) return;
      const image = plan.images[cursor];
      cursor += 1;
      const source = byPath.get(image.path);
      if (!source) continue;
      await vaultGate("inspectPhoto");
      if (!alive()) return;
      const sidecar = image.sidecar ? byPath.get(image.sidecar) : undefined;
      const takeout = await takeoutFor(sidecar?.file, image.name);
      if (!alive()) return;
      drafts.push(await inspectFile(source.file, birthDate, today, takeout));
      onProgress({ label: "사진을 읽고 있습니다", done: drafts.length, total: plan.images.length });
      await new Promise(resolve => setTimeout(resolve, 0));
    }
  };
  onProgress({ label: "파일을 살펴보고 있습니다", done: 0, total: plan.images.length });
  const width = Math.min(2, plan.images.length);
  await Promise.all(Array.from({ length: width }, worker));
  return { drafts, skipped: plan.other, sidecars: plan.sidecars };
}
