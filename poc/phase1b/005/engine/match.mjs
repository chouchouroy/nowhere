// Deterministic story matching. No model call. Every score component is reported.
import { usableRecords } from "./profile.mjs";

export const MATCH_VERSION = "0.2.0";
export const SEARCH_LIMIT = 10000;
export const SCORE_KIND = "relative-fit";
export const WEIGHTS = Object.freeze({ quality: 0.35, coverage: 0.25, requiredStrength: 0.20, specificity: 0.20, repeatPenalty: 0.2 });

// Records built before 009 have no "dated" field; they were all dated.
export const isDated = record => record.dated ?? record.matchable !== false;
const inRange = (n, r) => n != null && (r.gte == null || n >= r.gte) && (r.lte == null || n <= r.lte);

export function satisfies(record, pred = {}) {
  const has = t => Object.hasOwn(record.tags, t);
  if (pred.dated != null && pred.dated !== isDated(record)) return false;
  if (pred.ages && !inRange(record.age, pred.ages)) return false;
  if (pred.stages && !pred.stages.includes(record.stage)) return false;
  if (pred.years && !inRange(record.year, pred.years)) return false;
  if (pred.kidAge && !(record.kidAges ?? []).some(k => inRange(k.age, pred.kidAge))) return false;
  if (pred.marriage && !pred.marriage.includes(record.marriageRel)) return false;
  if (pred.families && !pred.families.includes(record.family)) return false;
  if (pred.notFamilies && pred.notFamilies.includes(record.family)) return false;
  if (pred.workFamily && !pred.workFamily.includes(record.workFamily)) return false;
  if (pred.tagsAll && !pred.tagsAll.every(has)) return false;
  if (pred.tagsAny && !pred.tagsAny.some(has)) return false;
  if (pred.notTags && pred.notTags.some(has)) return false;
  if (pred.anyOf && !pred.anyOf.some(p => satisfies(record, p))) return false;
  return true;
}

function matchedTags(record, slot) {
  const wanted = new Set([...(slot.accepts?.tagsAny ?? []), ...(slot.accepts?.tagsAll ?? []),
    ...(slot.strong?.tagsAny ?? []), ...(slot.strong?.tagsAll ?? [])]);
  return Object.keys(record.tags).filter(t => wanted.has(t)).sort();
}

export function characterAge(story, character, bindings, record, presentYear) {
  const c = story.characters?.[character];
  if (!c) throw new Error("Unknown character " + character);
  if (c.anchor.present) return c.anchor.age - (presentYear - record.year);
  const anchor = bindings[c.anchor.slot];
  if (!anchor) return null;
  return c.anchor.age + (record.year - anchor.year);
}

function agesValid(story, bindings, slotId, record, presentYear) {
  const trial = { ...bindings, [slotId]: record };
  for (const [id, c] of Object.entries(story.characters ?? {})) {
    for (const [sid, rec] of Object.entries(trial)) {
      if (c.appearsIn && !c.appearsIn.includes(sid)) continue;
      const age = characterAge(story, id, trial, rec, presentYear);
      if (age == null) continue;
      if (age < (c.min ?? 0) || age > (c.max ?? 120)) return false;
    }
  }
  return true;
}

function orderValid(slot, bindings, record) {
  const o = slot.order ?? {};
  const cmp = (other, sign) => !bindings[other] ||
    Math.sign(record.stageIndex - bindings[other].stageIndex) === sign;
  return cmp(o.before, -1) && cmp(o.after, 1);
}

function assignmentValid(story, bindings, presentYear) {
  const stages = new Set();
  const ids = new Set();
  const distinct = (story.stagePolicy ?? "distinct") === "distinct";
  for (const slot of story.slots) {
    const record = bindings[slot.id];
    if (!record) continue;
    if ((distinct && record.stage != null && stages.has(record.stage)) || ids.has(record.memoryId)) return false;
    if (!isDated(record) && !slot.undated) return false;
    if (!satisfies(record, slot.accepts)) return false;
    if (!orderValid(slot, bindings, record)) return false;
    stages.add(record.stage);
    ids.add(record.memoryId);
  }
  const anchor = story.slots.find(s => bindings[s.id]);
  if (!anchor) return false;
  return agesValid(story, bindings, anchor.id, bindings[anchor.id], presentYear);
}

function preferRank(story, bindings) {
  let rank = 0;
  story.slots.forEach((slot, index) => {
    const record = bindings[slot.id];
    if (!record || !slot.prefer) return;
    const sign = slot.prefer === "earliest" ? -1 : 1;
    rank += sign * (record.stageIndex + 1) * (100 ** (story.slots.length - index));
  });
  return rank;
}

function assignmentKey(story, bindings) {
  return story.slots.map(slot => bindings[slot.id]?.memoryId ?? "").join("|");
}

function scoreOf(story, bindings, pool, history, usableStages) {
  const quality = {};
  const reasons = {};
  for (const slot of story.slots) {
    const pick = bindings[slot.id];
    if (!pick) continue;
    quality[slot.id] = slot.strong && satisfies(pick, slot.strong) ? 2 : 1;
    const accepted = pool.filter(r => satisfies(r, slot.accepts)).length;
    reasons[slot.id] = {
      acceptedShare: pool.length ? Math.round(accepted / pool.length * 1000) / 1000 : 0,
      tags: Object.fromEntries(matchedTags(pick, slot).map(t => [t, pick.tags[t]])),
      family: pick.family, workFamily: pick.workFamily,
    };
  }
  const bound = story.slots.filter(s => bindings[s.id]);
  const boundStages = new Set(bound.map(s => bindings[s.id].stage).filter(stage => stage != null));
  const w = s => s.weight ?? 1;
  const components = {
    quality: bound.length ? bound.reduce((n, s) => n + w(s) * quality[s.id], 0) / bound.reduce((n, s) => n + w(s) * 2, 0) : 0,
    coverage: usableStages.size ? boundStages.size / usableStages.size : 0,
    requiredStrength: (() => { const r = story.slots.filter(s => s.required); return r.length ? r.filter(s => quality[s.id] === 2).length / r.length : 0; })(),
    specificity: bound.length ? 1 - bound.reduce((n, s) => n + reasons[s.id].acceptedShare, 0) / bound.length : 0,
    repeatPenalty: history.some(h => h.twist === story.taxonomy.twist) ? 1 : 0,
  };
  const raw = WEIGHTS.quality * components.quality + WEIGHTS.coverage * components.coverage +
    WEIGHTS.requiredStrength * components.requiredStrength + WEIGHTS.specificity * components.specificity -
    WEIGHTS.repeatPenalty * components.repeatPenalty;
  return { quality, reasons, components, raw, boundStages };
}

function better(story, a, b) {
  return b.raw - a.raw || preferRank(story, b.bindings) - preferRank(story, a.bindings) ||
    Object.keys(b.bindings).length - Object.keys(a.bindings).length ||
    assignmentKey(story, a.bindings).localeCompare(assignmentKey(story, b.bindings));
}

function candidatesFor(slot, pool, bindings, pins, distinct = true) {
  const usedStages = new Set(Object.values(bindings).map(r => r.stage).filter(stage => stage != null));
  const usedIds = new Set(Object.values(bindings).map(r => r.memoryId));
  let list = pool.filter(r => (isDated(r) || slot.undated) && satisfies(r, slot.accepts) &&
    !(distinct && r.stage != null && usedStages.has(r.stage)) && !usedIds.has(r.memoryId));
  if (pins[slot.id]) list = list.filter(r => r.memoryId === pins[slot.id]);
  const prefer = slot.prefer === "latest" ? -1 : slot.prefer === "earliest" ? 1 : 0;
  list.sort((a, b) => {
    const qa = satisfies(a, slot.strong) ? 2 : 1, qb = satisfies(b, slot.strong) ? 2 : 1;
    return prefer * (a.stageIndex - b.stageIndex) || qb - qa || (isDated(b) ? 1 : 0) - (isDated(a) ? 1 : 0) ||
      matchedTags(b, slot).length - matchedTags(a, slot).length ||
      String(a.date).localeCompare(String(b.date)) || a.memoryId.localeCompare(b.memoryId);
  });
  return list;
}

// Story gates that do not depend on any one photo: life facts the story needs, themes the user allowed,
// and whether the editor activated the story at all. A held story is complete text that is not offered.
export function storyGates(story, profile, { includeHeld = false } = {}) {
  const info = profile.lifeInfo ?? { kids: [], consent: {} };
  const codes = [];
  const req = story.requires ?? {};
  const missing = [];
  if (req.kids && !info.kids?.some(kid => kid.birthYear != null)) missing.push("kids");
  if (req.marriageYear && info.marriageYear?.value == null) missing.push("marriageYear");
  if (req.birthDate && !info.birthYear) missing.push("birthDate");
  if (missing.length) codes.push({ code: "life_missing", fields: missing });
  const themes = (story.consent ?? []).filter(theme => info.consent?.[theme]?.value !== "granted");
  if (themes.length) codes.push({ code: "consent_required", themes });
  if ((story.activation ?? "active") !== "active" && !includeHeld) codes.push({ code: "activation_held", activation: story.activation });
  return { ok: codes.length === 0, conditions: missing.length === 0, codes };
}

export function matchStory(story, profile, { presentYear = 2026, history = [], pins = {}, covers = null, variantsPresent = false, limit = SEARCH_LIMIT, includeHeld = false } = {}) {
  const undated = story.slots.some(slot => slot.undated);
  const distinct = (story.stagePolicy ?? "distinct") === "distinct";
  const pool = usableRecords(profile, story.sensitivePolicy ?? "avoid", { undated });
  const gates = storyGates(story, profile, { includeHeld });
  const usableStages = new Set(pool.filter(r => r.family !== "medical" && r.stage != null).map(r => r.stage));
  const search = { nodes: 0, truncated: false, complete: true, considered: 0 };
  const solutions = [];
  const slots = story.slots;

  const waived = slot => !!(pins[slot.id] && !pool.some(r => r.memoryId === pins[slot.id]));
  function visit(index, bindings) {
    if (search.nodes >= limit) { search.truncated = true; search.complete = false; return; }
    search.nodes++;
    if (index === slots.length) {
      const missing = slots.filter(s => s.required && !bindings[s.id] && !waived(s));
      if (missing.length || !Object.keys(bindings).length) return;
      if (!assignmentValid(story, bindings, presentYear)) return;
      search.considered++;
      solutions.push(bindings);
      return;
    }
    const slot = slots[index];
    if (waived(slot)) { visit(index + 1, bindings); return; }
    const list = candidatesFor(slot, pool, bindings, pins, distinct);
    if (!slot.required && !pins[slot.id]) visit(index + 1, bindings);
    for (const record of list) visit(index + 1, { ...bindings, [slot.id]: record });
  }
  visit(0, {});

  const ranked = solutions.map(bindings => ({ bindings, ...scoreOf(story, bindings, pool, history, usableStages) }));
  ranked.sort((a, b) => better(story, a, b));
  const playable = covers ? ranked.filter(item => covers(item.bindings)) : [];
  playable.sort((a, b) => better(story, a, b));
  const condition = ranked[0] ?? null;
  const played = history.some(h => h.storyId === story.id);
  const unbound = slots.filter(s => s.required && !condition?.bindings[s.id]).map(s => s.id);
  const boundStages = new Set(Object.values(condition?.bindings ?? {}).map(r => r.stage ?? "undated"));
  const exclusions = [...gates.codes];
  if (!condition && search.truncated) exclusions.push({ code: "search_truncated", nodes: search.nodes });
  else if (unbound.length) exclusions.push({ code: "required_slot_unfilled", slots: unbound });
  if (condition && boundStages.size < (story.minStages ?? 2)) exclusions.push({ code: "too_few_stages", have: boundStages.size, need: story.minStages ?? 2 });
  if (played) exclusions.push({ code: "already_played" });
  if (covers && condition && !playable.length)
    exclusions.push({ code: variantsPresent ? "no_playable_assignment" : "variants_absent" });
  if (search.truncated && condition) exclusions.push({ code: "search_incomplete", nodes: search.nodes });
  const conditionsMet = !!condition && unbound.length === 0 && boundStages.size >= (story.minStages ?? 2) && gates.conditions;
  const eligible = conditionsMet && gates.ok && !played;
  const assemblable = eligible && (!covers || playable.length > 0) && !(search.truncated && !playable.length);
  const reported = (covers && playable[0]) || condition;
  const round = obj => Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, Math.round(v * 1000) / 1000]));
  return {
    storyId: story.id, storyVersion: story.version, eligible, assemblable, exclusions, conditionsMet,
    gated: gates.codes.map(item => item.code),
    scoreKind: SCORE_KIND,
    score: eligible && reported ? Math.round(reported.raw * 1000) / 1000 : null,
    playScore: assemblable && reported ? Math.round(reported.raw * 1000) / 1000 : null,
    conditionScore: eligible && condition ? Math.round(condition.raw * 1000) / 1000 : null,
    components: reported ? round(reported.components) : round({ quality: 0, coverage: 0, requiredStrength: 0, specificity: 0, repeatPenalty: played ? 1 : 0 }),
    bindings: Object.fromEntries(Object.entries(reported?.bindings ?? {}).map(([k, r]) => [k, r.memoryId])),
    conditionBindings: Object.fromEntries(Object.entries(condition?.bindings ?? {}).map(([k, r]) => [k, r.memoryId])),
    quality: reported?.quality ?? {}, reasons: reported?.reasons ?? {},
    usableStages: [...usableStages], boundStages: [...boundStages],
    search, variantsPresent,
    status: {
      plan: true,
      conditionsMet: eligible,
      variantsPresent,
      assemblable,
      verified: null,
      releasable: false,
      scoreKind: SCORE_KIND,
    },
  };
}

export function pickPlayable(ranked) {
  const conditions = ranked.filter(r => r.status?.conditionsMet || r.eligible);
  const chosen = ranked.find(r => r.assemblable) ?? null;
  return {
    chosen,
    bestConditions: ranked.find(r => r.status?.conditionsMet) ?? null,
    skippedUnassemblable: conditions.filter(r => !r.assemblable).map(r => r.storyId),
  };
}

export function rankStories(stories, profile, opts = {}) {
  const results = stories.map(s => {
    const variantsDoc = opts.variants?.[s.id] ?? null;
    const covers = opts.variants ? (bindings => variantsDoc ? opts.coverStory(s, bindings) : false) : null;
    return matchStory(s, profile, { ...opts, variantsPresent: !!variantsDoc, covers });
  });
  if (opts.supersede !== false) applySupersedes(stories, results);
  return results.sort((a, b) => (b.eligible - a.eligible) || ((b.score ?? -1) - (a.score ?? -1)) ||
    a.storyId.localeCompare(b.storyId));
}

// 009-A. A story may name earlier stories it supersedes ("supersedes": ["MS12"]). When the newer story can be
// assembled for this user, the older one is not offered as a new story. Nothing is deleted: the older story keeps
// its files, its version and its saves, and it is still offered to users the newer story cannot reach.
export function applySupersedes(stories, results) {
  const byId = new Map(results.map(r => [r.storyId, r]));
  for (const story of stories) {
    const newer = byId.get(story.id);
    if (!newer?.assemblable) continue;
    for (const old of story.supersedes ?? []) {
      const item = byId.get(old);
      if (!item || !item.eligible) continue;
      item.exclusions = [...item.exclusions, { code: "superseded", by: story.id }];
      item.gated = [...item.gated, "superseded"];
      item.eligible = false;
      item.assemblable = false;
      item.score = null;
      item.playScore = null;
      item.status = { ...item.status, conditionsMet: false, assemblable: false };
    }
  }
  return results;
}
