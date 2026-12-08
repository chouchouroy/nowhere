// Scene script compiler. Writers author .scene files; the engine reads the compiled JSON.
//
// === <variant id>            starts a variant; header lines "key: json-or-text" until "---"
// ~ text                      stage cue (screen, sound, silence)
// . text                      narration
// 이름: text                   dialogue
// @record <ref> | caption      real record card (rec, rec2, early, late, @slot)
// @clue K-x / @payoff K-x      clue acquisition / clue paid off
// @choice id | prompt          options at +2: "- id | label | {json flags}", bodies at +4
// @if {json} / @else           play-time branch
// @when {json} / @otherwise    assembly-time branch
// @caselist / @title / @credits style | {json}
// Indentation is two spaces per level.

const HEADER_KEYS = new Set(["beat", "when", "themes", "meta"]);

function parseJson(text, where) {
  try { return JSON.parse(text); } catch (e) { throw new Error(where + ": bad JSON " + text); }
}

export function compileScene(source, file = "scene") {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const variants = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim() || line.startsWith("#")) { i++; continue; }
    if (!line.startsWith("=== ")) throw new Error(`${file}:${i + 1}: expected variant header`);
    const v = { id: line.slice(4).trim(), beat: null, when: {}, themes: [], meta: {}, body: [] };
    i++;
    while (i < lines.length && lines[i].trim() !== "---") {
      const m = lines[i].match(/^(\w+):\s*(.*)$/);
      if (!m || !HEADER_KEYS.has(m[1])) throw new Error(`${file}:${i + 1}: bad header line`);
      v[m[1]] = m[1] === "beat" ? m[2].trim() : parseJson(m[2], `${file}:${i + 1}`);
      i++;
    }
    i++;
    const bodyLines = [];
    while (i < lines.length && !lines[i].startsWith("=== ")) { bodyLines.push([i + 1, lines[i]]); i++; }
    v.body = parseBlocks(bodyLines.filter(([, l]) => l.trim() && !l.trim().startsWith("#")), 0, file);
    if (!v.beat) throw new Error(`${file}: variant ${v.id} has no beat`);
    variants.push(v);
  }
  const ids = new Set();
  for (const v of variants) { if (ids.has(v.id)) throw new Error("Duplicate variant " + v.id); ids.add(v.id); }
  return variants;
}

function indentOf(line) { return line.match(/^ */)[0].length; }

function parseBlocks(lines, indent, file) {
  const blocks = [];
  let k = 0;
  const childLines = (from, depth) => {
    const out = [];
    let j = from;
    while (j < lines.length && indentOf(lines[j][1]) >= depth) { out.push(lines[j]); j++; }
    return [out, j];
  };
  while (k < lines.length) {
    const [no, raw] = lines[k];
    const ind = indentOf(raw);
    if (ind !== indent) throw new Error(`${file}:${no}: unexpected indent ${ind}, expected ${indent}`);
    const text = raw.trim();
    k++;
    if (text.startsWith("~ ")) blocks.push({ cue: text.slice(2) });
    else if (text.startsWith(". ")) blocks.push({ n: text.slice(2) });
    else if (text.startsWith("@record ")) {
      const [ref, caption] = text.slice(8).split("|").map(s => s.trim());
      blocks.push({ record: ref, caption: caption ?? null });
    } else if (text.startsWith("@clue ")) blocks.push({ clue: text.slice(6).trim() });
    else if (text.startsWith("@payoff ")) blocks.push({ payoff: text.slice(8).trim() });
    else if (text === "@caselist") blocks.push({ caselist: true });
    else if (text === "@title") blocks.push({ title: true });
    else if (text.startsWith("@credits ")) {
      const [style, json] = text.slice(9).split("|").map(s => s.trim());
      blocks.push({ credits: { style, lines: json ? parseJson(json, `${file}:${no}`) : {} } });
    } else if (text.startsWith("@choice ")) {
      const [id, prompt] = text.slice(8).split("|").map(s => s.trim());
      const [kids, next] = childLines(k, indent + 2);
      k = next;
      const options = [];
      let o = 0;
      while (o < kids.length) {
        const [ono, oraw] = kids[o];
        if (indentOf(oraw) !== indent + 2 || !oraw.trim().startsWith("- "))
          throw new Error(`${file}:${ono}: expected option`);
        const parts = oraw.trim().slice(2).split("|").map(s => s.trim());
        o++;
        const body = [];
        while (o < kids.length && indentOf(kids[o][1]) >= indent + 4) { body.push(kids[o]); o++; }
        options.push({ id: parts[0], label: parts[1], set: parts[2] ? parseJson(parts[2], `${file}:${ono}`) : {},
          then: parseBlocks(body, indent + 4, file) });
      }
      blocks.push({ choice: { id, prompt, options } });
    } else if (text.startsWith("@if ") || text.startsWith("@when ")) {
      const kind = text.startsWith("@if ") ? "if" : "when";
      const cond = parseJson(text.slice(kind === "if" ? 4 : 6), `${file}:${no}`);
      const [kids, next] = childLines(k, indent + 2);
      k = next;
      const block = { [kind]: cond, then: parseBlocks(kids, indent + 2, file) };
      const elseWord = kind === "if" ? "@else" : "@otherwise";
      if (k < lines.length && indentOf(lines[k][1]) === indent && lines[k][1].trim() === elseWord) {
        k++;
        const [ek, enext] = childLines(k, indent + 2);
        k = enext;
        block.else = parseBlocks(ek, indent + 2, file);
      }
      blocks.push(block);
    } else {
      const m = text.match(/^([^\s:.~@#][^:]{0,15}):\s(.+)$/);
      if (!m) throw new Error(`${file}:${no}: cannot parse line: ${text}`);
      blocks.push({ s: m[1], t: m[2] });
    }
  }
  return blocks;
}
