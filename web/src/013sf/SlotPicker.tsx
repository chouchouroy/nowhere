import { useEffect, useRef, useState } from "react";
import { acceptPickResult } from "../../../poc/phase1b/005/engine/photo-slots.mjs";
import { inspectPickedFile, pickFailureMessage, pickPhotoFromSystem } from "../photo-pick";
import { listPhotoRows, readPhoto, type PhotoRow } from "../vault";
import { Gesture, Phone, print } from "./Stage";
import { SLOT, today, type Child, type Loaded } from "./state";
import { youthEra } from "./era";

export type Confirmed = { photo:PhotoRow; create:boolean; confirmation:Record<string,string>; flags:Record<string,string>; childIds:string[]; requestId:string };
type Draft = { photo:PhotoRow; create:boolean; requestId:string };
type PickToken = {requestId:string;slotId:string;epoch:number;revision:number;sceneId:string};
type Props = {
  active:Loaded; slot:string; childName:string; signal:AbortSignal;
  bind:(value:Confirmed)=>void; skip:(elsewhere?:boolean)=>void; pause:()=>void;
  isCurrent:()=>Promise<boolean>; busy:boolean;
};
const filter = (row:PhotoRow) => row.blob?.size>0 && (row.meta.edit as {excluded?:boolean}|undefined)?.excluded!==true;
function dateOf(value:unknown):string {
  return typeof value==="string" && /^\d{4}-\d\d-\d\d$/.test(value) ? value : "";
}
export function SlotPicker({active,slot,childName,signal,bind,skip,pause,isCurrent,busy}:Props) {
  const [draft,setDraft]=useState<Draft|null>(null);
  const [url,setUrl]=useState<string>();
  const [step,setStep]=useState(0);
  const [selected,setSelected]=useState<Record<string,string>>({});
  const [children,setChildren]=useState<string[]>([]);
  const [working,setWorking]=useState(false);
  const [notice,setNotice]=useState("");
  const [cancelled,setCancelled]=useState(false);
  const [reuse,setReuse]=useState<PhotoRow[]|null>(null);
  const [reuseUrls,setReuseUrls]=useState<Record<string,string>>({});
  const pending=useRef<PickToken|null>(null);
  const people:Child[]=active.life.children.people;
  const multi=people.length>1;
  const focus=active.row.pkg.focusChildId;
  const required=slot===SLOT.home;

  useEffect(()=>{
    if(!draft || signal.aborted) {setUrl(undefined);return;}
    const object=URL.createObjectURL(draft.photo.blob);
    const release=()=>{URL.revokeObjectURL(object);setUrl(undefined);};
    signal.addEventListener("abort",release,{once:true});
    setUrl(object);
    return ()=>{signal.removeEventListener("abort",release);URL.revokeObjectURL(object);};
  },[draft,signal]);
  useEffect(()=>{
    if(!reuse || signal.aborted) {setReuseUrls({});return;}
    const displays=Object.fromEntries(reuse.map(row=>[row.id,URL.createObjectURL(row.blob)]));
    const close=()=>Object.values(displays).forEach(uri=>URL.revokeObjectURL(uri));
    signal.addEventListener("abort",close,{once:true});
    setReuseUrls(displays);
    return ()=>{signal.removeEventListener("abort",close);close();};
  },[reuse,signal]);

  function show(photo:PhotoRow,create:boolean,requestId:string) {
    setDraft({photo,create,requestId});setStep(0);setSelected({});setChildren([]);
    setNotice("");setCancelled(false);setReuse(null);
  }

  async function pick(hardToFind=false) {
    if(working || busy || signal.aborted) return;
    const token={requestId:crypto.randomUUID(),slotId:slot,epoch:active.epoch,revision:active.row.revision,sceneId:active.row.pkg.progress.sceneId};
    pending.current=token;
    const started=pickPhotoFromSystem({signal}); // This call must stay inside the activation gesture.
    setWorking(true);setNotice("");setReuse(null);setDraft(null);
    try {
      const picked=await started;
      if(signal.aborted) return;
      if(picked.kind!=="selected" || !picked.file) {
        setCancelled(true);setNotice(pickFailureMessage(picked.kind,picked.distinguishable));return;
      }
      const decoded=await inspectPickedFile(picked.file,active.life.birthDate,today());
      if(signal.aborted || !await isCurrent() || signal.aborted) return;
      if(!acceptPickResult(pending.current,token).ok) return;
      if(decoded.kind!=="ready" || !decoded.draft?.blob) {
        setNotice(pickFailureMessage(decoded.kind,decoded.distinguishable));setCancelled(false);return;
      }
      const { id, blob, capturedAt, dateSource, width, height }=decoded.draft;
      const existing=await readPhoto(id);
      if(signal.aborted || !await isCurrent() || signal.aborted) return;
      if(existing && !filter(existing)) {
        setNotice("이 사진은 사용하지 않도록 설정되어 있어요. 다른 사진을 골라 주세요.");return;
      }
      show(existing ?? {id,blob,meta:{origin:"story-first",capturedAt,dateSource,width,height}},!existing,token.requestId);
      if(hardToFind) setSelected({pick:"childOnly"});
    } finally {
      if(pending.current?.requestId===token.requestId) pending.current=null;
      if(!signal.aborted) setWorking(false);
    }
  }

  async function offerReuse() {
    if(working || busy || signal.aborted) return;
    const rows=await listPhotoRows();
    const result=rows.ok ? rows.value.filter(filter) : [];
    if(!signal.aborted && await isCurrent() && !signal.aborted) setReuse(result);
  }

  function finish(confirmation:Record<string,string>,flags:Record<string,string>,ids:string[]) {
    if(!draft || signal.aborted || busy) return;
    bind({...draft,confirmation,flags,childIds:ids});
  }
  const choices=(items:[string,string][],cb:(value:string)=>void)=><div className="ep-choices">
    {items.map(([value,text])=><button key={value} type="button" disabled={busy||working} data-value={value} onClick={()=>cb(value)}>{text}</button>)}
  </div>;
  const birthOrder=(index:number)=>["첫 번째","두 번째","세 번째","네 번째","다섯 번째"][index] ?? (index+1)+"번째";
  const childLabel=(index:number)=>people[index].id===focus ? childName+" · 중심 아이" : birthOrder(index)+" 아이";
  let heading="",answers=null;
  if(draft && required) {
    if(step===0) {
      heading="고른 사진은";
      answers=choices([["byMe","내가 찍은 "+childName+" 사진이다"],["together","가족이 함께 나온 사진이다"],["byOther",childName+" 사진인데, 다른 사람이 찍었다"]],hw=>{
        setSelected({...selected,hw});setChildren(multi?[]:[focus]);setStep(hw==="together"?1:multi?3:4);
      });
    } else if(step===1) {
      heading="나와 "+childName+"가 함께 나왔나요?";
      answers=choices([["yes","둘 다 나와요"],["no","한 사람만 나와요"],["unknown","잘 모르겠어요"]],value=>{
        if(value==="yes") {setStep(2);return;}
        setNotice("함께 나왔다고 확인할 수 있는 사진을 고르거나, 아이 사진으로 답해 주세요.");setStep(0);
      });
    } else if(step===2) {
      heading="이 사진은 누가 찍었나요?";
      answers=choices([["other","다른 사람이 찍어 줬다"],["self","내가 팔을 뻗어 찍었다"],["unknown","기억나지 않거나 다른 방법으로 찍었다"]],shooter=>{
        setSelected({...selected,shooter});setStep(multi?3:4);
      });
    } else if(step===3) {
      heading="이 사진에 나온 아이";
      answers=<><div className="ep-choices">{people.map((p,i)=><button key={p.id} type="button" aria-pressed={children.includes(p.id)}
        onClick={()=>setChildren(ids=>ids.includes(p.id)?ids.filter(id=>id!==p.id):[...ids,p.id])}>{childLabel(i)}</button>)}</div>
        <button disabled={!children.includes(focus)} onClick={()=>setStep(4)}>이 아이들로 계속</button></>;
    } else if(step===4) {
      heading=childName+"와 내가 함께 나온 사진은";
      answers=choices([["few","거의 없었다"],["many","꽤 있었다"],["uncounted","세어 본 적 없다"]],album=>{setSelected({...selected,album});setStep(5);});
    } else {
      heading="휴대전화 화면 속 "+childName;
      answers=choices([["lensSmile","카메라를 보며 웃고 있다"],["smileAway","다른 데를 보며 웃고 있다"],["lensSerious","웃지 않고 카메라를 본다"],["other","다른 데 푹 빠져 있거나, 잘 보이지 않는다"]],face=>{
        const {hw,shooter,album,pick:pickFlag}=selected;
        const confirmation:Record<string,string>={"q.hw":hw,"q.album":album,"q.face":face};
        if(hw==="together") Object.assign(confirmation,{"q.shooter":shooter,togetherBoth:"yes"});
        if(multi) confirmation["q.childrenInPhoto"]=children.join(",");
        finish(confirmation,{hw,album,face,...(shooter?{shooter}:{}),...(pickFlag?{pick:pickFlag}:{}),photoDate:dateOf(draft.photo.meta.capturedAt)},children);
      });
    }
  } else if(draft && slot===SLOT.child) {
    function childAnswer(id:string,ct:string) {
      const idx=people.findIndex(person=>person.id===id);
      if(idx<0 || !draft) return;
      finish({"q.ct":ct,"q.tookBy":id},{ct,tookLabel:id===focus?childName:birthOrder(idx)+" 아이",childDate:dateOf(draft.photo.meta.capturedAt)},[id]);
    }
    if(step===0) {
      heading="아이의 사진에 내가 나오나요?";
      answers=choices([["me","아이가 찍었다. 내가 나온다"],["notMe","아이가 찍었다. 내가 안 나온다"]],ct=>{
        if(multi) {setSelected({ct});setStep(1);}
        else childAnswer(focus,ct);
      });
    } else {
      heading="누가 찍었나요?";
      answers=choices(people.map((p,i)=>[p.id,childLabel(i)]),id=>childAnswer(id,selected.ct));
    }
  } else if(draft) {
    heading="이 사진 속 어린 나를 찍은 사람은";
    const fix=(value:string)=>finish({"q.shooter2":value==="parent"?"unknown":value},{
      childhood:"bound",shooter2:value,certainty:value==="parent"?"guess":value==="unknown"||value==="undisclosed"?"unknown":"sure",
    },[]);
    answers=choices([["father","아빠 · 확실하다"],["mother","엄마 · 확실하다"],["family","다른 가족 · 확실하다"],["studio","사진관이나 학교"],
      ["parent","아마 엄마나 아빠일 것 같다"],["unknown","모르겠다"],["undisclosed","말하지 않을래요"]],value=>{
      if(value==="family" && step===0) setStep(1); else fix(value);
    });
    if(step===1) {
      heading="어떤 호칭으로 부를까요?";
      answers=<form onSubmit={event=>{event.preventDefault();const label=String(new FormData(event.currentTarget).get("family")??"").trim();finish({"q.shooter2":"family"},{childhood:"bound",shooter2:"family",certainty:"sure",shooterLabel:label},[]);}}>
        <input name="family" aria-label="가족 호칭" maxLength={16} placeholder="가족"/><button type="submit">계속</button></form>;
    }
  }
  if(reuse) return <div className="ep-picker ep-reuse">
    <h2>이전에 둔 사진</h2>
    {reuse.length===0 && <p>이 기기에 둔 사진이 없어요.</p>}
    <div className="ep-reuse-grid">{reuse.map((row,i)=><button key={row.id} aria-label={(i+1)+"번째 사진 사용"} onClick={()=>show(row,false,crypto.randomUUID())}>{print(reuseUrls[row.id],"none")}</button>)}</div>
    <button onClick={()=>setReuse(null)}>돌아가기</button>
  </div>;
  return <div className={"ep-picker "+(draft?"ep-picked":"")}>
    {!draft ? <>
      <Gesture id={"pick-"+slot} label={working?"사진을 여는 중…":"사진첩 열기"} direction="tap" onDone={()=>void pick()}
        key={Number(working)+":"+Number(cancelled)+":"+notice}
        render={()=> <Phone><div className="ep-gallery-icon" aria-hidden="true">▧</div><small>사진첩</small></Phone>}/>
      <p>{cancelled && required ? "사진첩을 닫았다. 휴대전화 화면이 까매졌다." : required ? "숙제에 낼 사진을 고릅니다." : slot===SLOT.child ? childName+"가 찍은 사진을 찾아봅니다." : "어릴 적 사진을 한 장 골라 주세요."}</p>
      {notice && <p role="status">{notice}</p>}
      <div className="ep-actions">
        <button onClick={()=>void offerReuse()} disabled={busy||working}>이전에 둔 사진에서 고르기</button>
        {required ? <button onClick={pause} disabled={busy}>오늘은 그만 자고, 내일 고른다</button>
          : <button onClick={()=>skip()} disabled={busy}>지금은 그만둔다</button>}
        {slot===SLOT.youth && <button onClick={()=>skip(true)} disabled={busy}>휴대전화엔 없다</button>}
        {required && cancelled && <button disabled={busy||working} onClick={()=>void pick(true)}>함께 나온 사진은 찾기 어렵다. 아이 사진으로 고르자</button>}
      </div>
    </> : <>
      <Phone className="ep-picked-phone">{print(url,slot===SLOT.youth && youthEra(active.life.birthDate,draft.photo.meta)==="film"?"sepia":"phoneScreen")}</Phone>
      <div className="ep-confirm"><h2>{heading}</h2>{answers}{notice&&<p role="status">{notice}</p>}
        <button disabled={busy||working} onClick={()=>void pick()}>다른 사진 고르기</button></div>
    </>}
  </div>;
}
