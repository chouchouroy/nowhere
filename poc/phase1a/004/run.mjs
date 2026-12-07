import {mkdir,readFile,writeFile,readdir,open,unlink,rename} from "node:fs/promises";
import path from "node:path";
import {createHash,randomUUID} from "node:crypto";
import {indexFacts,anchorMenu} from "./facts.mjs";
import {library} from "./plan.mjs";
import {perturb} from "./verify.mjs";
import {config,brief,designSchema,displaySchema,proposePrompt,displayPrompt,selectPlan,fits} from "./protocol.mjs";
import {ollama} from "./runtime.mjs";

const root=import.meta.dirname;
export const readJson=async file=>JSON.parse(await readFile(file,"utf8"));
export async function save(file,value) {
  const temp=file+"."+randomUUID()+".tmp";
  await writeFile(temp,JSON.stringify(value,null,2)+"\n");
  await rename(temp,file);
}
const hash=bytes=>createHash("sha256").update(bytes).digest("hex");
async function fingerprint() {
  const files=(await readdir(root)).filter(n=>n.endsWith(".mjs") && n!=="review.mjs" || n==="devices.json").sort();
  const hashes={};
  for (const file of files) hashes[file]=hash((await readFile(path.join(root,file),"utf8")).replaceAll("\r\n","\n"));
  return hashes;
}
function matrix() {
  return config.datasets.flatMap((dataset,i)=>library.devices.flatMap((device,j)=>
    (i+j)%2 ? [...config.arms].reverse().map(arm=>({dataset,device:device.id,arm})) :
      config.arms.map(arm=>({dataset,device:device.id,arm}))));
}
function parsed(call,schema) {
  try {
    const v=JSON.parse(call.raw.message.content);
    if (call.raw.done_reason==="stop" && fits(v,schema)) return v;
  } catch { /* A truncated JSON result is a recorded failure. */ }
  return null;
}
async function condition(spec,dir,runtime) {
  await mkdir(dir,{recursive:true});
  const dataset=await readJson(path.resolve(root,"../memories/dataset-"+spec.dataset.toLowerCase()+".json"));
  const facts=indexFacts(dataset), anchors=anchorMenu(facts), memories=brief(anchors,facts);
  const device=library.devices.find(d=>d.id===spec.device);
  const calls=[];
  async function ask(stage,prompt,schema,budget) {
    const file=path.join(dir,stage+".json");
    const key=hash(JSON.stringify([prompt,schema,budget,config]));
    let call;
    try { call=await readJson(file); if(call.key!==key) throw new Error("Checkpoint mismatch"); }
    catch(err) {
      if(err.code!=="ENOENT") throw err;
      call={key,...await runtime.generate(prompt,schema,budget)};
      await save(file,call);
    }
    calls.push(stage);
    return call;
  }
  const schema=designSchema(anchors.length);
  const design=await ask("design",proposePrompt(device,spec.arm,memories),schema,config.budgets.design);
  const proposal=parsed(design,schema);
  let selection=proposal && selectPlan(proposal.candidates,anchors,facts,spec.arm);
  // Repair only the discrete causal fields of the selected candidate; never rewrite a whole story.
  {
    const {plan,check}=selection?.selected ?? {};
    const keys=["action","rival","early","decisive","choices"];
    const repairSchema={type:"object",required:keys,additionalProperties:false,properties:
      Object.fromEntries(keys.map(k=>[k,schema.properties.candidates.items.properties[k]]))};
    const feedback=spec.arm==="guided"?check?.errors.map(e=>e.code):"Review your own hypothesis pair.";
    const repair=await ask("repair","Review only causal labels and choices. Preserve correct labels. "+JSON.stringify({candidate:plan?.candidate ?? design.raw.message.content.slice(0,900),feedback,
      vocabulary:library.actions}),repairSchema,config.budgets.repair);
    const patch=parsed(repair,repairSchema);
    if (patch && selection && !check.ok) {
      const updated=selectPlan([{...plan.candidate,...patch}],anchors,facts,spec.arm);
      if(updated.selected.check.ok) selection={...selection,selected:updated.selected};
    }
  }
  const selected=selection?.selected;
  const displayCall=await ask("display",displayPrompt(selected?.plan,memories,device,design.raw.message.content,
    spec.arm==="guided"?selected?.check.predictions:null),
    displaySchema,config.budgets.display);
  const display=parsed(displayCall,displaySchema);
  const korean=!!display && Object.values(display).every(s=>/[가-힣]/u.test(s));
  const status=selected?.check.ok && korean?"STRUCTURE_PASS":"FAIL";
  return {spec,status,art:"REVIEW REQUIRED",calls,memories,selection,display,korean,
    reasons:[...(!proposal?["design_contract"]:[]),...(selected?.check.errors.map(e=>e.code)??[]),
      ...(!display?["display_contract"]:!korean?["display_language"]:[])],
    perturbations:selected?perturb(selected.plan,facts):[]};
}

async function main() {
  const [command,name="initial",port="11434"]=process.argv.slice(2);
  if(!/^[a-z0-9_-]+$/.test(name)) throw new Error("Invalid run name");
  const dir=path.join(root,"runs",name);
  const manifestFile=path.join(dir,"manifest.json");
  if(command==="freeze") {
    await mkdir(dir,{recursive:true});
    const fixtures={};
    for(const letter of config.datasets) {
      const bytes=await readFile(path.resolve(root,"../memories/dataset-"+letter.toLowerCase()+".json"),"utf8");
      fixtures[letter]=hash(bytes.replaceAll("\r\n","\n"));
    }
    await writeFile(manifestFile,JSON.stringify({at:new Date().toISOString(),config,files:await fingerprint(),fixtures,
      matrix:matrix(),gates:"docs/NOWHERE-004.md §11",review:"two independent human readers"},null,2)+"\n",{flag:"wx"});
    return;
  }
  if(command!=="run") throw new Error("Use freeze or run");
  const frozen=await readJson(manifestFile);
  if(JSON.stringify(frozen.files)!==JSON.stringify(await fingerprint())) throw new Error("Frozen source changed");
  for(const [letter,digest] of Object.entries(frozen.fixtures)){
    const bytes=await readFile(path.resolve(root,"../memories/dataset-"+letter.toLowerCase()+".json"),"utf8");
    if(hash(bytes.replaceAll("\r\n","\n"))!==digest) throw new Error("Frozen fixture changed: "+letter);
  }
  const runtime=ollama(Number(port));
  const lock=path.join(dir,"active.lock");
  const handle=await open(lock,"wx");
  await handle.close();
  try{
    const inventory=await runtime.api("/api/tags");
    if(!inventory.models.some(m=>m.name===config.model)) throw new Error("Required installed model unavailable");
    const summary=[];
    for(const spec of frozen.matrix){
      const id=[spec.dataset,spec.device,spec.arm].join("-");
      const out=path.join(dir,id);
      let result;
      try { result=await readJson(path.join(out,"result.json")); }
      catch(err){
        if(err.code!=="ENOENT") throw err;
        try { result=await condition(spec,out,runtime); }
        catch(error){result={spec,status:"RUNTIME_ERROR",art:"REVIEW REQUIRED",error:error.message};}
        await save(path.join(out,"result.json"),result);
      }
      summary.push({id,status:result.status,reasons:result.reasons??[result.error]});
      await save(path.join(dir,"summary.json"),summary);
      console.log(id,result.status,result.reasons?.join(",")??result.error);
    }
  }finally{await unlink(lock);}
}
if(process.argv[1] && path.resolve(process.argv[1])===path.join(root,"run.mjs")) {
  main().catch(err=>{console.error(err);process.exitCode=1;});
}
