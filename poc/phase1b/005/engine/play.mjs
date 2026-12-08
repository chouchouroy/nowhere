// Shared play-state transitions for the verifier and the future player.
// No model call and no UI. Conditional text is evaluated against visited chapters only.
import { evalCond } from "./verify.mjs";

export const PLAY_LIMITS = Object.freeze({ maxLeaves: 30000, maxChaptersForFullOrder: 7 });

function cloneLocal(local) {
  return { flags: { ...local.flags }, clues: new Set(local.clues) };
}

function viewOf(session, local, hidden = false) {
  return {
    local: { flags: local.flags, clues: new Set([...session.prologueClues, ...local.clues]) },
    chapters: session.chapters,
    hidden,
  };
}

function knownClue(session, local, clue) {
  if (session.prologueClues.has(clue) || local.clues.has(clue)) return true;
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

  function playFinale(session, priorErrors, order, choices) {
    let saw = false;
    const found = [];
    explore(finaleBlocks, session, { flags: {}, clues: new Set() }, { ...blank(order), choices, errors: [] }, false, (_local, acc) => {
      saw = saw || acc.sawTitle;
      found.push(acc);
    }, budget);
    if (!saw) {
      let sawHidden = false;
      explore(finaleBlocks, session, { flags: {}, clues: new Set() }, blank(order), true, (_local, acc) => { sawHidden = sawHidden || acc.sawTitle; }, budget);
      errors.push({ code: sawHidden ? "ending_requires_hidden" : "finale_unreachable_in_order", order, path: choices });
    }
    for (const acc of found) for (const error of acc.errors) errors.push(error);
    for (const error of priorErrors) errors.push({ ...error, order, path: choices });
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
  const base = { chapters: {}, visited: [], withdrawn: new Set(), prologueClues: new Set(), hidden: false };
  const opened = follow(tagged(pkg.frame?.prologue ?? []), base, { flags: {}, clues: new Set() }, () => null, blank([]), false);
  base.prologueClues = new Set(opened.here.clues);
  const choices = [];
  for (const chapter of live) {
    const scan = (blocks, prefix) => blocks.forEach(block => {
      if (block.choice) {
        choices.push({ slot: chapter.slot, choice: block.choice, prefix });
        block.choice.options.forEach(option => scan(option.then, [...prefix, { id: block.choice.id, option: option.id }]));
      }
      if (block.if) { scan(block.then, prefix); scan(block.else ?? [], prefix); }
    });
    chapter.beats.forEach(beat => scan(beat.blocks, []));
  }
  for (const item of choices) {
    if (item.choice.options.length < 2) continue;
    const traces = item.choice.options.map(option => {
      const pick = choice => {
        if (choice.id === item.choice.id) return option.id;
        const forced = item.prefix.find(step => step.id === choice.id);
        return forced ? forced.option : choice.options[0].id;
      };
      let session = copySession(base);
      const lines = [];
      for (const chapter of live) {
        const played = follow(tagged(chapter.beats), session, { flags: {}, clues: new Set() }, pick, blank([]), false);
        lines.push(...played.state.lines);
        session = commit(session, chapter, played.here, played.state);
      }
      const finale = follow(tagged(pkg.frame?.finale ?? []), session, { flags: {}, clues: new Set() }, pick, blank([]), false);
      return lines.concat(finale.state.lines).join("\n");
    });
    if (new Set(traces).size === 1) found.push({ code: "choice_without_play_difference", choice: item.choice.id, slot: item.slot });
  }
  return found;
}

export function createSession(pkg, story) {
  const session = {
    pkg, story, phase: "map", slot: null, queue: [],
    local: { flags: {}, clues: new Set() },
    chapters: {}, visited: [],
    withdrawn: new Set(pkg.chapters.filter(c => c.withdrawn).map(c => c.slot)),
    prologueClues: new Set(), pendingChoice: null, hidden: false, ended: false, log: [],
  };
  const prologue = tagged(pkg.frame?.prologue ?? []);
  session.queue = prologue;
  pump(session);
  session.prologueClues = new Set(session.local.clues);
  session.local = { flags: {}, clues: new Set() };
  session.phase = "map";
  session.queue = [];
  return session;
}

function pump(session) {
  while (session.queue.length && !session.pendingChoice) {
    const block = session.queue.shift();
    if (block.choice) { session.pendingChoice = block.choice; session.phase = "choice"; break; }
    if (block.if) {
      const branch = evalCond(block.if, viewOf(session, session.local, session.hidden)) ? block.then : (block.else ?? []);
      session.queue = [...branch.map(item => ({ ...item, scene: item.scene ?? block.scene })), ...session.queue];
      continue;
    }
    if (block.clue) session.local.clues.add(block.clue);
    if (block.n || block.t || block.cue) session.log.push({ scene: block.scene ?? null, text: block.n ?? block.t ?? block.cue });
    if (block.title) session.log.push({ scene: block.scene ?? null, title: true });
  }
  if (!session.queue.length && !session.pendingChoice && session.phase === "chapter") {
    const gained = [...session.local.clues].filter(clue => !session.prologueClues.has(clue));
    session.chapters[session.slot] = { flags: { ...session.local.flags }, clues: new Set(gained), choices: {} };
    session.visited.push(session.slot);
    session.phase = "map";
    session.slot = null;
    session.local = { flags: {}, clues: new Set() };
  }
  return view(session);
}

export function view(session) {
  const hiddenAvailable = session.story.hiddenUnlock ? evalCond(session.story.hiddenUnlock, { chapters: session.chapters, local: { flags: {}, clues: session.prologueClues }, hidden: false }) : false;
  return {
    phase: session.phase, slot: session.slot, visited: [...session.visited],
    chapters: session.pkg.chapters.filter(c => !c.withdrawn && !session.chapters[c.slot]).map(c => c.slot),
    pendingChoice: session.pendingChoice ? { id: session.pendingChoice.id, prompt: session.pendingChoice.prompt, options: session.pendingChoice.options.map(o => ({ id: o.id, label: o.label })) } : null,
    clues: [...new Set([...session.prologueClues, ...session.local.clues, ...Object.values(session.chapters).flatMap(ch => [...ch.clues])])],
    hiddenAvailable, hidden: session.hidden, ended: session.ended, log: session.log.slice(-12),
  };
}

export function openChapter(session, slot) {
  const chapter = session.pkg.chapters.find(c => c.slot === slot);
  if (!chapter || chapter.withdrawn || session.chapters[slot]) return { ...view(session), error: "chapter_unavailable" };
  session.phase = "chapter";
  session.slot = slot;
  session.local = { flags: {}, clues: new Set() };
  session.pendingChoice = null;
  session.queue = tagged(chapter.beats, slot);
  return pump(session);
}

export function choose(session, optionId) {
  if (!session.pendingChoice) return { ...view(session), error: "no_choice" };
  const option = session.pendingChoice.options.find(item => item.id === optionId);
  if (!option) return { ...view(session), error: "unknown_option" };
  session.local.flags = { ...session.local.flags, ...option.set };
  if (session.chapters[session.slot]) session.chapters[session.slot].choices[session.pendingChoice.id] = optionId;
  else session.local.pendingChoices = { ...(session.local.pendingChoices ?? {}), [session.pendingChoice.id]: optionId };
  session.queue = [...option.then.map(item => ({ ...item, scene: item.scene ?? session.slot })), ...session.queue];
  session.pendingChoice = null;
  session.phase = session.phase === "choice" ? "chapter" : session.phase;
  return pump(session);
}

export function openHidden(session) {
  if (!view(session).hiddenAvailable) return { ...view(session), error: "hidden_locked" };
  session.hidden = true;
  session.phase = "hidden";
  session.queue = tagged(session.pkg.frame?.hidden ?? []);
  session.pendingChoice = null;
  return pump(session);
}

export function openFinale(session) {
  session.phase = "finale";
  session.hidden = false;
  session.queue = tagged(session.pkg.frame?.finale ?? []);
  session.pendingChoice = null;
  const result = pump(session);
  if (!session.queue.length && !session.pendingChoice) session.ended = true;
  return { ...result, ended: session.ended };
}

export function serialize(session) {
  const clueSet = set => [...set];
  return {
    slot: session.slot, phase: session.phase, visited: session.visited, hidden: session.hidden, ended: session.ended,
    prologueClues: clueSet(session.prologueClues),
    local: { flags: session.local.flags, clues: clueSet(session.local.clues) },
    chapters: Object.fromEntries(Object.entries(session.chapters).map(([id, ch]) => [id, { flags: ch.flags, clues: [...ch.clues], choices: ch.choices }])),
    log: session.log,
  };
}

export function restore(pkg, story, data) {
  const session = createSession(pkg, story);
  session.slot = data.slot;
  session.phase = data.phase;
  session.visited = [...data.visited];
  session.hidden = data.hidden;
  session.ended = data.ended;
  session.prologueClues = new Set(data.prologueClues);
  session.local = { flags: { ...data.local.flags }, clues: new Set(data.local.clues) };
  session.chapters = Object.fromEntries(Object.entries(data.chapters).map(([id, ch]) => [id, { flags: { ...ch.flags }, clues: new Set(ch.clues), choices: { ...ch.choices } }]));
  session.log = [...data.log];
  session.queue = [];
  session.pendingChoice = null;
  return session;
}
