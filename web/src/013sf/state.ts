import { ageOn, focusChild, missingRequiredFields, normalizeLife, validateBirth } from "../../../poc/phase1b/005/engine/life.mjs";
import { hashOf } from "../../../poc/phase1b/005/engine/content.mjs";
import { addConfirmation, assemblePartial, evaluateStoryFirst, freezePlayed, pauseRequired, reachSlot, reuseSlot } from "../../../poc/phase1b/005/engine/story-first.mjs";
import { bindingOf, confirmationComplete, slotsForPerspective, storyFirstGateDecision } from "../../../poc/phase1b/005/engine/photo-slots.mjs";
import { activePages, endingIds, pages, startPage, withAnswer } from "./story";
import type { PhotoRow } from "../vault";
import { readPackage, readPhoto, readProfileSnapshot, readWithdrawal } from "../vault";
import { listStoryFirstPackages, saveStoryFirstAtomic } from "../story-first-save";

export const FORMAT = "013sf-f.1";
export const SAVE_KEY = "nowhere.013sf.latest";
export const SLOT = {home:"slot.homework", child:"slot.childTook", youth:"slot.childhood"};
export const pickPages: Record<string,string> = {homework:SLOT.home,"child-took":SLOT.child,childhood:SLOT.youth};

type Life = ReturnType<typeof normalizeLife>;
export type Child = {id:string;focus?:boolean;ageBand?:string;birthYear?:number;presentation?:string};
type Slot = ReturnType<typeof slotsForPerspective>[number];
type Binding = {
  slotId:string; photoId:string|null; status:string; frozen:boolean; childIds:string[];
  confirmation:Record<string,string>; laterConfirmations?:Record<string,unknown>; boundAtScene:string|null;
};
type Progress = { sceneId:string; pageId:string; completed:boolean; paused:boolean; playedEnding?:boolean };
export type Pkg = {
  hash:string; schemaKind:string; schemaVersion:number; engineVersion:string; storyId:string; storyVersion:string;
  perspective:"P"|"GEN"; focusChildId:string; slots:Slot[]; slotBindings:Binding[]; reachedSlots:string[];
  playedSceneIds:string[]; frozenScenes:Record<string,unknown>; frozenSlots:string[]; appliedRequestIds:string[];
  lifeRefs:string[]; childCount:number; createdAt:string; revision:number; boundPhotos?:string[];
  storyInputs:Record<string,string>; flags:Record<string,string>; progress:Progress; synthetic:boolean; devFixture:boolean;
};
export type Row = {
  episode: typeof FORMAT; profileStamp:string; savedAt:string; hash:string; pkg:Pkg; revision:number;
  boundPhotos:string[]; slotBindings:Binding[];
};

export function today() {
  const now = new Date();
  return [now.getFullYear(),now.getMonth()+1,now.getDate()].map(n=>String(n).padStart(2,"0")).join("-");
}
export function profileDecision(raw:unknown, date:string) {
  if (!raw || missingRequiredFields(raw).length || !validateBirth(normalizeLife(raw).birthDate,date).ok) return null;
  const match = evaluateStoryFirst(raw,{today:date});
  return match.supported && "focusChildId" in match ? match : null;
}
function stamp(raw:unknown) {
  const life = normalizeLife(raw);
  // Compare only the confirmed profile fields that govern matching and casting.
  return hashOf([life.id, life.birthDate, life.presentation, life.consent.children, life.consent.parents,
    life.children.state, life.children.twinRelation, life.children.people.map((child:Child)=>[child.id,child.focus,child.ageBand,child.birthYear,child.presentation])]);
}
export function castOf(life:Life, date:string) {
  const child = focusChild(life);
  const age = ageOn(life.birthDate,date) ?? 30;
  const expression = (value:unknown) => value==="masculine" ? "m" : value==="feminine" ? "f" : "neutral";
  return { adult:expression(life.presentation), kid:expression(child?.presentation), age, child, children:life.children.people };
}
export function pack(row:Row,pkg:Pkg):Row {
  const boundPhotos = [...new Set(pkg.slotBindings.flatMap(b=>b.status==="bound"&&b.photoId?[b.photoId]:[]))];
  return {...row,savedAt:new Date().toISOString(),pkg:{...pkg,boundPhotos},slotBindings:pkg.slotBindings,boundPhotos};
}
export function newEpisode(raw:unknown):Row|null {
  const date=today();
  const decision=profileDecision(raw,date);
  if(!decision) return null;
  const initially=assemblePartial({life:raw,today:date,match:decision,packageId:crypto.randomUUID()} as Parameters<typeof assemblePartial>[0]) as unknown as Row;
  const cast=castOf(normalizeLife(raw),date);
  return pack({...initially,episode:FORMAT,profileStamp:stamp(raw)}, {
    ...initially.pkg, flags:{perspective:decision.perspective!, ...(decision.perspective==="P"?{childhood:"skip"}:{})},
    storyInputs:{role:cast.adult==="m"?"아빠":cast.adult==="f"?"엄마":""},
    progress:{sceneId:startPage.scene,pageId:startPage.id,completed:false,paused:false},
  });
}
export function binding(pkg:Pkg,id:string) {
  return bindingOf(pkg,id) as Binding|null;
}
export function photoOf(pkg:Pkg,id:string) {
  const declared=pkg.slots.find(s=>s.id===id);
  const bound=declared && binding(pkg,declared.reuseOf ?? id);
  return bound?.status==="bound" ? bound.photoId : null;
}
const equivalent = (a:unknown,b:unknown) => JSON.stringify(a)===JSON.stringify(b);
const distinct = (values:unknown[]) => new Set(values).size===values.length;

export function track(pkg:Pkg) {
  return withAnswer(activePages(pkg.flags),pkg.flags);
}
export function nextPage(base:Pkg,next:Pkg=base,endingSkip=false) {
  const id=base.progress.pageId;
  if(endingIds.includes(id)) {
    if(id==="done") return null;
    if(endingSkip) return "E5";
    if(id==="E2" && !photoOf(next,SLOT.youth)) return "E4";
    return endingIds[endingIds.indexOf(id)+1];
  }
  const path=track(next);
  const idx=path.findIndex(p=>p.id===id);
  if(idx>=0) return path[idx+1]?.id ?? "E1";
  const sourceIndex=pages.findIndex(p=>p.id===id);
  if(sourceIndex<0) return null;
  const following=new Set(pages.slice(sourceIndex+1).map(p=>p.id));
  return path.find(p=>following.has(p.id))?.id ?? null;
}
export function move(base:Pkg,changed:Pkg=base,destination=nextPage(base,changed)):Pkg|null {
  if(!destination) return null;
  let next=changed;
  const scene=track(next).find(p=>p.id===destination)?.scene ?? destination;
  if(scene!==base.progress.sceneId && !endingIds.includes(base.progress.sceneId)) {
    next=freezePlayed(next,base.progress.sceneId) as Pkg;
    const reuse:Record<string,[string,string]> = {
      S3:["slot.print","printFrame"], S4:["slot.memory","viewfinder"], S7:["slot.exhibit","printFrame"], E1:["slot.credit","none"],
    };
    if(reuse[scene]) next=reuseSlot(next,...reuse[scene]).pkg as Pkg;
  }
  if (destination==="exhibition" && !next.flags.hang) next={...next,flags:{...next.flags,hang:"real"}};
  const slot=pickPages[destination];
  if(slot) next=reachSlot(next,slot) as Pkg;
  return {...next,progress:{sceneId:scene,pageId:destination,paused:false,completed:destination==="done",playedEnding:destination==="done"}};
}
export function pauseAtHomework(pkg:Pkg) {
  return pauseRequired(pkg,SLOT.home) as Pkg;
}
export function addSceneFact(pkg:Pkg,key:string) {
  const names:Record<string,string>={trace:"q.trace",place:"q.place",call:"q.call",back:"q.back"};
  if(!names[key] || !(key in pkg.flags)) return pkg;
  if(key==="call" && pkg.flags.callSource!=="memory") return pkg;
  return addConfirmation(pkg,SLOT.home,{[names[key]]:pkg.flags[key]},{sceneId:"S4",source:"user_confirmed"}).pkg as Pkg;
}

function validateBindings(pkg:Pkg, ids:string[], present:Set<string>) {
  const canonical=slotsForPerspective(pkg.perspective,{parentsGranted:pkg.perspective==="GEN"});
  const primary=canonical.filter(s=>!s.reuseOf);
  if(!equivalent(pkg.slots,canonical) || !Array.isArray(pkg.slotBindings) || !distinct(pkg.slotBindings.map(b=>b.slotId))) return false;
  if(!Array.isArray(pkg.reachedSlots) || !distinct(pkg.reachedSlots) || pkg.reachedSlots.some(id=>!canonical.some(s=>s.id===id))) return false;
  if(!Array.isArray(pkg.frozenSlots) || !distinct(pkg.frozenSlots) || pkg.frozenSlots.some(id=>!primary.some(s=>s.id===id))) return false;
  const home=binding(pkg,SLOT.home);
  for(const b of pkg.slotBindings) {
    const slot=canonical.find(s=>s.id===b.slotId);
    if(!slot) return false;
    if(slot.reuseOf && (b.photoId!==home?.photoId || !b.frozen || b.status!=="bound"
      || b.boundAtScene!==slot.sceneId || !pkg.reachedSlots.includes(slot.id))) return false;
  }
  const boundIds:string[]=[];
  for(const slot of primary) {
    const matches=pkg.slotBindings.filter(b=>b?.slotId===slot.id);
    if(matches.length!==1) return false;
    const b=matches[0];
    const confirms=b.confirmation;
    if(!confirms || !Array.isArray(b.childIds) || !distinct(b.childIds) || b.childIds.some(id=>!ids.includes(id))) return false;
    const reached=pkg.reachedSlots.includes(slot.id);
    const later=b.laterConfirmations ?? {};
    if(Object.keys(later).some(key=>!slot.laterConfirm?.includes(key))) return false;
    const frozen=pkg.frozenSlots.includes(slot.id);
    if(frozen!==b.frozen || (b.photoId!==null && b.status!=="bound")) return false;
    if(b.status==="bound") {
      if(!reached || b.boundAtScene!==slot.sceneId || !b.photoId || !present.has(b.photoId)
        || !confirmationComplete(slot,b,{childCount:ids.length,focusChildId:pkg.focusChildId})) return false;
      boundIds.push(b.photoId);
      if(slot.id===SLOT.home) {
        const laterRules:Record<string,string[]> = {"q.trace":["shadow","reflection","edge","none"],
          "q.place":["in","out","unknown"],"q.call":["name","sound","toy","wait"],"q.back":["memory","custom","none"]};
        for(const [id,rawAnswer] of Object.entries(later)) {
          const answer=rawAnswer as {value:string;source:string;sceneId:string;frozen:boolean};
          if(!laterRules[id]?.includes(answer?.value) || answer.source!=="user_confirmed" || answer.sceneId!=="S4"
            || answer.frozen!==true || answer.value!==pkg.flags[id.slice(2)]) return false;
          if(id==="q.call" && pkg.flags.callSource!=="memory") return false;
        }
        if(!b.childIds.includes(pkg.focusChildId) || (ids.length>1 && !equivalent(confirms["q.childrenInPhoto"],b.childIds.join(",")))) return false;
        if(confirms["q.hw"]==="together" && confirms.togetherBoth!=="yes") return false;
        if(["hw","shooter","album","face"].some(key=>(pkg.flags[key] ?? "")!==(confirms["q."+key] ?? ""))) return false;
        if(frozen!==pkg.playedSceneIds.includes("S1")) return false;
      }
      if(slot.id===SLOT.child && (!frozen || b.childIds.length!==1 || confirms["q.tookBy"]!==b.childIds[0] || confirms["q.ct"]!==pkg.flags.ct)) return false;
      if(slot.id===SLOT.youth && (!frozen || pkg.flags.childhood!=="bound" || (pkg.flags.shooter2==="parent" ? "unknown" : pkg.flags.shooter2)!==confirms["q.shooter2"]
        || (pkg.flags.youthEra && !["neutral","film","compact"].includes(pkg.flags.youthEra)))) return false;
    } else if(b.status==="skipped") {
      if(slot.required || !reached || !frozen || b.boundAtScene!==slot.sceneId || Object.keys(confirms).length) return false;
    } else if(!["unbound","paused"].includes(b.status) || frozen || (b.status==="paused" && (!slot.required || !reached || pkg.progress.pageId!=="homework"))) {
      return false;
    }
  }
  return equivalent([...new Set(boundIds)].sort(),[...(pkg.boundPhotos ?? [])].sort());
}

export function validEpisode(raw:unknown,value:unknown,present:Set<string>,previous?:unknown) {
  try {
    const row=value as Row;
    const pkg=row?.pkg;
    if(!pkg || row.episode!==FORMAT || row.hash!==pkg.hash || pkg.schemaKind!=="story-first"
      || pkg.schemaVersion!==1 || pkg.engineVersion!=="sf-0.1.0" || pkg.storyVersion!=="0.1.0" || pkg.storyId!=="ms-013sf"
      || pkg.synthetic || pkg.devFixture || pkg.revision!==row.revision || row.profileStamp!==stamp(raw)) return false;
    const life=normalizeLife(raw);
    const decision=profileDecision(raw,pkg.createdAt);
    const ids=life.children.people.map((c:Child)=>c.id);
    if(!decision || decision.perspective!==pkg.perspective || pkg.flags.perspective!==pkg.perspective
      || decision.focusChildId!==pkg.focusChildId || pkg.childCount!==ids.length) return false;
    if(!equivalent(row.slotBindings,pkg.slotBindings) || !equivalent(row.boundPhotos,pkg.boundPhotos)
      || !validateBindings(pkg,ids,present)) return false;
    const gate=storyFirstGateDecision(row,present);
    const progress=pkg.progress;
    const path=track(pkg);
    const page=path.find(p=>p.id===progress.pageId);
    const ending=endingIds.includes(progress.pageId);
    if(!(page?.scene===progress.sceneId || (ending && progress.sceneId===progress.pageId))) return false;
    if(progress.completed!==(progress.pageId==="done") || (progress.completed && !progress.playedEnding)) return false;
    const beforePhoto=progress.sceneId==="S1" && (page?.line ?? Infinity)<194;
    if(gate==="waiting" ? progress.pageId!=="homework" : gate!=="ok") return false;
    if(!beforePhoto && progress.pageId!=="homework" && !photoOf(pkg,SLOT.home)) return false;
    if(progress.pageId==="homework" && !pkg.reachedSlots.includes(SLOT.home)) return false;
    if(ending && (!pkg.playedSceneIds.includes("S9") || !binding(pkg,SLOT.home)?.frozen
      || binding(pkg,SLOT.child)?.status==="unbound" || (pkg.perspective==="GEN" && binding(pkg,SLOT.youth)?.status==="unbound"))) return false;
    if(progress.pageId==="E3" && !photoOf(pkg,SLOT.youth)) return false;
    const visited = [...new Set(path.slice(0, ending ? path.length : path.indexOf(page!)).map(p=>p.scene))].filter(scene=>scene!==progress.sceneId);
    if(!equivalent(visited,pkg.playedSceneIds) || !equivalent([...visited].sort(),Object.keys(pkg.frozenScenes).sort())) return false;
    const reachedScenes=new Set([...visited,progress.sceneId, ...(ending ? ["E1"] : [])]);
    for(const slot of pkg.slots.filter(s=>s.reuseOf)) {
      if(reachedScenes.has(slot.sceneId)!==Boolean(binding(pkg,slot.id))) return false;
    }
    if(previous===undefined) return true; // Loading is structural. A write also compares its predecessor.
    const old=(previous as Row).pkg;
    if((previous as Row).episode!==FORMAT || old.hash!==pkg.hash || old.createdAt!==pkg.createdAt) return false;
    for(const [scene,snapshot] of Object.entries(old.frozenScenes)) if(!equivalent(snapshot,pkg.frozenScenes[scene])) return false;
    for(const prior of old.slotBindings) {
      if(!prior.frozen) continue;
      const b=binding(pkg,prior.slotId);
      if(!b) return false;
      const {laterConfirmations:oldLater,...oldPhoto}=prior;
      const {laterConfirmations:later,...photo}=b;
      if(!equivalent(oldPhoto,photo) || Object.entries(oldLater ?? {}).some(([k,v])=>!equivalent(v,later?.[k]))) return false;
      if(!equivalent(oldLater,later) && old.progress.sceneId!=="S4") return false;
    }
    if(old.progress.completed) return false;
    const current=track(old).find(p=>p.id===old.progress.pageId);
    const permittedFlags = new Set(current?.options?.flatMap(option=>Object.keys(option.flags)) ?? []);
    if(current?.id==="homework") for(const key of ["hw","shooter","album","face","pick","photoDate"]) permittedFlags.add(key);
    if(current?.id==="child-took") for(const key of ["ct","tookLabel","childDate"]) permittedFlags.add(key);
    if(current?.id==="childhood") for(const key of ["childhood","shooter2","certainty","youthEra"]) permittedFlags.add(key);
    if(current?.id==="hall-explore") permittedFlags.add("neighbor");
    if(progress.pageId==="exhibition") permittedFlags.add("hang");
    const changedKeys=(prior:Record<string,string>,next:Record<string,string>)=>[...new Set([...Object.keys(prior),...Object.keys(next)])].filter(key=>prior[key]!==next[key]);
    if(changedKeys(old.flags,pkg.flags).some(key=>!permittedFlags.has(key))) return false;
    const inputKey:Record<string,string>={"child-name":"childName",role:"role","back-line":"backLine",childhood:"shooterLabel"};
    if(changedKeys(old.storyInputs,pkg.storyInputs).some(key=>key!==inputKey[old.progress.pageId])) return false;
    if(current?.kind==="choice") {
      const picked=current.options?.find(o=>Object.entries(o.flags).every(([key,answer])=>pkg.flags[key]===answer));
      if(!picked) return false;
    }
    if(old.progress.pageId===progress.pageId) return progress.pageId==="homework" && progress.paused;
    return nextPage(old,pkg)===progress.pageId ||
      (["E1","E2","E3","E4"].includes(old.progress.pageId) && progress.pageId==="E5");
  } catch { return false; }
}

export async function storeEpisode(row:Row,epoch:number,options:{photo?:PhotoRow;signal?:AbortSignal}={}) {
  return saveStoryFirstAtomic({
    epoch,expectedRevision:row.revision,hash:row.hash,row,photo:options.photo,signal:options.signal,
    mirrorKey:SAVE_KEY,sceneId:row.pkg.progress.sceneId,
    validate:({life,previous,row:incoming,photos})=> {
      if(!previous && (row.revision!==0 || row.pkg.progress.pageId!==startPage.id || photos.size!==0)) return false;
      return validEpisode(life,incoming,photos,previous);
    },
  });
}

const excluded = (p:PhotoRow) => (p.meta.edit as {excluded?:boolean}|undefined)?.excluded===true;
export async function loadEpisode(hash?:string) {
  const marker=()=>{ try {return localStorage.getItem(SAVE_KEY);} catch {return null;} };
  const rows=hash ? [] : (await listStoryFirstPackages() as Row[])
    .filter(r=>r?.episode===FORMAT && typeof r.hash==="string" && typeof r.savedAt==="string")
    .sort((a,b)=>b.savedAt.localeCompare(a.savedAt));
  const selected=hash ?? marker();
  const candidates=selected ? [selected,...(hash ? [] : rows.map(r=>r.hash).filter(id=>id!==selected))] : rows.map(r=>r.hash);
  for(const id of candidates) {
    const [profile,withdrawal,stored]=await Promise.all([readProfileSnapshot(),readWithdrawal(),readPackage(id)]);
    if(!profile.ok || profile.value.hold || !withdrawal.ok || withdrawal.value.hold || withdrawal.value.hashes.includes(id) || !stored.ok || !stored.value) continue;
    const row=stored.value as unknown as Row;
    if (row.episode!==FORMAT || !Array.isArray(row.boundPhotos)) continue;
    const photos=new Map<string,PhotoRow>();
    for(const photoId of row.boundPhotos) {
      const photo=await readPhoto(photoId);
      if(photo?.blob instanceof Blob && photo.blob.size && !excluded(photo)) photos.set(photoId,photo);
    }
    if(!validEpisode(profile.value.life,row,new Set(photos.keys()))) continue;
    const [lastProfile,lastRow]=await Promise.all([readProfileSnapshot(),readPackage(id)]);
    if(!lastProfile.ok || lastProfile.value.hold || lastProfile.value.epoch!==profile.value.epoch || !lastRow.ok
      || (lastRow.value as unknown as Row|null)?.revision!==row.revision) continue;
    return {row,photos,life:normalizeLife(profile.value.life),epoch:profile.value.epoch};
  }
  return null;
}
export type Loaded = NonNullable<Awaited<ReturnType<typeof loadEpisode>>>;
export function pageFromId(id:string) { return pages.find(p=>p.id===id); }
