// Human-readable views of a package. Play view keeps provenance visible:
//   ⟨value⟩  a value copied from the user's record (or derived from its date)
//   〔실제 기록 …〕  a real record card, shown verbatim
//   variant id per beat, so a reader can tell which authored text the engine picked.
import { templateText } from "./text.mjs";

const quote = (depth, line) => (depth ? "> ".repeat(depth) : "") + line;

export function describeCond(c) {
  if (c.all) return c.all.map(describeCond).join(" 그리고 ");
  if (c.any) return "(" + c.any.map(describeCond).join(" 또는 ") + ")";
  if (c.not) return "아님: " + describeCond(c.not);
  const val = x => x.eq !== undefined ? " = " + x.eq : x.in ? " ∈ {" + x.in.join(", ") + "}" : "";
  if (c.of) return `‘${c.of}’ 장에서 ${c.flag}${val(c)}`;
  if (c.flag) return `이 장에서 ${c.flag}${val(c)}`;
  if (c.clue) return `단서 ${c.clue} 보유`;
  if (c.played) return `‘${c.played}’ 장을 이미 플레이함`;
  if (c.hidden) return "히든 스테이지를 봄";
  const range = x => (x.gte != null ? " ≥ " + x.gte : "") + (x.lte != null ? " ≤ " + x.lte : "");
  if (c.clueCount) return `단서 ${c.clueCount}를 본 장의 수${range(c)}`;
  if (c.count) return `${c.count.flag}${val(c.count)}인 장의 수${range(c)}`;
  return JSON.stringify(c);
}

function recordCard(depth, memoryId, profile, caption) {
  const f = k => profile.facts[memoryId + "." + k]?.value;
  const r = profile.records.find(x => x.memoryId === memoryId);
  const lines = [`〔실제 기록 · ${memoryId} · ${r.photoRef} · ${r.date}〕${caption ? " " + caption : ""}`,
    `장소: ${f("placeLabel")}`, `관찰: ${f("visual")}`, `상황: ${f("situation")}`];
  if (f("userStatement")) lines.push(`진술: ${f("userStatement")}`);
  return ["", ...lines.map(l => quote(depth + 1, l)), ""];
}

function blocksMd(blocks, ctx, depth = 0) {
  const out = [];
  const push = l => out.push(quote(depth, l));
  for (const b of blocks) {
    if (b.cue != null) push(`*~ ${b.cue}*`);
    else if (b.n != null) push(b.n);
    else if (b.s != null) push(`**${b.s}** ${b.t}`);
    else if (b.record) out.push(...recordCard(depth, b.record, ctx.profile, b.caption));
    else if (b.clue) push(`\`단서 획득 ${b.clue}\` ${ctx.story.clues?.[b.clue]?.label ?? ""}`);
    else if (b.payoff) push(`\`단서 회수 ${b.payoff}\``);
    else if (b.title) push("**[제목 시퀀스] NOWHERE → NOW HERE**");
    else if (b.caselist) {
      push("| 사건 | 날짜 | 장소 | 기록 |"); push("|---|---|---|---|");
      for (const c of b.caselist) push(`| ${c.label ?? c.slot} | ${c.date} | ⟨${c.place}⟩ | ${c.memoryId} |`);
    } else if (b.credits) {
      push(`**크레딧 · ${b.credits.style}**`);
      for (const e of b.credits.entries)
        push(`- ${e.date} · ⟨${e.place}⟩ · ${e.line === e.visual ? "⟨" + e.line + "⟩" : e.line ?? ""} 〔${e.memoryId} · ${e.photoRef}〕`);
    } else if (b.choice) {
      push(`**선택: ${b.choice.prompt}** \`${b.choice.id}\``);
      for (const o of b.choice.options) {
        out.push(quote(depth, ""));
        push(`▶ **${o.label}** \`${Object.entries(o.set).map(([k, v]) => k + "=" + v).join(", ")}\``);
        out.push(...blocksMd(o.then, ctx, depth + 1));
      }
      out.push(quote(depth, ""));
    } else if (b.if) {
      out.push(quote(depth, ""));
      push(`◇ 플레이 조건: ${describeCond(b.if)}`);
      out.push(...blocksMd(b.then, ctx, depth + 1));
      if (b.else?.length) { out.push(quote(depth, "")); push("◇ 그렇지 않으면"); out.push(...blocksMd(b.else, ctx, depth + 1)); }
      out.push(quote(depth, ""));
    }
    if (!b.choice && !b.if && !b.record) out.push(quote(depth, ""));
  }
  return out;
}

export function renderPackage(pkg, story, profile, verification) {
  const ctx = { profile, story };
  const placeOf = id => profile.facts[id + ".placeLabel"].value;
  const L = [];
  L.push(`# ${pkg.title} · ${pkg.userLabel} 조립본`, "");
  L.push("> 이 대본은 런타임 엔진이 조립한 결과다. 문장은 개발 단계에 저작된 장면 변형에서 왔다. 엔진은 변형을 고르고 토큰을 채웠을 뿐 문장을 쓰지 않았다. 모델 호출은 없다.",
    "> ⟨ ⟩ 안의 값은 사용자 기록의 원문이거나 기록 날짜에서 계산한 값이다. 〔실제 기록〕 카드는 기록 원문 그대로다. 그 밖의 인물, 사건, 대사는 모두 허구다.", "");
  L.push("| 항목 | 값 |", "|---|---|",
    `| 작품 | ${pkg.storyId} ${pkg.storyVersion} |`, `| 사용자 | ${pkg.userLabel} (${pkg.userId}) |`,
    `| 적합도 | ${pkg.match.score} |`, `| 시드 | ${pkg.seed} |`, `| 엔진 | ${pkg.engineVersion} |`,
    `| 패키지 해시 | \`${pkg.hash.slice(0, 16)}\` |`,
    `| 검증 | ${verification ? (verification.ok ? "구조 검증 통과" : "구조 검증 실패 " + verification.errors.length + "건") + ", 경고 " + verification.warnings.length + "건" : "미실행"} |`, "");
  L.push("## 기억 연결", "", "| 장 | 기억 | 날짜 | 장소 | 생애 구간 | 인물 나이 |", "|---|---|---|---|---|---|");
  for (const c of pkg.chapters) {
    if (c.withdrawn) { L.push(`| ${c.slot} | ${c.memoryId} | 철회됨 (${c.reason}) | | | |`); continue; }
    const ages = Object.entries(c.ages).map(([k, v]) => `${story.characters[k].name} ${v}`).join(", ");
    L.push(`| ${c.slot} | ${c.memoryId}${c.secondary ? " + " + c.secondary : ""} | ${c.date} | ⟨${placeOf(c.memoryId)}⟩ | ${c.stage} | ${ages} |`);
  }
  L.push("", "장은 어떤 순서로도 열 수 있다. 아래는 작품 정의의 슬롯 순서다.", "");
  const part = (title, beats) => {
    L.push(`## ${title}`, "");
    for (const b of beats) {
      L.push(`### ${b.beat} · 변형 \`${b.variant}\``, "");
      L.push(...blocksMd(b.blocks, ctx), "");
    }
  };
  if (pkg.frame.prologue?.length) part("프롤로그", pkg.frame.prologue);
  for (const c of pkg.chapters.filter(c => !c.withdrawn)) part(`장 ${c.slot} · ${c.date} · ⟨${placeOf(c.memoryId)}⟩`, c.beats);
  if (pkg.frame.hidden?.length) {
    L.push(`> 히든 해금 조건: ${describeCond(pkg.hiddenUnlock)}`, "");
    part("히든 스테이지", pkg.frame.hidden);
  }
  if (pkg.frame.finale?.length) part("최종 엔딩", pkg.frame.finale);
  return L.join("\n").replace(/\n{3,}/g, "\n\n") + "\n";
}

// The authored original before personalization: every variant, its selection condition, tokens unfilled.
export function renderTemplate(story, variantsDoc) {
  const L = [`# ${story.title} · 개인화 전 원본 (${story.id} ${story.version})`, "",
    "> 개발 단계 저작물. 〔토큰〕 자리는 런타임에 사용자 기록 값으로 채워진다. `@when` 블록은 조립 시점에 기록 조건으로 하나만 남는다.", ""];
  const byBeat = {};
  for (const v of variantsDoc.variants) (byBeat[v.beat] ??= []).push(v);
  for (const [beat, vs] of Object.entries(byBeat)) {
    L.push(`## ${beat}`, "");
    for (const v of vs) {
      L.push(`### \`${v.id}\` · 선택 조건 ${Object.keys(v.when).length ? "`" + JSON.stringify(v.when) + "`" : "없음 (기본)"}`, "");
      L.push(...templateBlocks(v.body, story), "");
    }
  }
  return L.join("\n").replace(/\n{3,}/g, "\n\n") + "\n";
}

function templateBlocks(blocks, story, depth = 0) {
  const out = [];
  const push = l => out.push(quote(depth, l), quote(depth, ""));
  for (const b of blocks) {
    if (b.cue != null) push(`*~ ${templateText(b.cue)}*`);
    else if (b.n != null) push(templateText(b.n));
    else if (b.s != null) push(`**${b.s}** ${templateText(b.t)}`);
    else if (b.record) push(`〔실제 기록 카드: ${b.record}〕 ${b.caption ?? ""}`);
    else if (b.clue) push(`\`단서 획득 ${b.clue}\` ${story.clues?.[b.clue]?.label ?? ""}`);
    else if (b.payoff) push(`\`단서 회수 ${b.payoff}\``);
    else if (b.title) push("**[제목 시퀀스]**");
    else if (b.caselist) push("〔사건 목록: 묶인 기억마다 한 줄〕");
    else if (b.credits) push(`〔크레딧 · ${b.credits.style}: 쓰인 실제 기록을 날짜순으로. 줄 규칙 ${JSON.stringify(b.credits.lines)}〕`);
    else if (b.choice) {
      push(`**선택: ${b.choice.prompt}** \`${b.choice.id}\``);
      for (const o of b.choice.options) {
        push(`▶ **${o.label}** \`${JSON.stringify(o.set)}\``);
        out.push(...templateBlocks(o.then, story, depth + 1));
      }
    } else if (b.if || b.when) {
      const kind = b.if ? "플레이 조건" : "조립 조건";
      push(`◇ ${kind}: ${b.if ? describeCond(b.if) : "`" + JSON.stringify(b.when) + "`"}`);
      out.push(...templateBlocks(b.then, story, depth + 1));
      if (b.else?.length) { push("◇ 그렇지 않으면"); out.push(...templateBlocks(b.else, story, depth + 1)); }
    }
  }
  return out;
}
