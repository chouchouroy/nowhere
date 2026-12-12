// Photo import decisions shared by the browser and the node tests.
// A file's modified time is never a capture date. Album pickers and file folders are different inputs.

export function normalizePath(value) {
  return String(value ?? "").replaceAll("\\", "/").replace(/^\.\//, "");
}

export function isImageName(name) {
  return /\.(jpe?g|png|webp|heic|heif)$/i.test(String(name ?? ""));
}

export function isSidecarPath(path) {
  return String(path ?? "").toLowerCase().endsWith(".json");
}

export function planImport(items) {
  const json = new Set();
  const images = [];
  let other = 0;
  for (const item of items ?? []) {
    const path = normalizePath(item.path || item.name);
    const name = item.name || path.split("/").pop() || path;
    if (isSidecarPath(path)) json.add(path);
    else if (isImageName(name)) images.push({ path, name });
    else other += 1;
  }
  return {
    images: images.map(image => ({
      ...image,
      sidecar: [`${image.path}.supplemental-metadata.json`, `${image.path}.json`].find(key => json.has(key)) ?? null,
    })),
    sidecars: json.size,
    other,
  };
}

export function readTakeoutDate(json, imageName) {
  if (!json || typeof json !== "object") return { status: "uncertain" };
  if (typeof json.title !== "string" || json.title !== imageName) return { status: "uncertain" };
  const stamp = json.photoTakenTime?.timestamp;
  if (stamp == null || json.photoTakenTime?.timestamp === "") return { status: "uncertain" };
  const seconds = Number(stamp);
  if (!Number.isFinite(seconds)) return { status: "uncertain" };
  const date = new Date(seconds * 1000);
  if (Number.isNaN(date.getTime())) return { status: "uncertain" };
  return { status: "certain", capturedAt: date.toISOString().slice(0, 10), source: "takeout_photo_taken" };
}

// EXIF wins. A certain Takeout photoTakenTime is a distinct source. File times are ignored.
/** @param {{ exif?: string | null, takeout?: { status?: string, capturedAt?: string } | null, fileModified?: string | null }} [input] */
export function chooseCapture({ exif = null, takeout = null, fileModified = null } = {}) {
  void fileModified;
  if (exif) return { capturedAt: exif, dateSource: "exif" };
  if (takeout?.status === "certain" && takeout.capturedAt) return { capturedAt: takeout.capturedAt, dateSource: "takeout_photo_taken" };
  return { capturedAt: null, dateSource: "missing" };
}

export function photoStartGap({ ready = 0, excluded = 0, metadataOnly = 0, rejected = 0 } = {}) {
  if (ready > 0) return null;
  if (excluded > 0) return "excluded";
  if (metadataOnly > 0) return "metadata";
  if (rejected > 0) return "unusable";
  return "none";
}

export function boundPhotoGap(recordIds, availableIds) {
  const ids = (recordIds ?? []).filter(id => typeof id === "string" && id.length > 0);
  if (!ids.length) return "unbound";
  if (!availableIds) return "unknown";
  if (!ids.some(id => availableIds.has(id))) return "missing";
  return null;
}

export function packagePhotoIds(row) {
  const bound = Array.isArray(row?.boundPhotos) ? row.boundPhotos : [];
  const records = Array.isArray(row?.pkg?.records) ? row.pkg.records : [];
  const slots = Array.isArray(row?.slotBindings) ? row.slotBindings : Array.isArray(row?.pkg?.slotBindings) ? row.pkg.slotBindings : [];
  const slotIds = slots.map(item => item?.photoId).filter(id => typeof id === "string" && id.length > 0);
  return [...new Set([...bound, ...records, ...slotIds].filter(id => typeof id === "string" && id.length > 0))];
}

// directoryPicker walks nested folders in this app. webkitdirectory uses the files the browser supplies.
// iOS does not get a folder control from the directory attribute. Albums and Google Photos stay off.
export function importSupport({ ios = false, directoryPicker = false, webkitDirectory = false } = {}) {
  const depth = directoryPicker ? "walked" : webkitDirectory && !ios ? "browser" : "none";
  return {
    multipleFiles: true,
    folder: depth !== "none",
    subfolders: depth,
    album: false,
    googlePhotos: false,
    takeoutFolder: depth !== "none",
  };
}
