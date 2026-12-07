import {library,evidence} from "./plan.mjs";
import {relations} from "./facts.mjs";

export function verifyPlan(plan, facts) {
  const errors = [];
  const add = (code,path=[]) => errors.push({code,path});
  const {candidate,anchor,early,decisive} = plan;
  if (!anchor || !anchor.factIds.every(id=>facts[id])) add("reference");
  if (!relations(facts).some(a=>a.key===anchor?.key && a.kind===anchor.kind &&
    a.factIds.every((id,i)=>id===anchor.factIds[i]))) add("relation");
  const predictions = evidence(candidate,anchor,facts);
  if (!predictions.truth.performed || !predictions.rival.performed) add("cause");
  if (!predictions.shared.includes(early)) add("initial_evidence");
  if (!predictions.distinguishes.length) add("indistinguishable");
  if (!predictions.distinguishes.includes(decisive)) add("non_refuting_evidence");
  const endings = [];
  const orders = [plan.chapters,[...plan.chapters].reverse()];
  for (const chapters of orders) {
   const branchOutcomes=[];
   for (const [i,branch] of plan.paths.entries()) {
    const path = [...chapters.map(ch=>({op:"observe",actor:ch.actor,sensor:ch.observe})),...branch];
    const known = {player:new Set(),witness:new Set()};
    let revealed=false, outcome=null;
    const stations = {player:"first",witness:"second"};
    for (const [j,step] of path.entries()) {
      const at=[i,j];
      if (step.op==="observe") {
        if (known[step.actor] && stations[step.actor]===library.observation[step.sensor]?.station &&
            Object.hasOwn(predictions.truth.observations,step.sensor)) known[step.actor].add(step.sensor);
        else add("unobservable",at);
      } else if (step.op==="tell") {
        if (!known[step.actor]?.has(step.sensor) || !known[step.to]) add("unearned_knowledge",at);
        else known[step.to].add(step.sensor);
      } else if (step.op==="reveal") {
        revealed = known[step.actor]?.has(early) && known[step.actor]?.has(decisive) && predictions.distinguishes.includes(decisive);
        if (!revealed) add("premature_reveal",at);
      } else if (step.op==="choose") {
        if (!revealed || !Object.hasOwn(library.choiceEffects,step.choice)) add("invalid_choice",at);
        else outcome=library.choiceEffects[step.choice];
      } else add("unknown_step",at);
    }
    if (!revealed || !outcome) add("incomplete_path",[i]);
    branchOutcomes.push(outcome);
   }
   if (branchOutcomes.length !== 2 || new Set(branchOutcomes.map(x=>JSON.stringify(x))).size !== 2) add("identical_choices");
   if(chapters===plan.chapters) endings.push(...branchOutcomes);
  }
  return {ok:!errors.length,errors,predictions,endings};
}

export function perturb(plan,facts) {
  if (!plan.anchor) return [];
  return plan.anchor.factIds.flatMap(id=>["remove","neutralize"].map(mode=>{
    const changed={...facts};
    if (mode==="remove") delete changed[id];
    else changed[id]={...changed[id],value:"__neutral__"};
    const {errors,predictions}=verifyPlan(plan,changed);
    const codes=new Set(errors.map(e=>e.code));
    return {id,mode,referenceIntact:!codes.has("reference"),relationIntact:!codes.has("relation"),
      truthActionPossible:predictions.truth.performed,rivalActionPossible:predictions.rival.performed,
      decisiveAvailable:Object.hasOwn(predictions.truth.observations,plan.decisive),
      revealSupported:!codes.has("premature_reveal") && !codes.has("non_refuting_evidence")};
  }));
}
