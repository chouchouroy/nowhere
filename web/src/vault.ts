const DB_NAME = "nowhere.vault.v1";

type PhotoRow = { id: string; blob: Blob; meta: Record<string, unknown> };
export type VaultFailure = "access" | "quota";

function openDb() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      for (const name of ["profile", "photos", "packages", "cache"]) {
        if (!db.objectStoreNames.contains(name)) db.createObjectStore(name);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function wrap<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function reason(error: unknown): VaultFailure {
  return error instanceof DOMException && (error.name === "QuotaExceededError" || error.name === "NS_ERROR_DOM_QUOTA_REACHED") ? "quota" : "access";
}

async function run<T>(store: string, mode: IDBTransactionMode, action: (objectStore: IDBObjectStore) => IDBRequest<T> | Promise<T>): Promise<{ ok: true; value: T } | { ok: false; reason: VaultFailure }> {
  try {
    const db = await openDb();
    const transaction = db.transaction(store, mode);
    const result = await action(transaction.objectStore(store));
    const value = result instanceof IDBRequest ? await wrap(result) : await result;
    return { ok: true, value };
  } catch (error) {
    return { ok: false, reason: reason(error) };
  }
}

export function saveProfile(life: unknown) {
  return run("profile", "readwrite", store => store.put(life, "life"));
}
export async function readProfile() {
  const result = await run("profile", "readonly", store => store.get("life"));
  return result.ok ? result.value ?? null : null;
}
export function savePhoto(row: PhotoRow) {
  return run("photos", "readwrite", store => store.put(row, row.id));
}
export async function readPhoto(id: string) {
  const result = await run<PhotoRow | undefined>("photos", "readonly", store => store.get(id));
  return result.ok ? result.value ?? null : null;
}
export async function listPhotoMeta() {
  const result = await run<PhotoRow[]>("photos", "readonly", store => store.getAll());
  if (!result.ok || !Array.isArray(result.value)) return [];
  return result.value.map(row => row.meta);
}
export function deletePhoto(id: string) {
  return run("photos", "readwrite", store => store.delete(id));
}
export function savePackage(hash: string, value: unknown) {
  return run("packages", "readwrite", store => store.put(value, hash));
}
export function deletePackage(hash: string) {
  return run("packages", "readwrite", store => store.delete(hash));
}
export async function listPackages() {
  const result = await run<unknown[]>("packages", "readonly", store => store.getAll());
  return result.ok && Array.isArray(result.value) ? result.value : [];
}
export function saveCache(key: string, value: unknown) {
  return run("cache", "readwrite", store => store.put(value, key));
}
export async function readCache(key: string) {
  const result = await run("cache", "readonly", store => store.get(key));
  return result.ok ? result.value ?? null : null;
}

const openUrls: string[] = [];

export async function photoUrlsFor(ids: string[]) {
  for (const url of openUrls) URL.revokeObjectURL(url);
  openUrls.length = 0;
  const urls: Record<string, string> = {};
  for (const id of ids) {
    const row = await readPhoto(id);
    if (!row?.blob) continue;
    const url = URL.createObjectURL(row.blob);
    openUrls.push(url);
    urls[id] = url;
  }
  return urls;
}

export async function clearVault() {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(["profile", "photos", "packages", "cache"], "readwrite");
      for (const name of ["profile", "photos", "packages", "cache"]) transaction.objectStore(name).clear();
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
    for (const url of openUrls) URL.revokeObjectURL(url);
    openUrls.length = 0;
    return { ok: true as const };
  } catch (error) {
    return { ok: false as const, reason: reason(error) };
  }
}
