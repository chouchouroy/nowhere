import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {indexFacts,anchorMenu} from "../facts.mjs";
import {buildPlan,evidence} from "../plan.mjs";
import {verifyPlan,perturb} from "../verify.mjs";
import {displaySchema,fits} from "../protocol.mjs";
const source=JSON.parse(readFileSync(new URL("../../memories/dataset-a.json",import.meta.url)));
const facts=indexFacts(source), anchors=anchorMenu(facts);
const candidate={anchor:0,goal:"fixture",cause:"fixture",truth:"fixture",falseBelief:"fixture",
  action:"move",rival:"conceal",early:"absent",decisive:"original",choices:["publish","entrust"]};
const plan=()=>buildPlan(candidate,anchors,facts,"direct");
const codes=p=>verifyPlan(p,facts).errors.map(e=>e.code);

test("facts preserve speaker, typed uncertainty and field-level policy; immutable snapshots",()=>{
  assert.match(facts["mem-a-05.userStatement"].value,/그 뒤로 편지를 쓰지 않았다/);
  assert.equal(facts["mem-a-09.objects[0]"].policy.allowed,false);
  assert.equal(facts["mem-a-04.situation"].source,"interpretation");
  assert.throws(()=>{facts["mem-a-10.objects[1]"].value="무늬";});
  assert.equal(facts["mem-a-06.placeLabel"].value,"실습 도서관");
  assert.notEqual(facts["mem-a-06.placeLabel"].value,facts["mem-a-10.placeLabel"].value);
  assert.ok(Object.isFrozen(anchors[0].factIds));
});
test("different actions leave computed traces; both chapter orders allow reveal",()=>{
  assert.equal(verifyPlan(plan(),facts).ok,true);
  const e=evidence(candidate,anchors[0],facts);
  assert.equal(e.truth.observations.original,false);
  assert.equal(e.rival.observations.original,true);
});
test("reject same predictions and non-refuting sensors",()=>{
  const p=plan(); p.candidate={...candidate,rival:"move"};
  assert.ok(codes(p).includes("indistinguishable"));
  const q=plan(); q.decisive="via";
  assert.ok(codes(q).includes("non_refuting_evidence"));
});
test("reject premature reveal, unearned testimony and inaccessible sensor",()=>{
  const p=plan(); p.paths[0].reverse();
  assert.ok(codes(p).includes("premature_reveal"));
  const q=plan(); q.chapters.pop();
  assert.ok(codes(q).includes("unearned_knowledge"));
  const r=plan(); r.chapters[1].actor="player";
  assert.ok(codes(r).includes("unobservable"));
});
test("choice labels alone do not change endings",()=>{
  const p=plan(); p.paths[1].at(-1).choice=p.paths[0].at(-1).choice;
  assert.ok(codes(p).includes("identical_choices"));
});
test("reference-preserving counterfactual can destroy relation, opportunity, evidence and reveal",()=>{
  const intact=perturb(plan(),facts).filter(r=>r.mode==="neutralize");
  assert.equal(intact.length,2);
  for(const r of intact) {
    assert.ok(r.referenceIntact && !r.relationIntact && !r.truthActionPossible);
    assert.ok(!r.decisiveAvailable && !r.revealSupported);
  }
  assert.ok(perturb(plan(),facts).filter(r=>r.mode==="remove").every(r=>!r.referenceIntact));
});
test("generated structure and display fields have separate validation",()=>{
  assert.equal(fits({title:"제목"},displaySchema),false);
  assert.equal(fits(Object.fromEntries(displaySchema.required.map(k=>[k,"가상 문장"])),displaySchema),true);
});
