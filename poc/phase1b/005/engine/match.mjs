// Deterministic story matching. No model call. Every score component is reported.
import { usableRecords } from "./profile.mjs";

export const MATCH_VERSION = "0.1.0";
export const WEIGHTS = Object.freeze({ quality: 0.35, coverage: 0.25, requiredStrength: 0.20, specificity: 0.20, repeatPenalty: 0.2 });

export function satisfies(record, pred = {}) {
  const has = t => Object.hasOwn(record.tags, t);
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

export function matchStory(story, profile, { presentYear = 2026, history = [], pins = {} } = {}) {
  const pool = usableRecords(profile, story.sensitivePolicy ?? "avoid");
  const usableStages = new Set(pool.filter(r => r.family !== "medical").map(r => r.stage));
  const bindings = {}, quality = {}, reasons = {};
  const usedStages = new Set();
  for (const slot of story.slots) {
    let candidates = pool.filter(r => satisfies(r, slot.accepts) && !usedStages.has(r.stage) &&
      orderValid(slot, bindings, r) && agesValid(story, bindings, slot.id, r, presentYear));
    if (pins[slot.id]) candidates = candidates.filter(r => r.memoryId === pins[slot.id]);
    const prefer = slot.prefer === "latest" ? -1 : slot.prefer === "earliest" ? 1 : 0;
    candidates.sort((a, b) => {
      const qa = satisfies(a, slot.strong) ? 2 : 1, qb = satisfies(b, slot.strong) ? 2 : 1;
      return prefer * (a.stageIndex - b.stageIndex) || qb - qa ||
        matchedTags(b, slot).length - matchedTags(a, slot).length ||
        a.date.localeCompare(b.date) || a.memoryId.localeCompare(b.memoryId);
    });
    const pick = candidates[0];
    if (!pick) continue;
    bindings[slot.id] = pick;
    usedStages.add(pick.stage);
    quality[slot.id] = slot.strong && satisfies(pick, slot.strong) ? 2 : 1;
    reasons[slot.id] = { acceptedShare: Math.round(pool.filter(r => satisfies(r, slot.accepts)).length / pool.length * 1000) / 1000, tags: Object.fromEntries(matchedTags(pick, slot).map(t => [t, pick.tags[t]])),
      family: pick.family, workFamily: pick.workFamily, alternatives: candidates.slice(1).map(c => c.memoryId) };
  }
  const missing = story.slots.filter(s => s.required && !bindings[s.id]).map(s => s.id);
  const boundStages = new Set(Object.values(bindings).map(r => r.stage));
  const exclusions = [];
  if (missing.length) exclusions.push({ code: "required_slot_unfilled", slots: missing });
  if (boundStages.size < (story.minStages ?? 2)) exclusions.push({ code: "too_few_stages", have: boundStages.size, need: story.minStages ?? 2 });
  if (history.some(h => h.storyId === story.id)) exclusions.push({ code: "already_played" });
  const eligible = exclusions.length === 0;
  const bound = story.slots.filter(s => bindings[s.id]);
  const w = s => s.weight ?? 1;
  const components = {
    quality: bound.length ? bound.reduce((n, s) => n + w(s) * quality[s.id], 0) / bound.reduce((n, s) => n + w(s) * 2, 0) : 0,
    coverage: usableStages.size ? boundStages.size / usableStages.size : 0,
    requiredStrength: (() => { const r = story.slots.filter(s => s.required); return r.length ? r.filter(s => quality[s.id] === 2).length / r.length : 0; })(),
    // 1 - mean share of this user's usable memories that the bound slots would accept.
    // A story that accepts almost any memory personalizes shallowly.
    specificity: bound.length ? 1 - bound.reduce((n, s) => n + reasons[s.id].acceptedShare, 0) / bound.length : 0,
    repeatPenalty: history.some(h => h.twist === story.taxonomy.twist) ? 1 : 0,
  };
  const raw = WEIGHTS.quality * components.quality + WEIGHTS.coverage * components.coverage +
    WEIGHTS.requiredStrength * components.requiredStrength + WEIGHTS.specificity * components.specificity -
    WEIGHTS.repeatPenalty * components.repeatPenalty;
  return {
    storyId: story.id, storyVersion: story.version, eligible, exclusions,
    score: eligible ? Math.round(raw * 1000) / 1000 : null,
    components: Object.fromEntries(Object.entries(components).map(([k, v]) => [k, Math.round(v * 1000) / 1000])),
    bindings: Object.fromEntries(Object.entries(bindings).map(([k, r]) => [k, r.memoryId])),
    quality, reasons, usableStages: [...usableStages], boundStages: [...boundStages],
  };
}

export function rankStories(stories, profile, opts = {}) {
  const results = stories.map(s => matchStory(s, profile, opts));
  return results.sort((a, b) => (b.eligible - a.eligible) || ((b.score ?? -1) - (a.score ?? -1)) ||
    a.storyId.localeCompare(b.storyId));
}
