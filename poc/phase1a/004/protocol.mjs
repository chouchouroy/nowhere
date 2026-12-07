import {library,buildPlan} from "./plan.mjs";
import {verifyPlan} from "./verify.mjs";

export const config = { model:"gemma4:e4b",seed:7,context:4096,temperature:0.7,
  budgets:{design:384,display:640,repair:192},datasets:["A","B","C"], arms:["guided","direct"] };
const string={type:"string",minLength:1};
const enumOf = values=>({type:"string",enum:values});
const fixedList = (item,count)=>({type:"array",minItems:count,maxItems:count,items:item});
const object = properties=>({type:"object",additionalProperties:false,required:Object.keys(properties),properties});
const fields = ["title","hook","chapter1","initialClue","hypothesis","chapter2","test","truth","choice1","outcome1","choice2","outcome2"];
export const displaySchema = object(Object.fromEntries(fields.map(key=>[key,string])));

export function designSchema(count) {
  const ids = Array.from({length:Math.max(1,count)},(_,i)=>i);
  return object({candidates:fixedList(object({
    anchor:{type:"integer",enum:ids}, goal:string, cause:string, falseBelief:string, truth:string,
    action:enumOf(Object.keys(library.actions)),rival:enumOf(Object.keys(library.actions)),
    early:enumOf(["absent","arrived"]),decisive:enumOf(["original","via","received","piece"]),
    choices:fixedList(enumOf(Object.keys(library.choiceEffects)),2)
  }),2)});
}

// Validate the actual response independently of the runtime's constrained decoder.
export function fits(value,schema) {
  if (schema.enum) return schema.enum.includes(value);
  if (schema.type==="string") return typeof value==="string" && !!value.trim();
  if (schema.type==="array") return Array.isArray(value) && value.length===schema.minItems &&
    value.every(item=>fits(item,schema.items));
  if (schema.type==="object") return value!==null && typeof value==="object" && !Array.isArray(value) &&
    Object.keys(value).length===schema.required.length && schema.required.every(k=>Object.hasOwn(value,k) && fits(value[k],schema.properties[k]));
  return false;
}

export function brief(anchors,facts) {
  return anchors.map((a,index)=>({index,kind:a.kind,sources:a.factIds.map(id=>{
    const fact=facts[id], prefix=fact.memoryId+".";
    return {id,value:fact.value,source:fact.source,place:facts[prefix+"placeLabel"]?.value,
      date:facts[prefix+"capturedAt"]?.value,age:facts[prefix+"ageAtCapture"]?.value,policy:fact.policy};
  })}));
}

export function proposePrompt(device,arm,memories) {
  const lines=[
    "Design two genuinely different fictional mystery candidates for a Korean interactive novel. Compact English, 4-8 words per text field. Invent human motives, not secret experiments. No prose outside JSON.",
    "The story world is fictional. Never add attributes to photos, identify people in them, contradict a quote or invent personal history. Use a relation between two sources as a necessary opportunity in the fictional world.",
    "Device: "+device.name+". Each candidate: goal of fictional actor, cause (concrete action), falseBelief, truth, one anchor index, actual action and rival action, first observation and distinguishing test, two different choices.",
    "Vocabulary: move transfers original; conceal hides original in place; duplicate makes recipient a copy; forward transfers original via relay; split delivers part. absent observes visibility at source (false = absent); arrived and received observe recipient possession; original checks source possession; via checks relay; piece checks a surviving fragment. publish/entrust/hold alter audience and custody.",
    JSON.stringify(memories)
  ];
  if (arm==="guided") lines.push(device.rule,"Prefer actions "+device.actions.join(","),
    JSON.stringify(memories.map(m=>library.affordances[m.kind])),
    "Plan backward. Predict the same changed first observation under both actions. Then identify a second observation they predict differently. Explain why this actor would leave that trace.");
  return lines.join("\n");
}

export function selectPlan(candidates,anchors,facts,arm) {
  const evaluated=candidates.map(c=>{
    const plan=buildPlan(c,anchors,facts,arm);
    return {plan,check:verifyPlan(plan,facts)};
  });
  const selected=arm==="guided" ? (evaluated.find(item=>item.check.ok) ?? evaluated[0]) : evaluated[0];
  return {selected,evaluated};
}

export function displayPrompt(plan,memories,device,fallback,predictions) {
  return [
    "한국어 블라인드 독자용 기획안. 모든 사건과 인물은 명시적으로 가상 세계 안에 있다. 원본 사진에 새로운 단서를 그려 넣거나 실제 과거를 추정하지 마라. 기술용 키, 모델명, 실험 문구를 쓰지 마라.",
    "각 필드는 읽을 수 있는 짧은 한국어 한 문장. 총 190어절 이내. hook은 기묘한 행동, chapter1/2는 서로 다른 생애 챕터를 바탕으로 한 허구 사건, initialClue는 관찰 가능한 흔적, hypothesis는 독자의 초기 추측, test는 가설을 가르는 관찰(정답 공개 금지), truth는 행동 목적과 반전. 두 선택과 두 엔딩의 상태 변화를 일치시켜라.",
    "장치 "+device.name, "합성 기억 출처 "+JSON.stringify(memories),
    plan ? "선택된 기획 "+JSON.stringify({proposal:plan.candidate,early:plan.early,decisive:plan.decisive,
      observations:predictions ? [plan.early,plan.decisive].map(id=>({id,field:library.observation[id]?.field,
        actual:predictions.truth.observations[id],alternative:predictions.rival.observations[id]})) : undefined,
      choiceEffects:plan.candidate.choices.map(k=>library.choiceEffects[k])}) :
      "검증되지 않은 초안 일부. 평가용 표시 초안만 작성한다. "+fallback.slice(0,1000)
  ].join("\n");
}
