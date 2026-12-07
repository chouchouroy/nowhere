import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import path from "node:path";
import {createHash} from "node:crypto";
import {verifyPlan,perturb} from "../verify.mjs";
import {indexFacts} from "../facts.mjs";
import {analyze} from "../evaluation/transplant.mjs";
const root=path.resolve(import.meta.dirname,".."), run=path.join(root,"runs/initial");
const json=async f=>JSON.parse(await readFile(f,"utf8"));
const manifest=await json(path.join(run,"manifest.json"));
const pristine=async f=>createHash("sha256").update((await readFile(f,"utf8")).replaceAll("\r\n","\n")).digest("hex");
test("frozen generator and input digests agree with the recorded run", async ()=>{
  for(const [name,sha] of Object.entries(manifest.files)) assert.equal(await pristine(path.join(root,name)),sha,name);
  for(const [letter,sha] of Object.entries(manifest.fixtures)) assert.equal(await pristine(path.resolve(root,"../memories/dataset-"+letter.toLowerCase()+".json")),sha);
});
test("all scheduled conditions have measured raw calls, identical budgets and reproducible verdicts",async()=>{
  assert.equal(manifest.matrix.length,12);
  for(const spec of manifest.matrix){
    const id=[spec.dataset,spec.device,spec.arm].join("-");
    const dir=path.join(run,id);
    const facts=indexFacts(await json(path.resolve(root,"../memories/dataset-"+spec.dataset.toLowerCase()+".json")));
    const result=await json(path.join(dir,"result.json"));
    for(const [stage,budget] of Object.entries(manifest.config.budgets)){
      const {raw,request,after}=await json(path.join(dir,stage+".json"));
      assert.equal(request.options.num_predict,budget);
      assert.equal(request.options.seed,manifest.config.seed);
      assert.equal(request.model,manifest.config.model);
      assert.ok(raw.eval_count>0 && raw.eval_count<=budget);
      assert.deepEqual(after.models.map(m=>m.name),[request.model]);
    }
    const {plan,check}=result.selection.selected;
    assert.deepEqual(verifyPlan(plan,facts),check,id);
    assert.deepEqual(perturb(plan,facts),result.perturbations);
    assert.equal(result.art,"REVIEW REQUIRED");
    assert.equal(result.status,check.ok && result.korean?"STRUCTURE_PASS":"FAIL");
  }
});
test("held-out fixture policy and source provenance survive indexing",async()=>{
  const b=indexFacts(await json(path.resolve(root,"../memories/dataset-b.json")));
  assert.equal(b["mem-b-03.objects[0]"].policy.allowed,false);
  assert.equal(b["mem-b-03.objects[0]"].value,"금이 간 휴대폰");
  const c=indexFacts(await json(path.resolve(root,"../memories/dataset-c.json")));
  assert.match(c["mem-c-03.userStatement"].value,/학교를 그만두고 일하기 시작했다/);
  assert.equal(c["mem-c-03.userStatement"].source,"user_stated");
});
test("cross-user ablation binds real fields and exposes portable causal skeletons",async()=>{
  const rows=await analyze(run);
  assert.equal(rows.length,24);
  assert.ok(rows.every(r=>r.alternatives.every(a=>a.validReferences)));
  assert.ok(rows.some(r=>r.sourcePass && r.alternatives.some(a=>a.ok)));
});
test("blind materials preserve model strings, withhold truth until the chosen ending",async()=>{
  const dir=path.join(run,"evaluation");
  const {matrix}=await json(path.join(dir,"metrics.json"));
  for(const {code,id} of matrix){
    const {display}=await json(path.join(run,id,"result.json"));
    const pages=await Promise.all(["01","02","03a","03b"].map(k=>readFile(path.join(dir,"blind",code,k+".md"),"utf8")));
    assert.ok(pages[0].includes(display.hook) && pages[1].includes(display.test));
    assert.ok(!pages[0].includes(display.truth) && !pages[1].includes(display.truth));
    assert.ok(pages[2].includes(display.truth) && pages[2].includes(display.outcome1));
    assert.ok(pages[3].includes(display.truth) && pages[3].includes(display.outcome2));
    assert.ok(pages.every(p=>!p.includes(id)));
  }
});
