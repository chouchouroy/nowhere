const DB_NAME = "nowhere.vault.v1";

export type PhotoRow = { id: string; blob: Blob; meta: Record<string, unknown> };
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
const JOURNAL_KEY = "retired";
const HOLD_KEY = "hold";

function journalList(value: unknown): string[] | null {
  if (value == null) return [];
  return Array.isArray(value) && value.every(item => typeof item === "string") ? value : null;
}

function appendJournal(transaction: IDBTransaction, hashes: string[]) {
  return new Promise<string[]>((resolve, reject) => {
    const store = transaction.objectStore("profile");
    const request = store.get(JOURNAL_KEY);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const current = journalList(request.result);
      if (!hashes.length) { resolve(current ?? []); return; }
      if (!current) {
        try { transaction.abort(); } catch { /* The abort itself rejects the transaction. */ }
        reject(new DOMException("corrupt journal", "DataError"));
        return;
      }
      const next = [...new Set([...current, ...hashes])];
      const put = store.put(next, JOURNAL_KEY);
      put.onerror = () => reject(put.error);
      put.onsuccess = () => resolve(next);
    };
  });
}

type VaultHooks = { before?: (label: string) => Promise<void> | void };
export async function vaultGate(label: string) {
  const hooks = (globalThis as { nowhereVaultTest?: VaultHooks }).nowhereVaultTest;
  if (hooks?.before) await hooks.before(label);
}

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
    // A request can reject before the transaction reports its final state.
    void finished.catch(() => {});
    const primary = transaction.objectStore(Array.isArray(store) ? store[0] : store);
    const result = action(primary, transaction);
    try {
      const value = result instanceof IDBRequest ? await wrap(result) : await result;
      await finished;
      return { ok: true, value };
    } finally {
      db.close();
    }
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

async function gated<T>(label: string, action: () => Promise<T>): Promise<T | { ok: false; reason: VaultFailure }> {
  try { await vaultGate(label); }
  catch (error) { return { ok: false, reason: reason(error) }; }
  return action();
}
export function saveProfile(life: unknown, epoch: number) {
  return gated("saveProfile", () => writeIfEpoch("profile", epoch, store => store.put(life, "life")));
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
export function readProfileSnapshot() {
  return run("profile", "readonly", async store => {
    const [life, epoch, hold] = await Promise.all([
      wrap(store.get("life")), wrap(store.get(EPOCH_KEY)), wrap(store.get(HOLD_KEY)),
    ]);
    return { life: life ?? null, epoch: epochOf(epoch), hold: hold === true };
  });
}
export function savePhoto(row: PhotoRow, epoch: number) {
  return gated("savePhoto", () => writeIfEpoch("photos", epoch, store => store.put(row, row.id)));
}
export async function readPackage(hash: string) {
  const result = await run<PackageRow | undefined>("packages", "readonly", store => store.get(hash));
  if (!result.ok) return result;
  return { ok: true as const, value: result.value ?? null };
}
export async function anyPhotoBlob(ids: string[]) {
  const wanted = [...new Set(ids.filter(id => typeof id === "string" && id.length > 0))];
  if (!wanted.length) return { ok: true as const, value: false };
  return run("photos", "readonly", (_store, transaction) => new Promise<boolean>((resolve, reject) => {
    let index = 0;
    const store = transaction.objectStore("photos");
    const next = () => {
      if (index >= wanted.length) { resolve(false); return; }
      const request = store.get(wanted[index]);
      index += 1;
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const row = request.result as PhotoRow | undefined;
        if (row?.blob && !photoExcluded(row)) resolve(true);
        else next();
      };
    };
    next();
  }));
}
function photoExcluded(row: PhotoRow | undefined) {
  const edit = row?.meta && typeof row.meta.edit === "object" && row.meta.edit ? row.meta.edit as { excluded?: boolean } : undefined;
  return edit?.excluded === true;
}

export async function boundPhotosPlayable(ids: string[]) {
  const wanted = [...new Set(ids.filter(id => typeof id === "string" && id.length > 0))];
  if (!wanted.length) return { ok: true as const, value: false };
  return run("photos", "readonly", (_store, transaction) => new Promise<boolean>((resolve, reject) => {
    let index = 0;
    const store = transaction.objectStore("photos");
    const next = () => {
      if (index >= wanted.length) { resolve(true); return; }
      const request = store.get(wanted[index]);
      index += 1;
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const row = request.result as PhotoRow | undefined;
        if (!row?.blob || photoExcluded(row)) resolve(false);
        else next();
      };
    };
    next();
  }));
}

export async function retireBoundPhoto(id: string, expectedEpoch?: number) {
  try { await vaultGate("retireBoundPhoto"); }
  catch (error) { return { ok: false as const, reason: reason(error) }; }
  return run(["profile", "photos", "packages", "cache"], "readwrite", (_primary, transaction) => new Promise<{ retired: string[]; epoch: number }>((resolve, reject) => {
    const request = transaction.objectStore("packages").getAll();
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const epochRequest = transaction.objectStore("profile").get(EPOCH_KEY);
      epochRequest.onerror = () => reject(epochRequest.error);
      epochRequest.onsuccess = () => {
        const current = epochOf(epochRequest.result);
        if (expectedEpoch !== undefined && current !== expectedEpoch) {
          try { transaction.abort(); } catch { /* The abort rejects the transaction. */ }
          reject(new DOMException("stale epoch", "InvalidStateError"));
          return;
        }
        const retired: string[] = [];
        for (const item of request.result as PackageRow[]) {
          const photos = photosOf(item);
          if (!photos.includes(id)) continue;
          const hash = item.hash ?? item.pkg?.hash;
          if (!hash) continue;
          transaction.objectStore("packages").delete(hash);
          retired.push(hash);
        }
        if (!retired.length) { resolve({ retired, epoch: current }); return; }
        const next = current + 1;
        const put = transaction.objectStore("profile").put(next, EPOCH_KEY);
        put.onerror = () => reject(put.error);
        put.onsuccess = () => { appendJournal(transaction, retired).then(() => resolve({ retired, epoch: next }), reject); };
      };
    };
  }));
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
  return gated("savePackage", () => writeIfEpoch("packages", epoch, store => store.put(value, hash)));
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
  return gated("saveCache", () => writeIfEpoch("cache", epoch, store => store.put(value, key)));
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

let photoUrlGeneration = 0;

export async function photoUrlsFor(ids: string[]) {
  releasePhotoUrls();
  const generation = photoUrlGeneration;
  const urls: Record<string, string> = {};
  for (const id of ids) {
    const row = await readPhoto(id);
    if (generation !== photoUrlGeneration) return {};
    if (!row?.blob || photoExcluded(row)) continue;
    const url = URL.createObjectURL(row.blob);
    openUrls.push(url);
    urls[id] = url;
  }
  return urls;
}

export type PackageRow = {
  hash?: string;
  schemaKind?: string;
  boundPhotos?: string[];
  boundLife?: Record<string, string | string[] | null | undefined>;
  slotBindings?: { slotId?: string; photoId?: string | null; status?: string }[];
  pkg?: { hash?: string; records?: string[]; lifeRefs?: string[]; slotBindings?: { slotId?: string; photoId?: string | null; status?: string }[]; schemaKind?: string; reachedSlots?: string[]; slots?: { id: string; required?: boolean; reuseOf?: string | null }[] };
};

function photosOf(item: PackageRow) {
  const bound = item?.boundPhotos ?? [];
  const records = item?.pkg?.records ?? [];
  const slots = item?.slotBindings ?? item?.pkg?.slotBindings ?? [];
  const slotIds = slots.map(row => row?.photoId).filter((id): id is string => typeof id === "string" && id.length > 0);
  return [...new Set([...bound, ...records, ...slotIds].filter(id => typeof id === "string" && id.length > 0))];
}

export function releasePhotoUrls() {
  photoUrlGeneration++;
  for (const url of openUrls) URL.revokeObjectURL(url);
  openUrls.length = 0;
}

export async function commitProfile(epoch: number, decide: (stored: unknown, packages: PackageRow[]) => { life: unknown; retire: string[] }) {
  try { await vaultGate("commitProfile"); }
  catch (error) { return { ok: false as const, reason: reason(error) }; }
  return run(["profile", "packages"], "readwrite", (_primary, transaction) => new Promise<{ epoch: number; retired: string[] }>((resolve, reject) => {
    const profile = transaction.objectStore("profile");
    const epochRequest = profile.get(EPOCH_KEY);
    epochRequest.onerror = () => reject(epochRequest.error);
    epochRequest.onsuccess = () => {
      if (epochOf(epochRequest.result) !== epoch) { reject(new DOMException("stale epoch", "InvalidStateError")); return; }
      const lifeRequest = profile.get("life");
      lifeRequest.onerror = () => reject(lifeRequest.error);
      lifeRequest.onsuccess = () => {
        const packagesRequest = transaction.objectStore("packages").getAll();
        packagesRequest.onerror = () => reject(packagesRequest.error);
        packagesRequest.onsuccess = () => {
          const journalRequest = profile.get(JOURNAL_KEY);
          journalRequest.onerror = () => reject(journalRequest.error);
          journalRequest.onsuccess = () => {
            const current = journalList(journalRequest.result);
            if (!current) {
              try { transaction.abort(); } catch { /* abort rejects the transaction */ }
              reject(new DOMException("corrupt journal", "DataError"));
              return;
            }
            let decision: { life: unknown; retire: string[] };
            try { decision = decide(lifeRequest.result ?? null, (packagesRequest.result ?? []) as PackageRow[]); }
            catch (error) {
              try { transaction.abort(); } catch { /* abort rejects the transaction */ }
              reject(error);
              return;
            }
            const retire = [...new Set(decision.retire.filter(hash => typeof hash === "string" && hash.length > 0))];
            const changed = JSON.stringify(lifeRequest.result ?? null) !== JSON.stringify(decision.life ?? null);
            const nextEpoch = changed || retire.length > 0 ? epoch + 1 : epoch;
            for (const hash of retire) transaction.objectStore("packages").delete(hash);
            profile.put([...new Set([...current, ...retire])], JOURNAL_KEY);
            profile.put(decision.life, "life");
            if (nextEpoch !== epoch) profile.put(nextEpoch, EPOCH_KEY);
            resolve({ epoch: nextEpoch, retired: retire });
          };
        };
      };
    };
  }));
}

export async function raiseHold() {
  try { await vaultGate("raiseHold"); }
  catch (error) { return { ok: false as const, reason: reason(error) }; }
  return run("profile", "readwrite", (_store, transaction) => new Promise<boolean>((resolve, reject) => {
    const store = transaction.objectStore("profile");
    const request = store.get(EPOCH_KEY);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      store.put(epochOf(request.result) + 1, EPOCH_KEY);
      store.put(true, HOLD_KEY);
      resolve(true);
    };
  }));
}

export async function readWithdrawal() {
  return run("profile", "readonly", (_store, transaction) => new Promise<{ hashes: string[]; hold: boolean }>((resolve, reject) => {
    const store = transaction.objectStore("profile");
    const hashesRequest = store.get(JOURNAL_KEY);
    hashesRequest.onerror = () => reject(hashesRequest.error);
    hashesRequest.onsuccess = () => {
      const holdRequest = store.get(HOLD_KEY);
      holdRequest.onerror = () => reject(holdRequest.error);
      holdRequest.onsuccess = () => {
        const hashes = journalList(hashesRequest.result);
        if (!hashes) { reject(new DOMException("corrupt journal", "DataError")); return; }
        resolve({ hashes, hold: holdRequest.result === true });
      };
    };
  }));
}

export async function deleteMatchingPackages(match: (row: PackageRow) => boolean) {
  try { await vaultGate("deletePackages"); }
  catch (error) { return { ok: false as const, reason: reason(error) }; }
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
      appendJournal(transaction, retired).then(() => resolve(retired), reject);
    };
  }));
}

export async function forgetStoredPhoto(id: string) {
  try { await vaultGate("forgetPhoto"); }
  catch (error) { return { ok: false as const, reason: reason(error) }; }
  return mutateEpoch(transaction => new Promise<string[]>((resolve, reject) => {
    const request = transaction.objectStore("packages").getAll();
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const retired: string[] = [];
      for (const item of request.result as PackageRow[]) {
        const photos = photosOf(item);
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
        appendJournal(transaction, retired).then(() => resolve(retired), reject);
      };
    };
  }));
}

export function commitStoryFirst(epoch: number, payload: {
  hash: string;
  row: unknown;
  photo?: PhotoRow;
  photoWrite?: "create" | "none";
  progress?: unknown;
  expectedRevision?: number;
  signal?: AbortSignal;
  validate?: (state: { life: unknown; previous: unknown; row: unknown; photos: Set<string> }) => boolean;
}) {
  return gated("commitStoryFirst", () => run(["profile", "photos", "packages", "cache"], "readwrite", (_primary, transaction) => new Promise<{ hash: string; revision: number }>((resolve, reject) => {
    const profile = transaction.objectStore("profile");
    const abort = () => { try { transaction.abort(); } catch { /* Transaction already ended. */ } };
    if (payload.signal?.aborted) { abort(); reject(new DOMException("cancelled", "InvalidStateError")); return; }
    payload.signal?.addEventListener("abort", abort, { once: true });
    for (const event of ["complete", "abort"]) {
      transaction.addEventListener(event, () => payload.signal?.removeEventListener("abort", abort), { once: true });
    }
    const epochRequest = profile.get(EPOCH_KEY);
    epochRequest.onerror = () => reject(epochRequest.error);
    epochRequest.onsuccess = () => {
      if (epochOf(epochRequest.result) !== epoch) {
        reject(new DOMException("stale epoch", "InvalidStateError"));
        return;
      }
      const journalRequest = profile.get(JOURNAL_KEY);
      journalRequest.onerror = () => reject(journalRequest.error);
      journalRequest.onsuccess = () => {
        const hashes = journalList(journalRequest.result);
        if (!hashes) {
          try { transaction.abort(); } catch { /* abort rejects the transaction */ }
          reject(new DOMException("corrupt journal", "DataError"));
          return;
        }
        const holdRequest = profile.get(HOLD_KEY);
        holdRequest.onerror = () => reject(holdRequest.error);
        holdRequest.onsuccess = () => {
          if (holdRequest.result === true || hashes.includes(payload.hash)) {
            reject(new DOMException("retired", "InvalidStateError"));
            return;
          }
          const packages = transaction.objectStore("packages");
          const existingRequest = packages.get(payload.hash);
          existingRequest.onerror = () => reject(existingRequest.error);
          existingRequest.onsuccess = () => {
            const existing = existingRequest.result as { revision?: number; pkg?: { revision?: number } } | undefined;
            const currentRevision = Number(existing?.revision ?? existing?.pkg?.revision ?? 0);
            if (existing && payload.expectedRevision != null && currentRevision !== payload.expectedRevision) {
              reject(new DOMException("stale revision", "InvalidStateError"));
              return;
            }
            if (!existing && payload.expectedRevision != null && payload.expectedRevision !== 0) {
              reject(new DOMException("stale revision", "InvalidStateError"));
              return;
            }
            const nextRevision = currentRevision + 1;
            const incoming = payload.row as { pkg?: Record<string, unknown> };
            const row = { ...(payload.row as object), revision: nextRevision, pkg: { ...(incoming.pkg ?? {}), revision: nextRevision } };
            const finish = () => {
              packages.put(row, payload.hash);
              if (payload.progress !== undefined) transaction.objectStore("cache").put(payload.progress, "sf.progress." + payload.hash);
              resolve({ hash: payload.hash, revision: nextRevision });
            };
            if (payload.validate) {
              if (!Number.isSafeInteger(payload.expectedRevision)) {
                reject(new DOMException("revision required", "InvalidStateError"));
                return;
              }
              const store = transaction.objectStore("photos");
              const ids = photosOf(row as PackageRow);
              Promise.all([wrap(profile.get("life")), Promise.all(ids.map(id => wrap<PhotoRow | undefined>(store.get(id))))]).then(([life, found]) => {
                const present = new Set<string>();
                for (const [index, id] of ids.entries()) {
                  const stored = found[index];
                  const supplied = payload.photo?.id === id && payload.photoWrite !== "none" ? payload.photo : undefined;
                  const photo = stored ?? supplied;
                  if (photo?.blob instanceof Blob && photo.blob.size > 0 && !photoExcluded(photo)) present.add(id);
                }
                if (payload.signal?.aborted || present.size !== ids.length || !payload.validate?.({ life, previous: existing, row, photos: present })) {
                  reject(new DOMException("invalid story state", "InvalidStateError"));
                  return;
                }
                if (payload.photo && payload.photoWrite !== "none") {
                  const index = ids.indexOf(payload.photo.id);
                  if (index < 0) { reject(new DOMException("unbound display", "DataError")); return; }
                  if (!found[index]) store.add(payload.photo, payload.photo.id);
                }
                finish();
              }).catch(error => { abort(); reject(error); });
              return;
            }
            if (!payload.photo || payload.photoWrite === "none") {
              finish();
              return;
            }
            const photos = transaction.objectStore("photos");
            const photoRequest = photos.get(payload.photo.id);
            photoRequest.onerror = () => reject(photoRequest.error);
            photoRequest.onsuccess = () => {
              const current = photoRequest.result as PhotoRow | undefined;
              const origin = current?.meta?.origin;
              const ownedByVault = Boolean(current) && origin !== "story-first";
              if (ownedByVault) {
                finish();
                return;
              }
              if (current?.meta?.edit && typeof current.meta.edit === "object" && (current.meta.edit as { excluded?: boolean }).excluded === true) {
                finish();
                return;
              }
              photos.put(payload.photo as PhotoRow, payload.photo!.id);
              finish();
            };
          };
        };
      };
    };
  })));
}

export function deleteStoryFirstPackage(hash: string) {
  return run(["packages", "cache"], "readwrite", (_primary, transaction) => new Promise<void>((resolve, reject) => {
    const request = transaction.objectStore("packages").get(hash);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const row = request.result as PackageRow | undefined;
      if (row && row.schemaKind !== "story-first" && row.pkg?.schemaKind !== "story-first") {
        resolve();
        return;
      }
      transaction.objectStore("packages").delete(hash);
      transaction.objectStore("cache").delete("sf.progress." + hash);
      resolve();
    };
  }));
}

export async function readStoryFirstProgress(hash: string) {
  return readCache("sf.progress." + hash);
}

export async function cleanupOrphanStoryFirstPhotos() {
  return run(["photos", "packages", "cache"], "readwrite", (_primary, transaction) => new Promise<string[]>((resolve, reject) => {
    const photosRequest = transaction.objectStore("photos").getAll();
    photosRequest.onerror = () => reject(photosRequest.error);
    photosRequest.onsuccess = () => {
      const packagesRequest = transaction.objectStore("packages").getAll();
      packagesRequest.onerror = () => reject(packagesRequest.error);
      packagesRequest.onsuccess = () => {
        const used = new Set<string>();
        for (const item of packagesRequest.result as PackageRow[]) {
          for (const id of photosOf(item)) used.add(id);
        }
        const removed: string[] = [];
        for (const row of photosRequest.result as PhotoRow[]) {
          if (!row?.id || used.has(row.id)) continue;
          if (row.meta?.origin !== "story-first") continue;
          transaction.objectStore("photos").delete(row.id);
          const keys = transaction.objectStore("cache").getAllKeys();
          keys.onsuccess = () => {
            for (const key of keys.result) if (String(key).startsWith(row.id + ":")) transaction.objectStore("cache").delete(key);
          };
          removed.push(row.id);
        }
        resolve(removed);
      };
    };
  }));
}

export async function clearVault() {
  try {
    await vaultGate("clearVault");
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
    releasePhotoUrls();
    const counts = await countVault();
    if (!counts.ok) return counts;
    const leftover = counts.value.profile !== 1 || counts.value.photos > 0 || counts.value.packages > 0 || counts.value.cache > 0;
    if (leftover) return { ok: false as const, reason: "access" };
    return { ok: true as const };
  } catch (error) {
    return { ok: false as const, reason: reason(error) };
  }
}
