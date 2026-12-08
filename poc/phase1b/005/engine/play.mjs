// Shared play-state transitions for the verifier and the future player.
// No model call and no UI. Conditional text is evaluated against visited chapters only.
import { evalCond } from "./verify.mjs";

export const PLAY_LIMITS = Object.freeze({ maxLeaves: 30000, maxChaptersForFullOrder: 7 });

function cloneLocal(local) {
  return { flags: { ...local.flags }, clues: new Set(local.clues) };
}

function viewOf(session, local, hidden = false) {
  return {
    local: {
      flags: { ...(session.carriedFlags ?? {}), ...local.flags },
      clues: new Set([...(session.prologueClues ?? []), ...(session.carriedClues ?? []), ...local.clues]),
    },
    chapters: session.chapters,
    hidden,
  };
}

function knownClue(session, local, clue) {
  if (session.prologueClues.has(clue) || local.clues.has(clue) || session.carriedClues?.has(clue)) return true;
  return Object.values(session.chapters).some(ch => ch.clues.has(clue));
}

function slotsIn(cond, out = []) {
  if (!cond || typeof cond !== "object") return out;
  if (cond.all) cond.all.forEach(item => slotsIn(item, out));
  else if (cond.any) cond.any.forEach(item => slotsIn(item, out));
  else if (cond.not) slotsIn(cond.not, out);
  else {
    if (cond.of) out.push(cond.of);
    if (cond.played) out.push(cond.played);
  }
  return out;
}

function copySession(session) {
  return {
    chapters: Object.fromEntries(Object.entries(session.chapters).map(([id, ch]) => [id, {
      flags: { ...ch.flags }, clues: new Set(ch.clues), choices: { ...ch.choices },
    }])),
    visited: [...session.visited],
    withdrawn: session.withdrawn,
    prologueClues: session.prologueClues,
    hidden: session.hidden,
    carriedClues: new Set(session.carriedClues ?? []),
    carriedFlags: { ...(session.carriedFlags ?? {}) },
  };
}

function explore(blocks, session, local, acc, hidden, emit, budget) {
  const step = (index, here, state) => {
    budget.nodes++;
    if (budget.truncated) return;
    if (index >= blocks.length) { emit(here, state); return; }
    const block = blocks[index];
    if (block.choice) {
      for (const option of block.choice.options) {
        const nextLocal = { flags: { ...here.flags, ...option.set }, clues: new Set(here.clues) };
        const next = {
          lines: state.lines.concat(option.label ?? ""),
          choices: [...state.choices, block.choice.id + "=" + option.id],
          errors: [...state.errors], scene: state.scene, sawTitle: state.sawTitle, order: state.order,
        };
        explore(option.then.map(item => ({ ...item, scene: item.scene ?? state.scene })), session, nextLocal, next, hidden, (local2, state2) => step(index + 1, local2, state2), budget);
      }
      return;
    }
    if (block.if) {
      const ok = evalCond(block.if, viewOf(session, here, hidden));
      const missing = slotsIn(block.if).filter(slot => !session.chapters[slot]);
      const errors = [...state.errors];
      if (ok && missing.length) errors.push({ code: missing.some(slot => session.withdrawn.has(slot)) ? "withdrawn_state_leaked" : "unvisited_chapter_ref", slot: missing[0], scene: state.scene, order: state.order, path: state.choices });
      const branch = (ok ? block.then : block.else ?? []).map(item => ({ ...item, scene: item.scene ?? state.scene }));
      explore(branch, session, here, { ...state, errors }, hidden, (local2, state2) => step(index + 1, local2, state2), budget);
      return;
    }
    const errors = [...state.errors];
    if (block.payoff && !knownClue(session, here, block.payoff))
      errors.push({ code: "payoff_before_plant", clue: block.payoff, scene: block.scene ?? state.scene, order: state.order, path: state.choices, slot: block.slot });
    if (block.readsChapter) {
      if (session.withdrawn.has(block.readsChapter)) errors.push({ code: "withdrawn_state_leaked", slot: block.readsChapter, scene: block.scene ?? state.scene, order: state.order, path: state.choices });
      else if (!session.chapters[block.readsChapter]) errors.push({ code: "unvisited_chapter_ref", slot: block.readsChapter, scene: block.scene ?? state.scene, order: state.order, path: state.choices });
    }
    const nextLocal = block.clue ? { flags: here.flags, clues: new Set([...here.clues, block.clue]) } : here;
    const line = block.n ?? block.t ?? block.cue ?? null;
    step(index + 1, nextLocal, {
      ...state, errors, sawTitle: state.sawTitle || block.title === true,
      lines: line == null ? state.lines : state.lines.concat(line),
    });
  };
  step(0, local, acc);
}

function tagged(pieces, scene) {
  return pieces.flatMap(piece => (piece.blocks ?? []).map(block => ({ ...block, scene: piece.variant ?? scene, slot: piece.slot })));
}

function commit(session, chapter, local, acc) {
  const next = copySession(session);
  const gained = [...local.clues].filter(clue => !session.prologueClues.has(clue));
  next.chapters[chapter.slot] = { flags: { ...local.flags }, clues: new Set(gained), choices: Object.fromEntries(acc.choices.map(item => item.split("="))) };
  next.visited = [...session.visited, chapter.slot];
  return next;
}

function permutations(list) {
  if (list.length <= 1) return [list];
  return list.flatMap((item, index) => permutations([...list.slice(0, index), ...list.slice(index + 1)]).map(rest => [item, ...rest]));
}

function blank(order) {
  return { lines: [], choices: [], errors: [], scene: null, sawTitle: false, order };
}

export function auditPackage(pkg, story, { maxLeaves = PLAY_LIMITS.maxLeaves } = {}) {
  const errors = [];
  const warnings = [];
  const budget = { nodes: 0, leaves: 0, truncated: false, maxLeaves };
  const live = pkg.chapters.filter(c => !c.withdrawn);
  const withdrawn = new Set(pkg.chapters.filter(c => c.withdrawn).map(c => c.slot));
  const base = { chapters: {}, visited: [], withdrawn, prologueClues: new Set(), hidden: false };
  const prologue = tagged(pkg.frame?.prologue ?? []);
  const starts = [];
  explore(prologue, base, { flags: {}, clues: new Set() }, blank([]), false, (local, acc) => {
    const session = copySession(base);
    session.prologueClues = new Set(local.clues);
    // A prologue choice is read by every later section (009-A). Before this, prologue flags were dropped at the map.
    session.carriedFlags = { ...local.flags };
    starts.push({ session, errors: acc.errors });
  }, budget);
  if (!starts.length) starts.push({ session: base, errors: [] });

  const orders = live.length <= PLAY_LIMITS.maxChaptersForFullOrder ? permutations(live) : [live];
  if (live.length > PLAY_LIMITS.maxChaptersForFullOrder) budget.truncated = true;
  const hiddenByChoices = new Map();
  let reachable = false;
  let always = true;
  let leaves = 0;
  const finaleBlocks = tagged(pkg.frame?.finale ?? []);

  function finaleLeaves(session, startLocal, hiddenPlayed, order, choices) {
    const found = [];
    explore(finaleBlocks, session, startLocal, { ...blank(order), choices: [...choices], errors: [] }, hiddenPlayed, (_local, acc) => {
      found.push(acc);
    }, budget);
    return found;
  }

  function playFinale(session, priorErrors, order, choices) {
    const skip = finaleLeaves(session, { flags: {}, clues: new Set() }, false, order, choices);
    const revealed = finaleLeaves(session, { flags: {}, clues: new Set() }, true, order, choices);
    const revealedByPath = new Map(revealed.map(acc => [acc.choices.join("\n"), acc]));
    const leaves = skip.length ? skip : [{ ...blank(order), choices, errors: [], sawTitle: false }];
    for (const acc of leaves) {
      if (!acc.sawTitle) {
        const alt = revealedByPath.get(acc.choices.join("\n"));
        errors.push({ code: alt?.sawTitle ? "ending_requires_hidden" : "finale_unreachable_in_order", order, path: acc.choices, hidden: false });
      }
      for (const error of acc.errors) errors.push({ ...error, order, path: acc.choices });
    }
    for (const error of priorErrors) errors.push({ ...error, order, path: choices });
    const hiddenOpen = story.hiddenUnlock ? evalCond(story.hiddenUnlock, {
      chapters: session.chapters, local: { flags: {}, clues: session.prologueClues }, hidden: false,
    }) : false;
    if (!hiddenOpen) return;
    const hiddenBlocks = tagged(pkg.frame?.hidden ?? []);
    explore(hiddenBlocks, session, { flags: {}, clues: new Set() }, { ...blank(order), choices: [...choices], errors: [] }, true, (local, acc) => {
      const carried = copySession(session);
      carried.carriedClues = new Set(local.clues);
      carried.carriedFlags = { ...local.flags };
      const path = [...choices, ...acc.choices];
      const ends = finaleLeaves(carried, { flags: { ...local.flags }, clues: new Set(local.clues) }, true, order, path);
      const finaleEnds = ends.length ? ends : [{ ...blank(order), choices: path, errors: [], sawTitle: false }];
      for (const end of finaleEnds) {
        if (!end.sawTitle) errors.push({ code: "finale_unreachable_in_order", order, path: end.choices, hidden: true });
        for (const error of end.errors) errors.push({ ...error, order, path: end.choices, hidden: true });
      }
      for (const error of acc.errors) errors.push({ ...error, order, path: acc.choices, hidden: true });
    }, budget);
  }

  for (const start of starts) for (const error of start.errors) errors.push(error);

  function playFrom(index, order, session, carried) {
    if (budget.truncated) return;
    if (index === order.length) {
      if (++budget.leaves > budget.maxLeaves) { budget.truncated = true; return; }
      leaves++;
      const key = order.map(ch => ch.slot + ":" + [...(session.chapters[ch.slot]?.choices ? Object.entries(session.chapters[ch.slot].choices) : [])].sort().join(",")).sort().join("|");
      const clueKey = order.map(ch => [...(session.chapters[ch.slot]?.clues ?? [])].sort().join(",")).sort().join("|");
      const hidden = story.hiddenUnlock ? evalCond(story.hiddenUnlock, { chapters: session.chapters, local: { flags: {}, clues: session.prologueClues }, hidden: false }) : false;
      reachable = reachable || hidden;
      always = always && hidden;
      const bucket = hiddenByChoices.get(key) ?? { hidden: new Set(), clues: new Set() };
      bucket.hidden.add(hidden);
      bucket.clues.add(clueKey);
      hiddenByChoices.set(key, bucket);
      playFinale(session, carried, order.map(ch => ch.slot), order.flatMap(ch => Object.entries(session.chapters[ch.slot]?.choices ?? {}).map(([k, v]) => k + "=" + v)));
      return;
    }
    const chapter = order[index];
    const blocks = tagged(chapter.beats, chapter.slot);
    explore(blocks, session, { flags: {}, clues: new Set() }, blank(order.map(ch => ch.slot)), false, (local, acc) => {
      playFrom(index + 1, order, commit(session, chapter, local, acc), [...carried, ...acc.errors]);
    }, budget);
  }
  for (const order of orders) for (const start of starts) playFrom(0, order, start.session, []);

  for (const [key, bucket] of hiddenByChoices) {
    if (bucket.hidden.size > 1 && bucket.clues.size === 1)
      errors.push({ code: "hidden_order_dependent", path: key.split("|") });
    else if (bucket.hidden.size > 1)
      warnings.push({ code: "hidden_order_dependent", path: key.split("|") });
  }
  if (budget.truncated) errors.push({ code: "verification_incomplete", nodes: budget.nodes, orders: orders.length });
  return {
    errors, warnings, complete: !budget.truncated,
    stats: { leaves, orders: orders.length, nodes: budget.nodes, hiddenReachable: reachable, hiddenAlways: story.hiddenUnlock ? always : false },
  };
}

function follow(blocks, session, local, pick, acc, hidden) {
  let here = local;
  let state = acc;
  const walk = list => {
    for (const block of list) {
      if (block.choice) {
        const option = block.choice.options.find(item => item.id === pick(block.choice)) ?? block.choice.options[0];
        here = { flags: { ...here.flags, ...option.set }, clues: new Set(here.clues) };
        state = { ...state, choices: [...state.choices, block.choice.id + "=" + option.id] };
        walk(option.then);
      } else if (block.if) {
        walk(evalCond(block.if, viewOf(session, here, hidden)) ? block.then : (block.else ?? []));
      } else if (block.payoff && !knownClue(session, here, block.payoff)) {
        state = { ...state, errors: [...state.errors, { code: "payoff_before_plant", clue: block.payoff }] };
      } else {
        if (block.clue) here = { flags: here.flags, clues: new Set([...here.clues, block.clue]) };
        const line = block.n ?? block.t ?? block.cue;
        if (line != null) state = { ...state, lines: state.lines.concat(line) };
        if (block.title) state = { ...state, sawTitle: true };
      }
    }
  };
  walk(blocks);
  return { here, state };
}

export function compareChoicePlay(pkg, story) {
  const live = pkg.chapters.filter(c => !c.withdrawn);
  const found = [];
  const choices = [];
  const scan = (blocks, prefix, slot) => blocks.forEach(block => {
    if (block.choice) {
      choices.push({ slot, choice: block.choice, prefix });
      block.choice.options.forEach(option => scan(option.then, [...prefix, { id: block.choice.id, option: option.id }], slot));
    }
    if (block.if) { scan(block.then, prefix, slot); scan(block.else ?? [], prefix, slot); }
  });
  const prologueChoices = [];
  scan(tagged(pkg.frame?.prologue ?? []), [], "prologue");
  prologueChoices.push(...choices.splice(0));
  for (const chapter of live) chapter.beats.forEach(beat => scan(beat.blocks, [], chapter.slot));
  // One play-through with a pick function. Prologue flags are carried, as in the player (009-A).
  const trace = (pick, target) => {
    let reached = false;
    const watch = choice => { if (choice.id === target) reached = true; return pick(choice); };
    const base = { chapters: {}, visited: [], withdrawn: new Set(), prologueClues: new Set(), hidden: false };
    const opened = follow(tagged(pkg.frame?.prologue ?? []), base, { flags: {}, clues: new Set() }, watch, blank([]), false);
    base.prologueClues = new Set(opened.here.clues);
    base.carriedFlags = { ...opened.here.flags };
    let session = copySession(base);
    const lines = [];
    for (const chapter of live) {
      const played = follow(tagged(chapter.beats), session, { flags: {}, clues: new Set() }, watch, blank([]), false);
      lines.push(...played.state.lines);
      session = commit(session, chapter, played.here, played.state);
    }
    const finale = follow(tagged(pkg.frame?.finale ?? []), session, { flags: {}, clues: new Set() }, watch, blank([]), false);
    return { text: lines.concat(finale.state.lines).join("\n"), reached };
  };
  const all = [...prologueChoices, ...choices];
  for (const item of choices) {
    if (item.choice.options.length < 2) continue;
    // A choice that only appears after an earlier non-first option (009-A): find one earlier deviation that reaches it.
    const forcedBy = deviation => choice => {
      const forced = item.prefix.find(step => step.id === choice.id);
      if (forced) return forced.option;
      if (deviation && choice.id === deviation.id) return deviation.option;
      return choice.options[0].id;
    };
    let deviation = null;
    if (!trace(forcedBy(null), item.choice.id).reached) {
      outer: for (const other of all) {
        if (other.choice.id === item.choice.id) continue;
        for (const option of other.choice.options.slice(1)) {
          const candidate = { id: other.choice.id, option: option.id };
          if (trace(forcedBy(candidate), item.choice.id).reached) { deviation = candidate; break outer; }
        }
      }
    }
    const traces = item.choice.options.map(option => {
      const base = forcedBy(deviation);
      return trace(choice => choice.id === item.choice.id ? option.id : base(choice), item.choice.id).text;
    });
    if (new Set(traces).size === 1) found.push({ code: "choice_without_play_difference", choice: item.choice.id, slot: item.slot });
  }
  return found;
}

function emptyLocal() {
  return { flags: {}, clues: new Set(), choices: {} };
}

function playView(session) {
  return viewOf(session, session.local, !!(session.hiddenPlayed || session.phase === "hidden"));
}

function describe(block) {
  const scene = block.scene ?? null;
  if (block.choice) return { kind: "choice", scene, choiceId: block.choice.id, prompt: block.choice.prompt ?? "" };
  if (block.n != null) return { kind: "narration", scene, text: block.n };
  if (block.t != null) return { kind: "dialogue", scene, speaker: block.s ?? "", text: block.t };
  if (block.cue != null) return { kind: "cue", scene, text: block.cue };
  if (block.clue) return { kind: "clue", scene, clue: block.clue };
  if (block.record) return { kind: "record", scene, record: block.record, caption: block.caption ?? "" };
  if (block.caselist) return { kind: "caselist", scene, cases: block.caselist };
  if (block.credits) return { kind: "credits", scene, credits: block.credits };
  if (block.title === true) return { kind: "title", scene };
  return null;
}

function blankSession(pkg, story, paced = false) {
  return {
    pkg, story, paced, phase: "map", slot: null, queue: [],
    local: emptyLocal(),
    chapters: {}, visited: [],
    withdrawn: new Set((pkg.chapters ?? []).filter(c => c.withdrawn).map(c => c.slot)),
    prologueClues: new Set(), carriedClues: new Set(), carriedFlags: {},
    pendingChoice: null, presented: null, hiddenPlayed: false, hiddenRecord: null,
    ended: false, log: [],
  };
}

function finishSection(session) {
  if (session.phase === "prologue") {
    for (const clue of session.local.clues) session.prologueClues.add(clue);
    session.carriedFlags = { ...session.carriedFlags, ...session.local.flags };
    session.local = emptyLocal();
    session.phase = "map";
    session.slot = null;
  } else if (session.phase === "chapter" && session.slot) {
    const gained = [...session.local.clues].filter(clue => !session.prologueClues.has(clue) && !session.carriedClues.has(clue));
    session.chapters[session.slot] = {
      flags: { ...session.local.flags }, clues: new Set(gained), choices: { ...session.local.choices },
    };
    session.visited.push(session.slot);
    session.local = emptyLocal();
    session.slot = null;
    session.phase = "map";
  } else if (session.phase === "hidden") {
    for (const clue of session.local.clues) session.carriedClues.add(clue);
    session.carriedFlags = { ...session.carriedFlags, ...session.local.flags };
    session.hiddenRecord = { flags: { ...session.local.flags }, clues: [...session.local.clues], choices: { ...session.local.choices } };
    session.hiddenPlayed = true;
    session.local = emptyLocal();
    session.phase = "map";
  } else if (session.phase === "finale") {
    session.ended = true;
    session.phase = "ended";
    session.local = emptyLocal();
  }
}

function take(session) {
  while (session.queue.length) {
    const block = session.queue.shift();
    if (block.choice) {
      session.pendingChoice = block.choice;
      session.presented = describe(block);
      session.log.push(session.presented);
      return present(session);
    }
    if (block.if) {
      const branch = evalCond(block.if, playView(session)) ? block.then : (block.else ?? []);
      session.queue = [...branch.map(item => ({ ...item, scene: item.scene ?? block.scene })), ...session.queue];
      continue;
    }
    if (block.payoff || block.readsChapter) continue;
    if (block.clue) session.local.clues.add(block.clue);
    const shown = describe(block);
    if (!shown) continue;
    session.presented = shown;
    session.log.push(shown);
    return present(session);
  }
  finishSection(session);
  session.presented = null;
  return present(session);
}

function pump(session) {
  let guard = 0;
  while (session.phase !== "map" && session.phase !== "ended" && !session.pendingChoice) {
    if (++guard > 100000) break;
    take(session);
    if (session.pendingChoice) break;
    session.presented = null;
  }
  return present(session);
}

function resume(session) {
  session.presented = null;
  return session.paced ? take(session) : pump(session);
}

export function createSession(pkg, story, { paced = false } = {}) {
  const session = blankSession(pkg, story, paced);
  const prologue = tagged(pkg.frame?.prologue ?? []);
  if (!prologue.length) return session;
  session.phase = "prologue";
  session.queue = prologue;
  if (paced) take(session);
  else pump(session);
  return session;
}

export function present(session) {
  const state = view(session);
  return { ...state, presented: session.presented, log: session.log, hiddenPlayed: !!session.hiddenPlayed };
}

export function view(session) {
  const cluePool = new Set([...session.prologueClues, ...session.carriedClues, ...session.local.clues]);
  const hiddenAvailable = session.story?.hiddenUnlock ? evalCond(session.story.hiddenUnlock, {
    chapters: session.chapters,
    local: { flags: { ...session.carriedFlags }, clues: cluePool },
    hidden: false,
  }) : false;
  return {
    phase: session.phase, slot: session.slot, visited: [...session.visited],
    chapters: session.pkg.chapters.filter(c => !c.withdrawn && !session.chapters[c.slot]).map(c => c.slot),
    pendingChoice: session.pendingChoice ? {
      id: session.pendingChoice.id, prompt: session.pendingChoice.prompt,
      options: session.pendingChoice.options.map(o => ({ id: o.id, label: o.label })),
    } : null,
    clues: [...new Set([...cluePool, ...Object.values(session.chapters).flatMap(ch => [...ch.clues])])],
    hiddenAvailable, hiddenPlayed: !!session.hiddenPlayed, ended: !!session.ended,
    log: session.log.slice(-12),
  };
}

export function advance(session) {
  if (session.pendingChoice) return { ...present(session), error: "choice_pending" };
  if (session.phase === "map" || session.phase === "ended") return present(session);
  session.presented = null;
  return take(session);
}

function atMap(session) {
  return session.phase === "map" && !session.pendingChoice;
}

export function openChapter(session, slot) {
  const chapter = session.pkg.chapters.find(c => c.slot === slot);
  if (!chapter || chapter.withdrawn || session.chapters[slot] || !atMap(session))
    return { ...present(session), error: "chapter_unavailable" };
  session.phase = "chapter";
  session.slot = slot;
  session.local = emptyLocal();
  session.pendingChoice = null;
  session.presented = null;
  session.queue = tagged(chapter.beats, slot);
  return resume(session);
}

export function choose(session, optionId) {
  if (!session.pendingChoice) return { ...present(session), error: "no_choice" };
  const option = session.pendingChoice.options.find(item => item.id === optionId);
  if (!option) return { ...present(session), error: "unknown_option" };
  const choiceId = session.pendingChoice.id;
  session.local.flags = { ...session.local.flags, ...option.set };
  session.local.choices = { ...session.local.choices, [choiceId]: optionId };
  session.log.push({ kind: "chosen", scene: session.presented?.scene ?? session.slot, choiceId, optionId, label: option.label ?? optionId });
  session.queue = [...option.then.map(item => ({ ...item, scene: item.scene ?? session.presented?.scene ?? session.slot })), ...session.queue];
  session.pendingChoice = null;
  session.presented = null;
  return resume(session);
}

export function openHidden(session) {
  if (!atMap(session)) return { ...present(session), error: "busy" };
  if (session.hiddenPlayed) return { ...present(session), error: "hidden_done" };
  if (!view(session).hiddenAvailable) return { ...present(session), error: "hidden_locked" };
  session.phase = "hidden";
  session.slot = null;
  session.local = emptyLocal();
  session.pendingChoice = null;
  session.presented = null;
  session.queue = tagged(session.pkg.frame?.hidden ?? []);
  return resume(session);
}

export function openFinale(session) {
  if (!atMap(session)) return { ...present(session), error: "busy" };
  if (session.ended) return { ...present(session), error: "ended" };
  const left = session.pkg.chapters.filter(c => !c.withdrawn && !session.chapters[c.slot]);
  if (left.length) return { ...present(session), error: "finale_locked" };
  session.phase = "finale";
  session.slot = null;
  session.local = emptyLocal();
  session.pendingChoice = null;
  session.presented = null;
  session.queue = tagged(session.pkg.frame?.finale ?? []);
  return resume(session);
}

export function serialize(session) {
  const clueSet = set => [...(set ?? [])];
  return {
    version: 2,
    slot: session.slot, phase: session.phase, visited: [...session.visited],
    hiddenPlayed: !!session.hiddenPlayed, ended: !!session.ended, paced: !!session.paced,
    prologueClues: clueSet(session.prologueClues),
    carriedClues: clueSet(session.carriedClues),
    carriedFlags: { ...(session.carriedFlags ?? {}) },
    hiddenRecord: session.hiddenRecord ?? null,
    local: { flags: { ...session.local.flags }, clues: clueSet(session.local.clues), choices: { ...(session.local.choices ?? {}) } },
    chapters: Object.fromEntries(Object.entries(session.chapters).map(([id, ch]) => [id, { flags: ch.flags, clues: [...ch.clues], choices: ch.choices }])),
    log: session.log,
    queue: session.queue,
    pendingChoice: session.pendingChoice,
    presented: session.presented,
  };
}

export function restore(pkg, story, data) {
  const session = blankSession(pkg, story, !!data.paced);
  session.slot = data.slot ?? null;
  session.phase = data.phase ?? "map";
  session.visited = [...(data.visited ?? [])];
  session.hiddenPlayed = !!(data.hiddenPlayed ?? data.hidden);
  session.ended = !!data.ended;
  session.prologueClues = new Set(data.prologueClues ?? []);
  session.carriedClues = new Set(data.carriedClues ?? []);
  session.carriedFlags = { ...(data.carriedFlags ?? {}) };
  session.hiddenRecord = data.hiddenRecord ?? null;
  session.local = {
    flags: { ...(data.local?.flags ?? {}) },
    clues: new Set(data.local?.clues ?? []),
    choices: { ...(data.local?.choices ?? data.local?.pendingChoices ?? {}) },
  };
  session.chapters = Object.fromEntries(Object.entries(data.chapters ?? {}).map(([id, ch]) => [id, {
    flags: { ...ch.flags }, clues: new Set(ch.clues), choices: { ...(ch.choices ?? {}) },
  }]));
  session.log = [...(data.log ?? [])];
  session.queue = data.queue ?? [];
  session.pendingChoice = data.pendingChoice ?? null;
  session.presented = data.presented ?? null;
  return session;
}
