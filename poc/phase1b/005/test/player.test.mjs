import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  advance, auditPackage, choose, createSession, openChapter, openFinale, openHidden, present, restore, serialize,
} from "../engine/play.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "runs", "v0.2.0", "packages");
const load = name => JSON.parse(readFileSync(join(root, name), "utf8"));

function storyFor(pkg) {
  return { id: pkg.storyId, hiddenUnlock: pkg.hiddenUnlock, slots: pkg.chapters.map(c => ({ id: c.slot, required: true })) };
}

function line(text, extra = {}) { return { n: text, ...extra }; }
function chapter(slot, blocks) { return { slot, withdrawn: false, beats: [{ variant: slot + ".v", blocks }] }; }

const story = { id: "P", hiddenUnlock: { clue: "K" }, slots: [{ id: "a", required: true }] };

function paced(pkg, extraStory = story) {
  return createSession(pkg, extraStory, { paced: true });
}

test("a paced session reveals one line at a time, including a prologue choice", () => {
  const pkg = {
    chapters: [chapter("a", [line("장"), { clue: "K" }])],
    frame: {
      prologue: [{ blocks: [line("첫 줄"), line("둘째 줄"), { choice: { id: "gate", prompt: "들어간다", options: [
        { id: "yes", label: "들어간다", set: { gate: "yes" }, then: [line("열림")] },
      ] } }] }],
      hidden: [{ blocks: [line("히든"), { clue: "H" }, { choice: { id: "keep", prompt: "남긴다", options: [
        { id: "yes", label: "남긴다", set: { keep: true }, then: [line("남았다")] },
      ] } }] }],
      finale: [{ blocks: [{ choice: { id: "end", prompt: "닫는다", options: [
        { id: "shut", label: "닫는다", set: { end: "shut" }, then: [line("끝"), { title: true }] },
      ] } }] }],
    },
    records: [],
  };
  const session = paced(pkg);
  assert.equal(present(session).presented.text, "첫 줄");
  advance(session);
  assert.equal(session.presented.text, "둘째 줄");
  assert.equal(session.chapters.a, undefined);
  advance(session);
  assert.equal(session.pendingChoice.id, "gate");
  choose(session, "yes");
  assert.equal(session.presented.text, "열림");
  advance(session);
  assert.equal(session.phase, "map");
  assert.ok(session.prologueClues.has("K") === false);
  openChapter(session, "a");
  assert.equal(session.presented.kind, "narration");
  advance(session);
  assert.equal(session.presented.kind, "clue");
  advance(session);
  assert.equal(session.phase, "map");
  assert.ok(session.chapters.a.clues.has("K"));
  const locked = openFinale(session);
  assert.equal(locked.error, undefined);
  assert.equal(openFinale(session).error, "busy");
  assert.equal(session.presented.kind, "choice");
  choose(session, "shut");
  assert.equal(session.presented.kind, "narration");
  assert.equal(session.chapters.null, undefined);
  assert.equal(session.chapters[null], undefined);
  advance(session);
  assert.equal(session.presented.kind, "title");
  advance(session);
  assert.equal(session.phase, "ended");
  assert.equal(session.ended, true);
});

test("hidden state survives the finale, and a finale waits for every chapter", () => {
  const pkg = {
    chapters: [chapter("a", [{ clue: "K" }]), chapter("b", [line("다른 장")])],
    frame: {
      prologue: [],
      hidden: [{ blocks: [{ clue: "H" }, { n: "숨은 문장" }, { if: { hidden: true }, then: [line("히든에서만")], else: [] }] }],
      finale: [{ blocks: [
        { if: { hidden: true }, then: [line("히든을 보았다")], else: [line("히든을 보지 않았다")] },
        { if: { clue: "H" }, then: [line("히든 단서")], else: [] },
        { title: true },
      ] }],
    },
    records: [],
  };
  const early = createSession(pkg, { ...story, slots: [{ id: "a" }, { id: "b" }] }, { paced: true });
  assert.equal(openFinale(early).error, "finale_locked");
  const played = createSession(pkg, { ...story, hiddenUnlock: { clue: "K" }, slots: [{ id: "a" }, { id: "b" }] }, { paced: true });
  openChapter(played, "a");
  advance(played);
  assert.equal(played.phase, "map");
  openChapter(played, "b");
  advance(played);
  const skipped = createSession(pkg, played.story, { paced: true });
  openChapter(skipped, "a");
  advance(skipped);
  openChapter(skipped, "b");
  advance(skipped);
  openFinale(skipped);
  const skipText = [];
  while (skipped.phase === "finale") {
    if (skipped.presented?.text) skipText.push(skipped.presented.text);
    advance(skipped);
  }
  assert.ok(skipText.includes("히든을 보지 않았다"));
  assert.equal(skipText.includes("히든을 보았다"), false);
  assert.equal(skipped.phase, "ended");
  openHidden(played);
  assert.equal(played.presented.kind, "clue");
  advance(played);
  assert.equal(played.presented.text, "숨은 문장");
  advance(played);
  assert.equal(played.presented.text, "히든에서만");
  advance(played);
  assert.equal(played.phase, "map");
  assert.equal(played.hiddenPlayed, true);
  assert.equal(openChapter(played, "a").error, "chapter_unavailable");
  openFinale(played);
  assert.equal(played.hiddenPlayed, true);
  const seen = [];
  while (played.phase === "finale") {
    if (played.presented?.text) seen.push(played.presented.text);
    advance(played);
  }
  assert.ok(seen.includes("히든을 보았다"));
  assert.ok(seen.includes("히든 단서"));
  assert.equal(played.phase, "ended");
});

test("nested, hidden, and finale choices stay in their own section", () => {
  const pkg = {
    chapters: [chapter("a", [{ choice: { id: "ask", prompt: "묻는다", options: [
      { id: "ask", label: "묻는다", set: { ask: true }, then: [
        { choice: { id: "sealed", prompt: "이름", options: [
          { id: "keep", label: "남긴다", set: { sealed: "keep" }, then: [line("남김")] },
          { id: "drop", label: "지운다", set: { sealed: "drop" }, then: [line("지움")] },
        ] } },
      ] },
    ] } }])],
    frame: { prologue: [], hidden: [{ blocks: [line("히든")] }], finale: [{ blocks: [{ title: true }] }] },
    records: [],
  };
  const session = paced(pkg, { ...story, hiddenUnlock: null });
  openChapter(session, "a");
  assert.equal(session.pendingChoice.id, "ask");
  choose(session, "ask");
  assert.equal(session.pendingChoice.id, "sealed");
  assert.equal(session.phase, "chapter");
  choose(session, "keep");
  assert.equal(session.presented.text, "남김");
  advance(session);
  assert.equal(session.chapters.a.choices.ask, "ask");
  assert.equal(session.chapters.a.choices.sealed, "keep");
  assert.equal(openHidden(session).error, "hidden_locked");
});

test("a line and a pending choice survive save and restore", () => {
  const pkg = {
    chapters: [chapter("a", [line("하나"), line("둘"), { choice: { id: "door", prompt: "문", options: [
      { id: "left", label: "왼쪽", set: { door: "left" }, then: [line("열림")] },
    ] } }])],
    frame: { prologue: [], hidden: [], finale: [{ blocks: [{ title: true }] }] },
    records: [],
  };
  const session = paced(pkg, { ...story, hiddenUnlock: null });
  openChapter(session, "a");
  assert.equal(session.presented.text, "하나");
  const midLine = serialize(session);
  const again = restore(pkg, session.story, midLine);
  assert.equal(again.presented.text, "하나");
  advance(again);
  assert.equal(again.presented.text, "둘");
  advance(again);
  assert.equal(again.pendingChoice.id, "door");
  const midChoice = serialize(again);
  const held = restore(pkg, session.story, midChoice);
  assert.equal(held.pendingChoice.id, "door");
  choose(held, "left");
  assert.equal(held.presented.text, "열림");
  assert.equal(held.local.flags.door, "left");
});

test("an ending title on only one branch is not treated as every ending", () => {
  const pkg = {
    chapters: [chapter("a", [line("장")])],
    frame: { prologue: [], finale: [{ blocks: [{ choice: { id: "end", prompt: "끝", options: [
      { id: "a", label: "가", set: {}, then: [{ title: true }] },
      { id: "b", label: "나", set: {}, then: [line("제목 없음")] },
    ] } }] }] },
    records: [],
  };
  const audit = auditPackage(pkg, { ...story, hiddenUnlock: null, slots: [{ id: "a", required: true }] });
  assert.ok(audit.errors.some(e => e.code === "finale_unreachable_in_order" && e.path?.includes("end=b")));
});

function autoplay(pkg, { takeHidden, prefer = [] }) {
  const session = createSession(pkg, storyFor(pkg), { paced: true });
  let guard = 0;
  let sawTitle = false;
  const kinds = new Set();
  while (session.phase !== "ended" && guard++ < 8000) {
    const state = present(session);
    if (state.presented?.kind === "title") {
      assert.equal(session.phase, "finale");
      sawTitle = true;
    }
    if (state.presented?.kind) kinds.add(state.presented.kind);
    if (state.phase === "map") {
      if (state.chapters.length) openChapter(session, state.chapters[0]);
      else if (takeHidden && state.hiddenAvailable && !state.hiddenPlayed) openHidden(session);
      else assert.equal(openFinale(session).error, undefined);
    } else if (state.pendingChoice) {
      const option = state.pendingChoice.options.find(item => prefer.includes(item.id)) ?? state.pendingChoice.options[0];
      choose(session, option.id);
    } else advance(session);
  }
  assert.equal(session.phase, "ended");
  assert.equal(sawTitle, true);
  assert.equal(session.chapters.null, undefined);
  return { kinds, hiddenPlayed: session.hiddenPlayed };
}

test("each shipped package can end with and without the hidden stage", () => {
  for (const file of ["A-MS01.json", "B-MS07.json", "C-MS04.json", "A-MS07.json"]) {
    const pkg = load(file);
    const skipped = autoplay(pkg, { takeHidden: false });
    const played = autoplay(pkg, { takeHidden: true, prefer: file.startsWith("A-MS01") ? ["ask", "seal"] : [] });
    assert.equal(skipped.hiddenPlayed, false);
    assert.ok(played.kinds.has("dialogue") || played.kinds.has("narration"));
    if (file === "A-MS01.json") {
      assert.equal(played.hiddenPlayed, true);
      assert.ok(skipped.kinds.has("record"));
      assert.ok(played.kinds.has("credits"));
    }
    if (file === "B-MS07.json" || file === "C-MS04.json") assert.equal(played.hiddenPlayed, true);
  }
});

test("representative packages block the finale until chapters finish and can end without hidden", () => {
  for (const file of ["A-MS01.json", "B-MS07.json", "C-MS04.json", "A-MS07.json"]) {
    const pkg = load(file);
    const session = createSession(pkg, storyFor(pkg), { paced: true });
    const kinds = new Set();
    let guard = 0;
    while (session.phase === "prologue" && !session.pendingChoice && guard++ < 40) {
      if (session.presented) kinds.add(session.presented.kind);
      advance(session);
    }
    assert.equal(openFinale(session).error, "finale_locked");
    assert.equal(/fetch\(|ollama|https?:\/\//.test(JSON.stringify(present(session).presented ?? {})), false);
    if (file === "A-MS01.json") assert.ok(kinds.has("narration") || kinds.has("cue") || kinds.has("caselist"));
  }
});
