import {mkdir,readFile,writeFile} from "node:fs/promises";
import path from "node:path";
import {createHash} from "node:crypto";
import {readJson} from "./run.mjs";
import {displaySchema} from "./protocol.mjs";

const root=import.meta.dirname;
const name=process.argv[2] ?? "initial";
if(!/^[a-z0-9_-]+$/.test(name)) throw new Error("Invalid run name");
const run=path.join(root,"runs",name);
const out=path.join(run,"evaluation");
const manifest=await readJson(path.join(run,"manifest.json"));
const key=s=>createHash("sha256").update(manifest.at+"/"+s).digest("hex");
const ordered=manifest.matrix.map(s=>[s.dataset,s.device,s.arm].join("-")).sort((a,b)=>key(a).localeCompare(key(b)));
const md=(dir,file,s)=>writeFile(path.join(dir,file),s.trim()+"\n");
const n=v=>v==null?"미측정":v;
const sections=[];
const catalog=["# 독자용 기획안","각 번호를 열어 화면의 순서대로 읽는다. 작품 안의 인물과 사건은 허구다. 평가자마다 별도 평가표를 사용한다."];
const mapping=["# 관리자용 대응표","| 작품 | 원실행 | 기술 판정 | 전체 표시문 |","|---|---|---|---|"];
const answer=["# 관리자용 정답지","가상 세계의 전제·관찰과 로컬 모델이 쓴 의미를 따로 확인한다. 기술 통과 작품도 독립 독자가 평가한다."];
const matrix=[];
const calls=[];
const pairings=[];
function extractFields(raw) {
  // Recover only verbatim, fully closed top-level string values from a truncated flat display.
  const values={};
  const token=/\s*("(?:\\.|[^"\\])*")\s*:\s*("(?:\\.|[^"\\])*")\s*/y;
  let i=raw.indexOf("{")+1;
  if(!i) return values;
  while(i<raw.length) {
    token.lastIndex=i;
    const m=token.exec(raw);
    if(!m) break;
    const k=JSON.parse(m[1]);
    if(!displaySchema.required.includes(k) || Object.hasOwn(values,k)) break;
    values[k]=JSON.parse(m[2]);
    i=token.lastIndex;
    if(raw[i]!==",") break;
    i++;
  }
  return values;
}
await mkdir(path.join(out,"blind"),{recursive:true});
for (const [index,id] of ordered.entries()) {
  const code="W"+String(index+1).padStart(2,"0");
  const resultPath=path.join(run,id,"result.json");
  let r;
  try { r=await readJson(resultPath); } catch(err) {if(err.code!=="ENOENT") throw err; r={status:"NOT_RUN"};}
  const work=path.join(out,"blind",code);
  await mkdir(work,{recursive:true});
  catalog.push("- ["+code+"]("+code+"/01.md)");
  const stages={};
  for(const stage of ["design","repair","display"]) {
    try { stages[stage]=await readJson(path.join(run,id,stage+".json")); }
    catch(err){if(err.code!=="ENOENT") throw err;}
  }
  const d=r.display ?? extractFields(stages.display?.raw.message.content ?? "");
  const field=k=>d[k] || "〔이 부분의 완결된 모델 출력이 없습니다.〕";
  await md(work,"01.md","# "+code+" · "+field("title")+"\n\n"+[field("hook"),field("chapter1"),field("initialClue"),
    "지금 가장 그럴듯한 원인과 근거 한 가지를 평가표에 적어 주세요.","[계속](02.md)"].join("\n\n"));
  await md(work,"02.md","# "+code+" · 두 번째 단서\n\n"+[field("hypothesis"),field("chapter2"),field("test"),
    "진실을 다시 추측하고, 한 가지를 선택하세요.",
    "[선택 1](03a.md)　"+field("choice1"),"[선택 2](03b.md)　"+field("choice2")].join("\n\n"));
  for(const [j,suffix] of [[1,"a"],[2,"b"]]) await md(work,"03"+suffix+".md","# "+code+" · 결말\n\n"+field("truth")+"\n\n"+field("outcome"+j)+"\n\n[읽은 뒤 합성 기억과 대조](04.md)");
  const sources=r.memories?.[r.selection?.selected?.plan.candidate.anchor]?.sources ?? [];
  await md(work,"04.md","# "+code+" · 입력 기억\n\n"+
    sources.map(s=>"- "+s.date+" · 만 "+s.age+"세 · "+s.place+" · "+s.value).join("\n")+
    "\n\n이 기억 중 하나가 달라지면 원인이나 반전도 달라지는지, 그렇게 판단한 문장을 적어 주세요.");
  mapping.push("| "+code+" | ["+id+"](../"+id+"/result.json) | "+r.status+" | "+(r.display?"완결":"부분/없음")+" |");
  const sel=r.selection?.selected;
  const sig=sel ? [sel.plan.candidate.action,sel.plan.candidate.rival,sel.plan.early,sel.plan.decisive,
    [...sel.plan.candidate.choices].sort().join("+")].join("/") : null;
  matrix.push({code,id,status:r.status,displayComplete:!!r.display,fields:Object.keys(d).length,
    reasons:r.reasons??[r.error].filter(Boolean),signature:sig});
  answer.push("## "+code+" · "+id);
  if(sel) {
    const c=sel.plan.candidate;
    answer.push(["목적　"+c.goal,"행동 원인　"+c.cause,"초기 가설　"+c.falseBelief,"진실　"+c.truth,
      "모델 기호　"+c.rival+" → "+c.action,"기억 관계　"+JSON.stringify(sel.plan.anchor),
      "발췌된 원본 필드　"+JSON.stringify(r.memories[c.anchor]?.sources),
      "초기·결정적 관찰　"+[sel.plan.early,sel.plan.decisive].join(" / "),
      "두 세계의 전개　"+JSON.stringify(sel.check.predictions),
      "선택 상태　"+JSON.stringify(sel.check.endings),
      "기억 제거·값만 중화한 결과　"+JSON.stringify(r.perturbations),
      "기술 오류　"+JSON.stringify(sel.check.errors)].join("\n\n"));
    pairings.push({code,id,cause:c.cause,goal:c.goal,hypothesis:c.falseBelief,decisive:field("test"),truth:c.truth,signature:sig,
      anchorKind:sel.plan.anchor?.kind,displayTruth:d.truth});
  } else answer.push("유효한 원인 계획 없음. 표시문은 별도로 읽을 수 있다.");
  for(const [stage,call] of Object.entries(stages)){
    const raw=call.raw;
    sections.push("## "+code+" · "+id+" · "+stage+"\n\n종료 "+raw.done_reason+" · 출력 "+raw.eval_count+"토큰\n\n```text\n"+raw.message.content+"\n```");
    const model=call.after.models.find(m=>m.name===manifest.config.model);
    const processes=[call.processes??[]].flat().filter(p=>p.ProcessName==="llama-server");
    calls.push({code,id,stage,seconds:call.seconds,tokens:raw.eval_count,prompt:raw.prompt_eval_count,
      end:raw.done_reason,tokPerSec:raw.eval_duration>0?raw.eval_count*1e9/raw.eval_duration:null,
      loadSeconds:raw.load_duration/1e9,models:call.after.models.map(m=>m.name),
      size:model?.size??null,sizeVram:model?.size_vram??null,processes});
  }
}
await md(out,"MODEL_OUTPUTS.md","# 로컬 모델 출력 전문\n\n각 블록은 저장된 응답의 message.content 그대로다. 원호출 JSON에 요청·모델 메타데이터·측정 스냅숏도 있다.\n\n"+sections.join("\n\n"));
await md(out,"KEY.md",mapping.join("\n")+"\n\n작품성 상태는 전 조건 REVIEW REQUIRED.");
await md(out,"ANSWERS.md",answer.join("\n\n"));
await md(path.join(out,"blind"),"README.md",catalog.join("\n\n")+"\n\n[독자 평가표](SCORE.md)");
const rubric=await readFile(path.resolve(root,"../evaluation/rubric.md"),"utf8");
await md(path.join(out,"blind"),"SCORE.md","# 독자별 기록지\n\n평가자 ____　작품 ____　날짜 ____\n\n1. 첫 단서 뒤 가설과 근거 ____\n2. 공개 직전 가설, 근거, 선택 ____\n3. 결말 뒤 회수된 단서와 선택 결과 ____\n4. 다음 장면을 읽고 싶은가 ____\n\n각 항목별 점수(1~5)와 문장 근거를 남긴다. 자료가 없으면 미평가로 둔다. 대사·사용자 간 다양성 등 기획 단위에서 평가할 수 없는 항목을 평균에 넣지 않는다.\n\n"+rubric);
await md(out,"metrics.json",JSON.stringify({matrix,calls,pairings},null,2));
const rows=calls.map(c=>"| "+[c.id,c.stage,c.tokens,c.seconds.toFixed(2),c.end,n(c.tokPerSec?.toFixed(2)),n(c.sizeVram),
  c.processes.map(p=>p.Id+" / "+(p.WorkingSet64/1048576).toFixed(0)).join(", ")||"미측정"].join(" | ")+" |");
await md(out,"PERFORMANCE.md","# 호출별 측정\n\nWall은 ps 사전 조회와 HTTP 호출 경과다. tok/s는 eval_duration 기준이다. GPU 적재 바이트는 Ollama ps이며 프로세스 표본은 호출 직후 동명의 전체 PID/작업집합 MiB다. 원자료의 프로세스 피크는 프로세스 수명 전체의 피크다.\n\n| 조건 | 단계 | 출력 토큰 | Wall 초 | 종료 | tok/s | GPU 적재 B | 러너 PID / MiB |\n|---|---|---:|---:|---|---:|---:|---|\n"+rows.join("\n"));
console.log("Evaluation packets:",matrix.length,"calls:",calls.length);
