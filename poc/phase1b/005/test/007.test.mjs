import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  advance, auditPackage, choose, compareChoicePlay, createSession, openChapter,
  openFinale, openHidden, present, restore, serialize,
} from "../engine/play.mjs";

const pkg = JSON.parse(readFileSync(new URL("./single-chapter.fixture.json", import.meta.url), "utf8"));
const story = { id: pkg.storyId, slots: [{ id: "today", required: true }] };

test("one ordinary day reaches two different endings without clues or a hidden stage", () => {
  const audit = auditPackage(pkg, story);
  assert.deepEqual(audit.errors, []);
  assert.deepEqual(audit.warnings, []);
  assert.equal(audit.stats.orders, 1);
  assert.equal(audit.stats.leaves, 2);
  assert.equal(audit.stats.hiddenReachable, false);
  assert.deepEqual(compareChoicePlay(pkg, story), []);

  const endings = new Set();
  for (const id of ["window", "door"]) {
    const game = createSession(pkg, story, { paced: true });
    assert.equal(openFinale(game).error, "finale_locked");
    openChapter(game, "today");
    advance(game);
    const resumed = restore(pkg, story, JSON.parse(JSON.stringify(serialize(game))));
    choose(resumed, id);
    advance(resumed);
    assert.equal(openHidden(resumed).error, "hidden_locked");
    assert.deepEqual(present(resumed).clues, []);
    assert.deepEqual(present(resumed).visited, ["today"]);
    openFinale(resumed);
    endings.add(resumed.presented.text);
    advance(resumed);
    assert.equal(resumed.presented.kind, "title");
    advance(resumed);
    assert.equal(resumed.phase, "ended");
  }
  assert.equal(endings.size, 2);
});
