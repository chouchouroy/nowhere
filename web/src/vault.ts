const DB_NAME = "nowhere.vault.v1";

type PhotoRow = { id: string; blob: Blob; meta: Record<string, unknown> };
export type VaultFailure = "access" | "quota" | "stale";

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
  if (error instanceof DOMException && error.name === "InvalidStateError") return "stale";
  return error instanceof DOMException && (error.name === "QuotaExceededError" || error.name === "NS_ERROR_DOM_QUOTA_REACHED") ? "quota" : "access";
}

const EPOCH_KEY = "epoch";

function epochOf(value: unknown) {
  return typeof value === "number" && Number.isInteger(value) ? value : 0;
}

async function run<T>(store: string | string[], mode: IDBTransactionMode, action: (objectStore: IDBObjectStore, transaction: IDBTransaction) => IDBRequest<T> | Promise<T>): Promise<{ ok: true; value: T } | { ok: false; reason: VaultFailure }> {
  try {
    const db = await openDb();
    const transaction = db.transaction(store, mode);
    const finished = new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error ?? new DOMException("aborted", "AbortError"));
      transaction.onerror = () => reject(transaction.error);
    });
    const primary = transaction.objectStore(Array.isArray(store) ? store[0] : store);
    const result = action(primary, transaction);
    const value = result instanceof IDBRequest ? await wrap(result) : await result;
    await finished;
    return { ok: true, value };
  } catch (error) {
    return { ok: false, reason: reason(error) };
  }
}

function writeIfEpoch(storeName: string, epoch: number, putter: (store: IDBObjectStore) => IDBRequest) {
  return run(["profile", storeName], "readwrite", (_primary, transaction) => {
    const request = transaction.objectStore("profile").get(EPOCH_KEY);
    return new Promise((resolve, reject) => {
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        if (epochOf(request.result) !== epoch) { reject(new DOMException("stale epoch", "InvalidStateError")); return; }
        const write = putter(transaction.objectStore(storeName));
        write.onsuccess = () => resolve(write.result);
        write.onerror = () => reject(write.error);
      };
    });
  });
}

function mutateEpoch<T>(action: (transaction: IDBTransaction) => Promise<T>) {
  return run(["profile", "photos", "packages", "cache"], "readwrite", (_primary, transaction) => {
    const request = transaction.objectStore("profile").get(EPOCH_KEY);
    return new Promise<T>((resolve, reject) => {
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const put = transaction.objectStore("profile").put(epochOf(request.result) + 1, EPOCH_KEY);
        put.onerror = () => reject(put.error);
        put.onsuccess = () => { action(transaction).then(resolve, reject); };
      };
    });
  });
}

export function saveProfile(life: unknown, epoch: number) {
  return writeIfEpoch("profile", epoch, store => store.put(life, "life"));
}
export async function readProfile() {
  const result = await run("profile", "readonly", store => store.get("life"));
  if (!result.ok) return result;
  return { ok: true as const, value: result.value ?? null };
}
export async function readEpoch() {
  const result = await run("profile", "readonly", store => store.get(EPOCH_KEY));
  if (!result.ok) return result;
  return { ok: true as const, value: epochOf(result.value) };
}
export function savePhoto(row: PhotoRow, epoch: number) {
  return writeIfEpoch("photos", epoch, store => store.put(row, row.id));
}
export async function readPhoto(id: string) {
  const result = await run<PhotoRow | undefined>("photos", "readonly", store => store.get(id));
  return result.ok ? result.value ?? null : null;
}
export async function listPhotoRows() {
  const result = await run<PhotoRow[]>("photos", "readonly", store => store.getAll());
  if (!result.ok) return result;
  return { ok: true as const, value: Array.isArray(result.value) ? result.value : [] };
}
export async function listPhotoMeta() {
  const result = await run<PhotoRow[]>("photos", "readonly", store => store.getAll());
  if (!result.ok || !Array.isArray(result.value)) return [];
  return result.value.map(row => row.meta);
}
export function deletePhoto(id: string) {
  return run("photos", "readwrite", store => store.delete(id));
}
export function savePackage(hash: string, value: unknown, epoch: number) {
  return writeIfEpoch("packages", epoch, store => store.put(value, hash));
}
export function deletePackage(hash: string) {
  return run("packages", "readwrite", store => store.delete(hash));
}
export async function listPackages() {
  const result = await run<unknown[]>("packages", "readonly", store => store.getAll());
  if (!result.ok) return result;
  if (!Array.isArray(result.value)) return { ok: false as const, reason: "access" as const };
  return { ok: true as const, value: result.value };
}
export function saveCache(key: string, value: unknown, epoch: number) {
  return writeIfEpoch("cache", epoch, store => store.put(value, key));
}
export async function readCache(key: string) {
  const result = await run("cache", "readonly", store => store.get(key));
  return result.ok ? result.value ?? null : null;
}
export function deleteCache(key: string) {
  return run("cache", "readwrite", store => store.delete(key));
}
export function deleteCachesByPrefix(prefix: string) {
  return run("cache", "readwrite", store => new Promise((resolve, reject) => {
    const keys = store.getAllKeys();
    keys.onerror = () => reject(keys.error);
    keys.onsuccess = () => {
      for (const key of keys.result) if (String(key).startsWith(prefix)) store.delete(key);
      resolve(keys.result);
    };
  }));
}
export async function countVault(): Promise<{ ok: true; value: Record<string, number> } | { ok: false; reason: VaultFailure }> {
  try {
    const db = await openDb();
    const transaction = db.transaction(["profile", "photos", "packages", "cache"], "readonly");
    const value = await new Promise<Record<string, number>>((resolve, reject) => {
      const next: Record<string, number> = {};
      transaction.oncomplete = () => resolve(next);
      transaction.onabort = () => reject(transaction.error);
      transaction.onerror = () => reject(transaction.error);
      for (const name of ["profile", "photos", "packages", "cache"]) {
        const request = transaction.objectStore(name).count();
        request.onsuccess = () => { next[name] = request.result; };
      }
    });
    return { ok: true, value };
  } catch (error) {
    return { ok: false, reason: reason(error) };
  }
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

type PackageRow = { hash?: string; boundPhotos?: string[]; pkg?: { hash?: string; records?: string[]; lifeRefs?: string[] } };

export async function deleteMatchingPackages(match: (row: PackageRow) => boolean) {
  return mutateEpoch(transaction => new Promise<string[]>((resolve, reject) => {
    const request = transaction.objectStore("packages").getAll();
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const retired: string[] = [];
      for (const item of request.result as PackageRow[]) {
        if (!item || !match(item)) continue;
        const hash = item.hash ?? item.pkg?.hash;
        if (!hash) continue;
        transaction.objectStore("packages").delete(hash);
        retired.push(hash);
      }
      resolve(retired);
    };
  }));
}

export async function forgetStoredPhoto(id: string) {
  return mutateEpoch(transaction => new Promise<string[]>((resolve, reject) => {
    const request = transaction.objectStore("packages").getAll();
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const retired: string[] = [];
      for (const item of request.result as PackageRow[]) {
        const photos = item?.boundPhotos ?? item?.pkg?.records ?? [];
        if (!photos.includes(id)) continue;
        const hash = item.hash ?? item.pkg?.hash;
        if (!hash) continue;
        transaction.objectStore("packages").delete(hash);
        retired.push(hash);
      }
      const keys = transaction.objectStore("cache").getAllKeys();
      keys.onerror = () => reject(keys.error);
      keys.onsuccess = () => {
        for (const key of keys.result) if (String(key).startsWith(id + ":")) transaction.objectStore("cache").delete(key);
        transaction.objectStore("photos").delete(id);
        resolve(retired);
      };
    };
  }));
}

export async function clearVault() {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(["profile", "photos", "packages", "cache"], "readwrite");
      const epochRequest = transaction.objectStore("profile").get(EPOCH_KEY);
      epochRequest.onerror = () => reject(epochRequest.error);
      epochRequest.onsuccess = () => {
        const next = epochOf(epochRequest.result) + 1;
        for (const name of ["profile", "photos", "packages", "cache"]) transaction.objectStore(name).clear();
        transaction.objectStore("profile").put(next, EPOCH_KEY);
      };
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error);
      transaction.onerror = () => reject(transaction.error);
    });
    for (const url of openUrls) URL.revokeObjectURL(url);
    openUrls.length = 0;
    const counts = await countVault();
    if (!counts.ok) return counts;
    const leftover = counts.value.profile !== 1 || counts.value.photos > 0 || counts.value.packages > 0 || counts.value.cache > 0;
    if (leftover) return { ok: false as const, reason: "access" };
    return { ok: true as const };
  } catch (error) {
    return { ok: false as const, reason: reason(error) };
  }
}
