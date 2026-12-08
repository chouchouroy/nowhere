// Privacy decisions that do not touch IndexedDB. The browser store uses the same predicates.

export function allowWrite(seenEpoch, currentEpoch) {
  return Number.isInteger(seenEpoch) && seenEpoch === currentEpoch;
}

export function classifyList(result) {
  if (!result || result.ok !== true || !Array.isArray(result.value)) return "failed";
  return result.value.length ? "rows" : "empty";
}

// A missing key is an empty retirement list. A throw, corrupt JSON, or a non-array blocks every local resume.
/** @returns {{ ok: true, hashes: string[] } | { ok: false, reason: string }} */
export function readRetired(raw, threw = false) {
  if (threw) return { ok: false, reason: "access" };
  if (raw == null) return { ok: true, hashes: [] };
  try {
    const value = JSON.parse(raw);
    if (!Array.isArray(value) || value.some(item => typeof item !== "string")) return { ok: false, reason: "corrupt" };
    return { ok: true, hashes: value };
  } catch {
    return { ok: false, reason: "corrupt" };
  }
}

export function localResume(state, packageHash) {
  if (!state?.ok) return "uncertain";
  if (state.hashes.includes(packageHash)) return "retired";
  return "ok";
}

export function commitIfCurrent(state, epoch, write) {
  if (!allowWrite(epoch, state.epoch)) return { ok: false, reason: "stale" };
  write(state);
  state.writes += 1;
  return { ok: true };
}

export function bumpEpoch(state) {
  state.epoch += 1;
  return state.epoch;
}
