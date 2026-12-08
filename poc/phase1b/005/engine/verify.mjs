// Package verification. Structural and policy checks only: passing says nothing about literary quality.
import { THEME_CONFLICTS } from "./lexicon.mjs";
import { usableRecords } from "./profile.mjs";
import { auditPackage, compareChoicePlay } from "./play.mjs";

const TITLE_WORDS = /NOW ?HERE|지금 여기|어디에도 없는/;

// ---- play-time conditions -------------------------------------------------
// state: { slot, local: {flags, clues}, chapters: {slot: {flags, clues}}, hidden }
export function evalCond(c, st) {
  if (c.all) return c.all.every(x => evalCond(x, st));
  if (c.any) return c.any.some(x => evalCond(x, st));
  if (c.not) return !evalCond(c.not, st);
  if (c.flag && !c.of && !c.count) return matchValue(st.local?.flags?.[c.flag], c);
  if (c.of) return matchValue(st.chapters[c.of]?.flags?.[c.flag], c);
  if (c.clue) return !!(st.local?.clues?.has(c.clue) || Object.values(st.chapters).some(ch => ch.clues.has(c.clue)));
  if (c.played) return !!st.chapters[c.played];
  if (c.hidden) return !!st.hidden;
  if (c.clueCount) return cmp(Object.values(st.chapters).filter(ch => ch.clues.has(c.clueCount)).length, c);
  if (c.count) return cmp(Object.values(st.chapters).filter(ch => matchValue(ch.flags[c.count.flag], c.count)).length, c);
  throw new Error("Unknown condition " + JSON.stringify(c));
}
const matchValue = (v, c) => v !== undefined && (c.eq !== undefined ? v === c.eq : c.in ? c.in.includes(v) : true);
const cmp = (n, c) => (c.gte == null || n >= c.gte) && (c.lte == null || n <= c.lte);
const isLocal = c => c.all ? c.all.every(isLocal) : c.any ? c.any.every(isLocal) : c.not ? isLocal(c.not) : !!(c.flag && !c.of && !c.count);
const guardClues = c => c.clue ? [c.clue] : c.all ? c.all.flatMap(guardClues) : [];

// Enumerate every play path through a block list. Returns end states {flags, clues}.
// Cross-chapter conditions are explored both ways. Payoffs need an earlier clue or a guard.
function walk(blocks, state, ctx, errors, where) {
  let states = [state];
  for (const b of blocks) {
    const next = [];
    for (const s of states) {
      if (b.clue) next.push({ ...s, clues: new Set([...s.clues, b.clue]) });
      else if (b.payoff) {
        if (!s.clues.has(b.payoff) && !s.guards.has(b.payoff) && !ctx.preClues.has(b.payoff))
          errors.push({ code: "payoff_before_plant", where, clue: b.payoff });
        next.push(s);
      } else if (b.choice) {
        for (const o of b.choice.options) {
          const s2 = { ...s, flags: { ...s.flags, ...o.set }, path: [...s.path, b.choice.id + "=" + o.id] };
          next.push(...walk(o.then, s2, ctx, errors, where));
        }
      } else if (b.if) {
        const guarded = { ...s, guards: new Set([...s.guards, ...guardClues(b.if)]) };
        if (isLocal(b.if)) {
          const ok = evalCond(b.if, { local: { flags: s.flags, clues: s.clues }, chapters: {} });
          next.push(...walk(ok ? b.then : b.else ?? [], ok ? guarded : s, ctx, errors, where));
        } else {
          next.push(...walk(b.then, guarded, ctx, errors, where));
          next.push(...walk(b.else ?? [], s, ctx, errors, where));
        }
      } else next.push(s);
    }
    states = next;
  }
  return states;
}

function textBlocks(blocks, fn) {
  for (const b of blocks) {
    if (b.n != null || b.t != null || b.cue != null) fn(b.n ?? b.t ?? b.cue, b);
    if (b.choice) { fn(b.choice.prompt ?? "", b); b.choice.options.forEach(o => { fn(o.label ?? "", b); textBlocks(o.then, fn); }); }
    if (b.if) { textBlocks(b.then, fn); textBlocks(b.else ?? [], fn); }
  }
}

function findFlagRefs(blocks, out = []) {
  for (const b of blocks) {
    if (b.if) { collectCondFlags(b.if, out); findFlagRefs(b.then, out); findFlagRefs(b.else ?? [], out); }
    if (b.choice) b.choice.options.forEach(o => findFlagRefs(o.then, out));
  }
  return out;
}
function collectCondFlags(c, out) {
  if (c.all) c.all.forEach(x => collectCondFlags(x, out));
  else if (c.any) c.any.forEach(x => collectCondFlags(x, out));
  else if (c.not) collectCondFlags(c.not, out);
  else if (c.count) out.push(c.count.flag);
  else if (c.flag) out.push(c.flag);
  return out;
}

export function verifyPackage(pkg, story, profile, options = {}) {
  const { frozen = null, played = [], presentYear = 2026 } = options;
  void presentYear;
  const errors = [], warnings = [];
  const usable = new Set(usableRecords(profile, story.sensitivePolicy ?? "avoid", { undated: story.slots.some(slot => slot.undated) }).map(r => r.memoryId));
  const live = pkg.chapters.filter(c => !c.withdrawn);
  for (const i of pkg.issues) errors.push(i);
  // policy: life facts and theme consent
  const info = profile.lifeInfo ?? { consent: {} };
  for (const theme of story.consent ?? []) if (info.consent?.[theme]?.value !== "granted") errors.push({ code: "consent_missing", theme });
  for (const ref of pkg.lifeRefs ?? []) {
    const known = ref === "subject.birthDate" ? !!profile.birthDate : !!profile.facts[ref];
    if (!known) errors.push({ code: "life_ref_missing", ref });
  }
  if ((story.activation ?? "active") !== "active" && !options.includeHeld) errors.push({ code: "activation_held" });
  // policy: records
  for (const id of pkg.records) if (!usable.has(id)) errors.push({ code: "restricted_memory", memoryId: id });
  const gapHit = live.filter(c => profile.gaps.some(g => c.date >= g.startDate && c.date <= g.endDate));
  for (const c of gapHit) errors.push({ code: "chapter_in_gap", slot: c.slot });
  // themes
  const forbidden = new Set(profile.forbidden);
  const allBeats = [...live.flatMap(c => c.beats.map(b => ({ ...b, where: c.slot }))),
    ...Object.entries(pkg.frame).flatMap(([p, bs]) => bs.map(b => ({ ...b, where: p })))];
  for (const b of allBeats) for (const t of b.themes ?? [])
    for (const f of THEME_CONFLICTS[t] ?? []) if (forbidden.has(f)) errors.push({ code: "forbidden_theme", variant: b.variant, theme: t });
  // tokens and title
  for (const b of allBeats) textBlocks(b.blocks, (text) => {
    if (/\{\{|\}\}/.test(text)) errors.push({ code: "unresolved_token", variant: b.variant });
    if (TITLE_WORDS.test(text)) errors.push({ code: "title_leak", variant: b.variant });
  });
  const titleOutsideFinale = allBeats.filter(b => b.where !== "finale" && JSON.stringify(b.blocks).includes('"title":true'));
  for (const b of titleOutsideFinale) errors.push({ code: "title_outside_finale", variant: b.variant });
  const finaleHasTitle = (pkg.frame.finale ?? []).some(b => JSON.stringify(b.blocks).includes('"title":true'));
  if (!finaleHasTitle) errors.push({ code: "finale_without_title" });
  // ages
  for (const c of live) for (const [name, age] of Object.entries(c.ages ?? {})) {
    const spec = story.characters[name];
    if (age < (spec.min ?? 0) || age > (spec.max ?? 120)) errors.push({ code: "implausible_age", slot: c.slot, name, age });
  }
  // mandatory beats
  const present = new Set(allBeats.map(b => b.beat));
  for (const m of story.mandatoryBeats ?? []) if (!present.has(m)) errors.push({ code: "mandatory_missing", beat: m });
  for (const c of live) {
    const blocks = c.beats.flatMap(b => b.blocks);
    const refs = new Set([...findFlagRefs(blocks), ...findFlagRefs(Object.values(pkg.frame).flat().flatMap(b => b.blocks)),
      ...live.filter(o => o !== c).flatMap(o => findFlagRefs(o.beats.flatMap(b => b.blocks))),
      ...collectCondFlags(story.hiddenUnlock ?? { all: [] }, [])]);
    const flatten = x => [x, ...(x.choice ? x.choice.options.flatMap(o => o.then.flatMap(flatten)) : []),
      ...(x.if ? [...x.then, ...(x.else ?? [])].flatMap(flatten) : [])];
    for (const b of blocks.flatMap(flatten)) {
      if (!b.choice) continue;
      const keys = b.choice.options.map(o => JSON.stringify(o.set));
      if (new Set(keys).size !== keys.length) errors.push({ code: "indistinct_options", choice: b.choice.id });
      const flags = new Set(b.choice.options.flatMap(o => Object.keys(o.set)));
      if (![...flags].some(f => refs.has(f))) warnings.push({ code: "choice_without_downstream_effect", choice: b.choice.id, slot: c.slot });
      for (const o of b.choice.options) if (!o.then.length) warnings.push({ code: "empty_option", choice: b.choice.id, option: o.id });
    }
  }
  const audit = auditPackage(pkg, story);
  errors.push(...audit.errors);
  warnings.push(...audit.warnings);
  errors.push(...compareChoicePlay(pkg, story));
  if (story.hiddenUnlock && !audit.stats.hiddenReachable) errors.push({ code: "hidden_unreachable" });
  if (story.hiddenUnlock && audit.stats.hiddenAlways) warnings.push({ code: "hidden_trivial" });
  const slots = live.map(c => c.slot);
  // freeze
  if (frozen) for (const s of played) {
    const before = frozen.chapters.find(c => c.slot === s), now = pkg.chapters.find(c => c.slot === s);
    if (before && now && !now.withdrawn && now.hash !== before.hash) errors.push({ code: "frozen_changed", slot: s });
  }
  return { ok: errors.length === 0, errors, warnings,
    stats: { chapters: live.length, withdrawn: pkg.chapters.length - live.length,
      hiddenReachable: audit.stats.hiddenReachable, orderings: audit.stats.orders, playLeaves: audit.stats.leaves,
      playNodes: audit.stats.nodes, verificationComplete: audit.complete, records: pkg.records.length, slots } };
}
