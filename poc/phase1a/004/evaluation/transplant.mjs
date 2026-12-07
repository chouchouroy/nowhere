import {readFile,writeFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import path from "node:path";
import {verifyPlan} from "../verify.mjs";
import {indexFacts,anchorMenu} from "../facts.mjs";

export function replayOn(plan,targetFacts) {
  const anchors=anchorMenu(targetFacts);
  return anchors.map(anchor=>{
    const transplanted={...plan,anchor};
    const check=verifyPlan(transplanted,targetFacts);
    return {targetAnchor:anchor.key,sameRelationKind:anchor.kind===plan.anchor.kind,
      validReferences:anchor.factIds.every(id=>!!targetFacts[id]),ok:check.ok,
      decisiveValue:check.predictions.truth.observations[plan.decisive]??null,
      rivalValue:check.predictions.rival.observations[plan.decisive]??null,
      errors:[...new Set(check.errors.map(e=>e.code))]};
  });
}

// Post-run falsification: keep goal, actions, both sensors, both paths and outcomes fixed.
// Only bind the anchor to actual fields of another synthetic user; never call a model.
export async function analyze(run) {
  const read=async p=>JSON.parse(await readFile(p,"utf8"));
  const root=path.resolve(run,"../..");
  const manifest=await read(path.join(run,"manifest.json"));
  const facts={};
  for(const d of manifest.config.datasets)
    facts[d]=indexFacts(await read(path.resolve(root,"../memories/dataset-"+d.toLowerCase()+".json")));
  const rows=[];
  for(const s of manifest.matrix) {
    const id=[s.dataset,s.device,s.arm].join("-");
    const result=await read(path.join(run,id,"result.json"));
    if(!result.selection?.selected) continue;
    for(const [target,other] of Object.entries(facts)){
      if(target===s.dataset) continue;
      rows.push({id,target,sourcePass:result.selection.selected.check.ok,
        alternatives:replayOn(result.selection.selected.plan,other)});
    }
  }
  return rows;
}
if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const run=path.resolve(process.argv[2]);
  const rows=await analyze(run);
  await writeFile(path.join(run,"evaluation","TRANSPLANT.json"),JSON.stringify(rows,null,2)+"\n");
  for(const arm of ["guided","direct"]){
    const eligible=rows.filter(r=>r.sourcePass && r.id.endsWith(arm));
    console.log(arm,eligible.filter(r=>r.alternatives.some(a=>a.ok)).length,"/",eligible.length);
  }
}
