// Runtime assembly: authored variants + one user's bound memories -> a playable package.
// No model call. The same input, library and seed always give the same package hash.
import { fillText } from "./text.mjs";
import { satisfies, characterAge } from "./match.mjs";
import { usableRecords } from "./profile.mjs";
import { hashOf, sha256 } from "./content.mjs";

export const ENGINE_VERSION = "0.2.0";
export const PACKAGE_SCHEMA = "nowhere.personalized-package/0.1";

function seededRank(seed, ...parts) { return sha256([seed, ...parts].join("|")); }

// Assembly-time predicate over a chapter context.
export function whenHolds(pred = {}, ctx) {
  const rec = ctx.refs.rec;
  if (pred.bound && !pred.bound.every(s => ctx.bound.has(s))) return false;
  if (pred.unbound && pred.unbound.some(s => ctx.bound.has(s))) return false;
  if (pred.hasSecondary != null && pred.hasSecondary !== !!ctx.refs.rec2) return false;
  if (pred.age) for (const [name, r] of Object.entries(pred.age)) {
    const a = ctx.ages[name];
    if (a == null || (r.lte != null && a > r.lte) || (r.gte != null && a < r.gte)) return false;
  }
  const recPred = ["families", "notFamilies", "workFamily", "tagsAll", "tagsAny", "notTags", "anyOf"];
  if (recPred.some(k => pred[k])) {
    if (!rec || !satisfies(rec, Object.fromEntries(recPred.filter(k => pred[k]).map(k => [k, pred[k]])))) return false;
  }
  if (pred.visualMatch && !(rec && new RegExp(pred.visualMatch).test(ctx.facts[rec.memoryId + ".visual"]?.value ?? ""))) return false;
  return true;
}

function specificity(pred = {}) {
  return Object.values(pred).reduce((n, v) => n + (Array.isArray(v) ? v.length : typeof v === "object" ? Object.keys(v).length : 1), 0);
}

function compileBlocks(blocks, ctx, out) {
  const result = [];
  for (const b of blocks) {
    if (b.when) {
      const branch = whenHolds(b.when, ctx) ? b.then : (b.else ?? []);
      result.push(...compileBlocks(branch, ctx, out));
    } else if (b.n != null || b.t != null || b.cue != null) {
      const key = b.n != null ? "n" : b.cue != null ? "cue" : "t";
      const filled = fillText(b[key], ctx);
      filled.refs.forEach(r => out.refs.add(r));
      result.push(b.s ? { s: b.s, t: filled.text, refs: filled.refs } : { [key]: filled.text, refs: filled.refs });
    } else if (b.record) {
      const r = ctx.refs[b.record];
      if (!r) throw new Error("Record ref not bound: " + b.record);
      out.records.add(r.memoryId);
      result.push({ record: r.memoryId, ref: b.record, caption: b.caption });
    } else if (b.choice) {
      result.push({ choice: { ...b.choice, options: b.choice.options.map(o => ({ ...o, then: compileBlocks(o.then, ctx, out) })) } });
    } else if (b.if) {
      result.push({ if: b.if, then: compileBlocks(b.then, ctx, out), else: compileBlocks(b.else ?? [], ctx, out) });
    } else result.push({ ...b });
  }
  return result;
}

function pickVariant(variants, beat, ctx, seed, scope) {
  const pool = variants.filter(v => v.beat === beat && whenHolds(v.when, ctx));
  if (!pool.length) return null;
  pool.sort((a, b) => specificity(b.when) - specificity(a.when) ||
    seededRank(seed, scope, beat, a.id).localeCompare(seededRank(seed, scope, beat, b.id)));
  return { chosen: pool[0], considered: pool.map(v => v.id) };
}

function secondaryOf(slot, rec, profile, story, taken) {
  if (!slot.revisit) return null;
  const same = usableRecords(profile, story.sensitivePolicy ?? "avoid")
    .filter(r => r.memoryId !== rec.memoryId && r.stage === rec.stage && r.placeType === rec.placeType && !taken.has(r.memoryId));
  return same.sort((a, b) => b.date.localeCompare(a.date))[0] ?? null;
}

export function assemble({ story, variantsDoc, profile, match, seed = "seed-0", presentYear = 2026, library, frozen = null, played = [] }) {
  if (!variantsDoc) throw new Error("No authored variants for " + story.id);
  const variants = variantsDoc.variants;
  const byId = Object.fromEntries(profile.records.map(r => [r.memoryId, r]));
  const slotRecords = Object.fromEntries(Object.entries(match.bindings).map(([s, id]) => [s, byId[id]]));
  const bound = new Set(Object.keys(slotRecords));
  const slotRefs = Object.fromEntries(Object.entries(slotRecords).map(([s, r]) => ["@" + s, r]));
  const taken = new Set(Object.values(match.bindings));
  const chapters = [], selections = [], issues = [];
  const allRecords = new Set();
  for (const slot of story.slots) {
    const rec = slotRecords[slot.id];
    const prior = frozen?.chapters.find(c => c.slot === slot.id && !c.withdrawn);
    if (prior && played.includes(slot.id)) {
      // A played chapter never changes. It is kept verbatim or, if its memory is no longer usable, withdrawn.
      const still = usableRecords(profile, story.sensitivePolicy ?? "avoid").some(r => r.memoryId === prior.memoryId);
      if (still && prior.memoryId === rec?.memoryId) {
        chapters.push(structuredClone(prior));
        prior.records.forEach(m => allRecords.add(m));
        continue;
      }
      chapters.push({ slot: slot.id, memoryId: prior.memoryId, withdrawn: true, reason: still ? "rebound" : "memory_no_longer_usable", hash: prior.hash });
      continue;
    }
    if (!rec) continue;
    const rec2 = secondaryOf(slot, rec, profile, story, taken);
    if (rec2) taken.add(rec2.memoryId);
    const [early, late] = rec2 ? [rec, rec2].sort((a, b) => a.date.localeCompare(b.date)) : [rec, rec];
    const ages = {};
    for (const [name, c] of Object.entries(story.characters ?? {}))
      if (!c.appearsIn || c.appearsIn.includes(slot.id)) {
        const a = characterAge(story, name, slotRecords, rec, presentYear);
        if (a != null) ages[name] = a;
      }
    const ctx = { refs: { ...slotRefs, rec, rec2, early, late }, facts: profile.facts, ages, bound };
    const out = { refs: new Set(), records: new Set() };
    const beats = [];
    for (const beat of slot.beats ?? []) {
      const pick = pickVariant(variants, beat, ctx, seed, slot.id);
      if (!pick) { issues.push({ code: "missing_variant", slot: slot.id, beat }); continue; }
      selections.push({ scope: slot.id, beat, variant: pick.chosen.id, considered: pick.considered });
      beats.push({ beat, variant: pick.chosen.id, meta: pick.chosen.meta ?? {}, themes: pick.chosen.themes ?? [],
        blocks: compileBlocks(pick.chosen.body, ctx, out) });
    }
    const chapter = { slot: slot.id, memoryId: rec.memoryId, secondary: rec2?.memoryId ?? null, stage: rec.stage,
      date: rec.date, ages, beats, refs: [...out.refs].sort(), records: [...new Set([rec.memoryId, ...out.records])].sort() };
    chapter.hash = hashOf({ ...chapter, hash: undefined });
    chapter.records.forEach(m => allRecords.add(m));
    chapters.push(chapter);
  }
  const frame = {};
  const frameCtx = { refs: { ...slotRefs }, facts: profile.facts, ages: {}, bound };
  for (const [part, beatList] of Object.entries(story.frame ?? {})) {
    frame[part] = [];
    for (const beat of beatList) {
      const pick = pickVariant(variants, beat, frameCtx, seed, part);
      if (!pick) { issues.push({ code: "missing_variant", slot: part, beat }); continue; }
      const out = { refs: new Set(), records: new Set() };
      selections.push({ scope: part, beat, variant: pick.chosen.id, considered: pick.considered });
      let blocks = compileBlocks(pick.chosen.body, frameCtx, out);
      blocks = expandGenerated(blocks, chapters, profile);
      out.records.forEach(m => allRecords.add(m));
      frame[part].push({ beat, variant: pick.chosen.id, themes: pick.chosen.themes ?? [], blocks, refs: [...out.refs].sort() });
    }
  }
  const pkg = {
    schema: PACKAGE_SCHEMA, engineVersion: ENGINE_VERSION, storyId: story.id, storyVersion: story.version, title: story.title,
    userId: profile.userId, userLabel: profile.label, seed, presentYear, libraryHash: library?.hash ?? null,
    match: { score: match.score, bindings: match.bindings, components: match.components },
    hiddenUnlock: story.hiddenUnlock ?? null, chapters, frame, selections, issues,
    records: [...allRecords].sort(),
    authorship: { authored: "development-time library (Claude Opus 5.5, " + story.id + " " + story.version + ")",
      assembled: "runtime engine " + ENGINE_VERSION + ", deterministic, no model call" },
  };
  pkg.hash = hashOf({ ...pkg, hash: undefined });
  return pkg;
}

export function assignmentCovers({ story, variantsDoc, profile, bindings, presentYear = 2026 }) {
  if (!variantsDoc?.variants?.length) return false;
  const byId = Object.fromEntries(profile.records.map(r => [r.memoryId, r]));
  const slotRecords = {};
  for (const [slot, value] of Object.entries(bindings)) {
    const rec = typeof value === "string" ? byId[value] : value;
    if (!rec) return false;
    slotRecords[slot] = rec;
  }
  const variants = variantsDoc.variants;
  const taken = new Set(Object.values(slotRecords).map(r => r.memoryId));
  const slotRefs = Object.fromEntries(Object.entries(slotRecords).map(([s, r]) => ["@" + s, r]));
  const bound = new Set(Object.keys(slotRecords));
  for (const slot of story.slots) {
    const rec = slotRecords[slot.id];
    if (!rec) continue;
    const rec2 = secondaryOf(slot, rec, profile, story, taken);
    if (rec2) taken.add(rec2.memoryId);
    const ages = {};
    for (const [name, c] of Object.entries(story.characters ?? {})) {
      if (c.appearsIn && !c.appearsIn.includes(slot.id)) continue;
      const age = characterAge(story, name, slotRecords, rec, presentYear);
      if (age != null) ages[name] = age;
    }
    const ctx = { refs: { ...slotRefs, rec, rec2, early: rec, late: rec2 ?? rec }, facts: profile.facts, ages, bound };
    for (const beat of slot.beats ?? []) if (!pickVariant(variants, beat, ctx, "cover", slot.id)) return false;
  }
  const frameCtx = { refs: slotRefs, facts: profile.facts, ages: {}, bound };
  for (const beats of Object.values(story.frame ?? {})) {
    for (const beat of beats) if (!pickVariant(variants, beat, frameCtx, "cover", "frame")) return false;
  }
  return true;
}

// Blocks whose content is generated from the bound chapters: case lists and credits.
function expandGenerated(blocks, chapters, profile) {
  return blocks.map(b => {
    if (b.caselist) return { caselist: chapters.filter(c => !c.withdrawn).map(c => ({
      slot: c.slot, memoryId: c.memoryId, date: c.date,
      place: profile.facts[c.memoryId + ".placeLabel"].value,
      label: c.beats.map(x => x.meta?.caseLabel).find(Boolean) ?? null })) };
    if (b.credits) {
      const ids = [...new Set(chapters.filter(c => !c.withdrawn).flatMap(c => c.records))];
      const recs = ids.map(id => profile.records.find(r => r.memoryId === id)).sort((a, b) => a.date.localeCompare(b.date));
      return { credits: { style: b.credits.style, entries: recs.map(r => {
        const tag = Object.keys(b.credits.lines).find(t => t !== "default" && r.tags[t]);
        const line = tag ? b.credits.lines[tag] : b.credits.lines.default ?? null;
        return { memoryId: r.memoryId, photoRef: r.photoRef, date: r.date, age: r.age,
          place: profile.facts[r.memoryId + ".placeLabel"].value, visual: profile.facts[r.memoryId + ".visual"].value,
          line: line === "@visual" ? profile.facts[r.memoryId + ".visual"].value : line };
      }) } };
    }
    if (b.choice) return { choice: { ...b.choice, options: b.choice.options.map(o => ({ ...o, then: expandGenerated(o.then, chapters, profile) })) } };
    if (b.if) return { ...b, then: expandGenerated(b.then, chapters, profile), else: expandGenerated(b.else ?? [], chapters, profile) };
    return b;
  });
}
