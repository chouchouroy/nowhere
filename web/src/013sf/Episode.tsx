import { useEffect, useMemo, useRef, useState } from "react";
import { bindSlot, skipOptional } from "../../../poc/phase1b/005/engine/story-first.mjs";
import { missingRequiredFields, normalizeLife } from "../../../poc/phase1b/005/engine/life.mjs";
import { OnboardingFlow } from "../onboarding-flow";
import { forgetPhoto, saveLifeAndRetire } from "../privacy";
import { deleteStoryFirstPackage, readProfileSnapshot } from "../vault";
import { sweepOrphanDisplays } from "../story-first-save";
import { addSceneFact, castOf, FORMAT, loadEpisode, move, newEpisode, nextPage, pack, pauseAtHomework, photoOf, pickPages, profileDecision, SLOT, storeEpisode, today, track, type Loaded, type Pkg } from "./state";
import { SlotPicker, type Confirmed } from "./SlotPicker";
import { Choreography, ambience, eventFor, sceneDates, seconds, visual } from "./Choreography";
import { Mark, Plate, SceneStage, print } from "./Stage";
import { endingIds, personal } from "./story";
import { EpisodeScore } from "./score";
import { visualsFor, youthEra } from "./era";
import "./episode.css";

type Status="title"|"notice"|"profile"|"player";
type Menu=""|"pause"|"history"|"privacy";
const INTRO="nowhere.013sf.intro";
function seenIntro() {
  try { return localStorage.getItem(INTRO)==="seen"; }
  catch { return false; }
}
const useVisible = () => {
  const [visible,setVisible]=useState(!document.hidden);
  useEffect(()=>{
    const change=()=>setVisible(!document.hidden);
    document.addEventListener("visibilitychange",change);
    return ()=>document.removeEventListener("visibilitychange",change);
  },[]);
  return visible;
};

function useOwnedPhotos(active:Loaded|null,enabled:boolean) {
  const [urls,setUrls]=useState<Record<string,string>>({});
  const signature=active?.row.hash+"|"+[...(active?.photos.keys()??[])].sort().join("|");
  const source=useRef(active);
  source.current=active;
  const owned=useRef<string[]>([]);
  const release=()=>{
    for(const url of owned.current) URL.revokeObjectURL(url);
    owned.current=[];
    setUrls({});
  };
  useEffect(()=>{
    if(!enabled || !source.current) return;
    const entries=[...source.current.photos].map(([id,photo])=>[id,URL.createObjectURL(photo.blob)]);
    owned.current=entries.map(([,url])=>url);
    setUrls(Object.fromEntries(entries));
    return ()=>{ for(const [,url] of entries) URL.revokeObjectURL(url); };
  },[enabled,signature]);
  return {urls,release};
}

export function Episode() {
  const [status,setStatus]=useState<Status>("title");
  const [active,setActive]=useState<Loaded|null>(null);
  const [resume,setResume]=useState(false);
  const [ready,setReady]=useState(false);
  const [busy,setBusy]=useState(false);
  const [menu,setMenu]=useState<Menu>("");
  const [notice,setNotice]=useState("");
  const [subtitle,setSubtitle]=useState("");
  const [sound,setSound]=useState(false);
  const [hiddenPhoto,setHiddenPhoto]=useState(false);
  const [replay,setReplay]=useState<number|null>(null);
  const [history,setHistory]=useState<{speaker?:string;text:string}[]>([]);
  const [refresh,setRefresh]=useState(0);
  const [profile,setProfile]=useState<{life:unknown;epoch:number}|null>(null);
  const [stop,setStop]=useState<AbortController>(()=>new AbortController());
  const state=useRef<Loaded|null>(null);
  const operations=useRef(new AbortController());
  const mounted=useRef(false);
  const lock=useRef(false);
  const lastAction=useRef(0);
  const sounder=useRef<EpisodeScore|null>(null);
  const playedCue=useRef("");
  const subtitleTimer=useRef(0);
  const visible=useVisible();
  const display=useOwnedPhotos(active,visible && !hiddenPhoto && status==="player");
  const pkg=active?.row.pkg;
  const path=useMemo(()=>pkg?track(pkg):[],[pkg]);
  const page=path.find(entry=>entry.id===pkg?.progress.pageId);
  const id=pkg?.progress.pageId ?? "";
  const inEnding=endingIds.includes(id);
  const childName=pkg?.storyInputs.childName || "아이";
  const media=(slot:string)=>pkg && visible && !hiddenPhoto ? display.urls[photoOf(pkg,slot)??""] : undefined;

  function publish(value:Loaded|null) {
    state.current=value;
    setActive(value);
  }
  function renewPicker() {
    stop.abort();
    setStop(new AbortController());
  }
  function invalidate() {
    operations.current.abort();
    operations.current=new AbortController();
    renewPicker();
    sounder.current?.stop();
    display.release();
    setHiddenPhoto(true);
  }

  useEffect(()=>{
    mounted.current=true;
    operations.current=new AbortController();
    setStop(new AbortController());
    const controller=new AbortController();
    const score=new EpisodeScore();
    sounder.current=score;
    void loadEpisode().then(result=>{
      if(controller.signal.aborted) return;
      setResume(Boolean(result));setReady(true);
    });
    return ()=>{
      controller.abort();operations.current.abort();stop.abort();mounted.current=false;
      clearTimeout(subtitleTimer.current);
      score.dispose();
    };
  },[]);

  async function verify(restore=true) {
    const before=state.current;
    if(!before) return false;
    const live=await loadEpisode(before.row.hash);
    if(!mounted.current || state.current!==before) return false;
    if(!live || live.epoch!==before.epoch || live.row.revision!==before.row.revision) {
      invalidate();
      setReplay(null);setMenu("");setBusy(false);lock.current=false;
      if(live && restore) {
        publish(live);
        setNotice("다른 창의 최신 저장을 열었어요.");
        setHiddenPhoto(false);
      } else {
        publish(null);setStatus("title");
        setNotice("사진이나 생애 정보가 바뀌어 이 저장을 닫았어요.");
        setResume(Boolean(await loadEpisode()));
      }
      return false;
    }
    return true;
  }

  useEffect(()=>{
    if(status!=="player") return;
    const onPrivacy=(message?:MessageEvent)=>{
      const current=state.current;
      if(!current) return;
      if(message && message.data?.hashes && !message.data.hold && !message.data.hashes.includes(current.row.hash)) return;
      operations.current.abort();operations.current=new AbortController();
      renewPicker();
      setHiddenPhoto(true);display.release();sounder.current?.stop();
      void verify().then(ok=>{if(ok) setHiddenPhoto(false);});
    };
    const onStorage=(e:StorageEvent)=>{
      if(e.key===null || e.key==="nowhere.retired.v1") onPrivacy();
    };
    let channel:BroadcastChannel|undefined;
    try {channel=new BroadcastChannel("nowhere.privacy");channel.onmessage=onPrivacy;} catch { /* Focus and epoch checks remain active. */ }
    const focus=()=>{
      if(document.hidden) {setHiddenPhoto(true);display.release();sounder.current?.stop();return;}
      void verify().then(ok=>{if(ok) setHiddenPhoto(false);});
    };
    const ticker=window.setInterval(()=>{if(!document.hidden && !lock.current) void verify();},1750);
    window.addEventListener("storage",onStorage);
    document.addEventListener("visibilitychange",focus);
    window.addEventListener("focus",focus);
    return ()=>{channel?.close();clearInterval(ticker);window.removeEventListener("storage",onStorage);document.removeEventListener("visibilitychange",focus);window.removeEventListener("focus",focus);};
  },[status,stop]);

  async function switchSound(input:boolean) {
    if(!input) {
      sounder.current?.stop();setSound(false);return;
    }
    const enabled=await sounder.current?.enable();
    setSound(enabled===true);
    if(!enabled) setNotice("소리를 켤 수 없었어요. 메뉴에서 다시 켤 수 있어요.");
    else setRefresh(n=>n+1);
  }
  function actionEffect(key:string) {
    if(sound && visible && !menu && !hiddenPhoto) sounder.current?.effect(key);
  }
  function playCue(event:[string,string]) {
    clearTimeout(subtitleTimer.current);
    setSubtitle(event[1]);
    subtitleTimer.current=window.setTimeout(()=>setSubtitle(""),1650);
    actionEffect(event[0]);
  }

  const blocked=!visible||hiddenPhoto||Boolean(menu)||status!=="player";
  useEffect(()=>{
    const score=sounder.current;
    if(!sound || blocked) {score?.stop();return;}
    score?.ambience(inEnding?"":ambience(page));
  },[id,sound,blocked,refresh]);
  useEffect(()=>{
    if(blocked || !page || playedCue.current===page.id) return;
    playedCue.current=page.id;
    const event=eventFor(page);
    if(event && page.kind!=="action") playCue(event);
  },[id,blocked]);
  useEffect(()=>{
    if(!sound||blocked||!pkg) return;
    if(id==="E1") {sounder.current?.effect("shutter");sounder.current?.motif(pkg.flags.call??"name");}
    if(id==="E2") sounder.current?.motif("child");
    if(id==="E3") {sounder.current?.effect(visualsFor(pkg.flags.youthEra).shutter);sounder.current?.motif("toy");}
    if(id==="E4") {sounder.current?.effect("kitchen");sounder.current?.effect("laugh");}
    if(id==="childhood-reverse") sounder.current?.effect(visualsFor(pkg.flags.youthEra).shutter);
    if(id==="script-1282") sounder.current?.motif("toy");
    if(page?.speaker==="아이" && page.line>=1135 && page.line<=1143) sounder.current?.motif(page.line===1142?"toy":"child");
    if(page?.line===700) sounder.current?.motif("name");
  },[id,blocked,sound]);

  async function save(changed:Pkg,options:{photo?:Confirmed;leave?:boolean}={}) {
    const baseline=state.current;
    if(!baseline || lock.current || performance.now()-lastAction.current<280) return;
    lock.current=true;
    const signal=operations.current.signal;
    lastAction.current=performance.now();
    setBusy(true);setNotice("");
    try {
      const packed=pack(baseline.row,changed);
      const written=await storeEpisode(packed,baseline.epoch,{signal,photo:options.photo?.create?options.photo.photo:undefined});
      if(signal.aborted || !mounted.current || state.current!==baseline) return;
      if(!written.ok) {
        if(written.reason==="stale"||written.reason==="retired"||written.reason==="absent") await verify();
        if(state.current===baseline) setNotice(written.reason==="quota"?"기기 저장 공간이 부족해요. 현재 장면에서 다시 시도할 수 있어요.":"진행을 저장하지 못했어요. 현재 장면에서 다시 시도해 주세요.");
        setRefresh(n=>n+1);
        return;
      }
      const saved=await loadEpisode(packed.hash);
      if(signal.aborted || !mounted.current || state.current!==baseline) return;
      if(!saved || saved.epoch!==baseline.epoch || saved.row.revision!==written.revision) {
        await verify();
        return;
      }
      renewPicker();
      if(page?.text && ["dialogue","inner","narration","message"].includes(page.kind)) {
        const entry={speaker:page.speaker,text:personal(page.text,baseline.row.pkg.storyInputs,baseline.row.pkg.flags)};
        setHistory(old=>[...old.slice(-99),entry]);
      }
      publish(saved);
      if(options.leave) {
        invalidate();publish(null);setResume(true);setStatus("title");
        setNotice("여기까지 저장했어요. 이어하기를 누르면 사진을 고르는 데서 다시 시작합니다.");
      }
    } finally {
      if(mounted.current) {lock.current=false;setBusy(false);}
    }
  }

  function advance(flags:Record<string,string>={},inputs:Record<string,string>={}) {
    const base=state.current?.row.pkg;
    if(!base || menu || hiddenPhoto || !visible || lock.current || performance.now()-lastAction.current<280) return;
    const keys=Object.keys(flags);
    const placed=page?.id==="hall-explore" && flags.neighbor==="skip";
    let changed={...base,flags:{...base.flags,...flags},storyInputs:{...base.storyInputs,...inputs}};
    if(placed) changed={...changed,flags:{...changed.flags,neighbor:"skip"}};
    for(const key of keys) changed=addSceneFact(changed,key);
    if(page?.id==="skip-child-took") changed=skipOptional(changed,SLOT.child).pkg as Pkg;
    if(page?.id==="skip-childhood") changed=skipOptional(changed,SLOT.youth).pkg as Pkg;
    if(page?.id==="last-phone" && flags.final==="shot") playCue(["shutter","휴대전화 셔터 소리"]);
    const cue=page?.kind==="action" ? eventFor(page) : null;
    if(cue) playCue(cue);
    const next=move(base,changed);
    if(next) void save(next);
  }
  function confirm(result:Confirmed) {
    if(!active || !pkg || !pickPages[id] || stop.signal.aborted) return;
    const {shooterLabel,...flags}=result.flags;
    if(pickPages[id]===SLOT.youth) flags.youthEra=youthEra(active.life.birthDate,result.photo.meta);
    const bound=bindSlot(pkg,{slotId:pickPages[id],photoId:result.photo.id,requestId:result.requestId,
      requestSeq:active.row.revision+1,childIds:result.childIds,sceneId:pkg.progress.sceneId,childCount:pkg.childCount,
      flags,source:result.create?"picker":"vault-reuse",confirmation:result.confirmation});
    if(!bound.ok) {setNotice("사진과 확인한 답을 한 번 더 확인해 주세요.");return;}
    let changed=bound.pkg as Pkg;
    if(shooterLabel) changed={...changed,storyInputs:{...changed.storyInputs,shooterLabel}};
    const next=move(pkg,changed);
    if(next) void save(next,{photo:result});
  }
  function skipPick(elsewhere=false) {
    if(!pkg || !pickPages[id] || id==="homework") return;
    const skipped=skipOptional(pkg,pickPages[id]);
    if(!skipped.ok) return;
    const flags:Record<string,string>=id==="childhood"?{childhood:elsewhere?"elsewhere":"skip"}:{ct:"missing"};
    const next=move(pkg,{...skipped.pkg as Pkg,flags:{...pkg.flags,...flags}});
    if(next) void save(next);
  }

  const elapsed=useRef(0);
  const previousId=useRef("");
  const duration=inEnding?({E1:6000,E2:4800,E3:6000,E4:4300,E5:3650} as Record<string,number>)[id] : seconds[id];
  useEffect(()=>{
    if(previousId.current!==id) {elapsed.current=0;previousId.current=id;}
    if(!duration || blocked || busy || replay!==null) return;
    const started=performance.now();
    const timer=window.setTimeout(()=>advance(),Math.max(310,duration-elapsed.current));
    return ()=>{clearTimeout(timer);elapsed.current+=performance.now()-started;};
  },[id,blocked,busy,replay,refresh]);
  function skipEnding() {
    if(!pkg || !inEnding || !["E1","E2","E3","E4"].includes(id)) return;
    setMenu("");sounder.current?.stop();
    const next=move(pkg,pkg,nextPage(pkg,pkg,true));
    if(next) void save(next);
  }

  async function entry(start:boolean) {
    if(lock.current) return;
    lock.current=true;setBusy(true);setNotice("");
    try {
      if(!start) {
        const loaded=await loadEpisode();
        if(!loaded) {setNotice("이어갈 수 있는 저장이 없어요.");setResume(false);return;}
        setReplay(null);setMenu("");publish(loaded);setStatus("player");setHiddenPhoto(false);return;
      }
      const snapshot=await readProfileSnapshot();
      if(!snapshot.ok || snapshot.value.hold) {setNotice("기기에 저장된 정보를 열 수 없어요.");return;}
      const life=snapshot.value.life;
      if(!life || missingRequiredFields(life).length) {
        setProfile(snapshot.value);setStatus("profile");return;
      }
      await create(life,snapshot.value.epoch);
    } finally {lock.current=false;setBusy(false);}
  }
  async function create(life:unknown,epoch:number) {
    if(!profileDecision(life,today())) {
      setStatus("title");setNotice("지금 조건으로 읽을 수 있는 작품이 없어요.");return;
    }
    const row=newEpisode(life);
    if(!row || row.episode!==FORMAT) return;
    const signal=operations.current.signal;
    const saved=await storeEpisode(row,epoch,{signal});
    if(signal.aborted || !mounted.current) return;
    if(!saved.ok) {setStatus("title");setNotice("정보가 바뀌었거나 저장할 수 없어요. 이 기기의 최신 정보로 다시 시작해 주세요.");return;}
    const loaded=await loadEpisode(row.hash);
    if(!loaded || !mounted.current || signal.aborted) {setNotice("저장한 작품을 열 수 없어요.");return;}
    playedCue.current="";setHistory([]);setReplay(null);setMenu("");publish(loaded);setHiddenPhoto(false);setResume(true);setStatus("player");
    actionEffect("shutter");
  }
  async function completeProfile(life:unknown) {
    if(!profile || lock.current || missingRequiredFields(life).length) return;
    lock.current=true;setBusy(true);
    try {
      const saved=await saveLifeAndRetire(profile.epoch,life,today());
      if(!saved.ok) {
        setNotice("다른 창에서 정보가 변경됐어요. 현재 정보부터 다시 확인해 주세요.");
        setStatus("title");return;
      }
      await create(life,saved.epoch);
    } finally {lock.current=false;setBusy(false);}
  }
  function closePlayer(message="") {
    invalidate();publish(null);setMenu("");setReplay(null);setStatus("title");setNotice(message);
    void loadEpisode().then(value=>setResume(Boolean(value)));
  }
  function openMenu(next:Menu) {
    if(next) {
      setMenu(next);sounder.current?.stop();renewPicker();
      operations.current.abort();
      operations.current=new AbortController();
    } else {
      setMenu("");void verify();
    }
  }
  async function reviewProfile() {
    const snapshot=await readProfileSnapshot();
    if(!snapshot.ok || snapshot.value.hold) {setNotice("기기에 저장된 정보를 열 수 없어요.");return;}
    setProfile(snapshot.value);setStatus("profile");
  }
  useEffect(()=>{
    if(status!=="player") return;
    const escape=(event:KeyboardEvent)=>{if(event.key==="Escape") openMenu(menu?"":"pause");};
    window.addEventListener("keydown",escape);
    return ()=>window.removeEventListener("keydown",escape);
  },[status,menu,stop]);

  async function erase(kind:string) {
    const latest=state.current;
    if(!latest || lock.current) return;
    invalidate();
    lock.current=true;setBusy(true);
    try {
      if(kind==="story") {
        const removed=await deleteStoryFirstPackage(latest.row.hash);
        if(removed.ok) await sweepOrphanDisplays();
        closePlayer(removed.ok?"이 작품의 저장 기록을 지웠어요.":"저장 기록을 지우지 못했어요.");
      } else if(kind==="parents"||kind==="children") {
        const current=normalizeLife(latest.life);
        const removed=await saveLifeAndRetire(latest.epoch,{...current,consent:{...current.consent,[kind]:"withdrawn"}},today());
        closePlayer(removed.ok?"동의를 철회하고 연결된 작품을 닫았어요.":"동의 철회를 저장하지 못했어요.");
      } else {
        const removed=await forgetPhoto(kind);
        closePlayer(removed.ok?"사진과 연결된 작품을 지웠어요.":"사진을 지우지 못했어요.");
      }
    } finally {lock.current=false;setBusy(false);}
  }

  if(status==="profile") return <div className="ep-shell"><OnboardingFlow key={profile?.epoch} initial={profile?.life}
    onComplete={value=>void completeProfile(value)} onBack={()=>setStatus("title")}/>{notice&&<p className="ep-status" role="status">{notice}</p>}</div>;
  if(status!=="player" || !active || !pkg) return <div className="ep-shell ep-title">
    <Plate name="home" className="ep-world"/><div className="ep-vignette"/>
    <div className="ep-title-top"><a href="/">NO WHERE</a></div>
    <section className="ep-title-menu">
      <h1>사진의<br/>반대편</h1>
      {status==="notice" ? <div className="ep-first-notice">
        {!seenIntro() && <><p>NOWHERE의 이야기는 당신이 고른 사진과, 지어낸 하루들로 만들어집니다.</p>
          <p>사진은 이 기기 안에만 두고, 당신이 알려 준 것만 사실로 씁니다.</p></>}
        <button disabled={busy} onClick={()=>{void switchSound(true);try{localStorage.setItem(INTRO,"seen");}catch{/* optional preference */}void entry(true);}}>소리와 함께 시작하기</button>
        <button disabled={busy} onClick={()=>{void switchSound(false);try{localStorage.setItem(INTRO,"seen");}catch{/* optional preference */}void entry(true);}}>소리 없이 시작하기</button>
      </div> : <div className="ep-title-actions">
        <button disabled={busy||!ready} onClick={()=>{setNotice("");setStatus("notice");}}>이야기 시작</button>
        {resume && <button disabled={busy} onClick={()=>void entry(false)}>이어하기</button>}
        {resume && <button disabled={busy} onClick={()=>void reviewProfile()}>생애 정보 확인</button>}
      </div>}
      {notice && <p className="ep-title-status" role="status">{notice}</p>}
    </section>
  </div>;

  const setting=<>{menu && <section role="dialog" aria-modal="true" aria-label="작품 메뉴" className="ep-overlay">
    <header><h2>{menu==="pause"?"잠시 멈춤":menu==="privacy"?"내 사진과 동의":"대화 기록"}</h2><button autoFocus onClick={()=>openMenu("")}>닫기</button></header>
    {menu==="history" && <div className="ep-history">{history.length?history.map((item,i)=><p key={i}>{item.speaker&&<b>{item.speaker}　</b>}{item.text}</p>):<p>이번에 읽은 대사부터 여기에 쌓입니다.</p>}</div>}
    {menu==="pause" && <div className="ep-menu-actions">
      <button onClick={()=>openMenu("")}>계속하기</button>
      <button aria-pressed={sound} onClick={()=>void switchSound(!sound)}>{sound?"소리 끄기":"소리 켜기"}</button>
      <button onClick={()=>openMenu("history")}>대화 기록</button><button onClick={()=>openMenu("privacy")}>내 사진과 동의</button>
      {inEnding && id!=="done" && id!=="E5" && <button onClick={skipEnding}>엔딩 건너뛰기</button>}
      <button onClick={()=>closePlayer()}>타이틀로</button>
    </div>}
    {menu==="privacy" && <div className="ep-menu-actions">
      {[SLOT.home,SLOT.child,SLOT.youth].flatMap((slot,index)=>{
        const photo=photoOf(pkg,slot);
        return photo?[<button key={slot} onClick={()=>void erase(photo)} disabled={busy}>{["숙제 사진","아이가 찍은 사진","어릴 적 사진"][index]} 삭제</button>]:[];
      })}
      {pkg.perspective==="GEN" && <button onClick={()=>void erase("parents")} disabled={busy}>부모 주제 동의 철회</button>}
      <button onClick={()=>void erase("children")} disabled={busy}>자녀 주제 동의 철회</button>
      <button onClick={()=>void erase("story")} disabled={busy}>이 작품의 기록 삭제</button>
      <button onClick={()=>openMenu("pause")}>메뉴로</button>
    </div>}
  </section>}</>;

  if(inEnding) {
    const slots=["slot.credit",SLOT.child,SLOT.youth].filter(slot=>photoOf(pkg,slot));
    const endingSlot=id==="E1"?"slot.credit":id==="E2"?SLOT.child:SLOT.youth;
    return <div className="ep-shell ep-ending" data-page={id} data-paused={blocked}>
      {replay!==null ? <div className="ep-replay" key={replay}>
        {print(media(slots[replay]),"none")}
        <button className="ep-alternative" onClick={()=>setReplay(replay+1<slots.length?replay+1:null)}>{replay+1<slots.length?"다음 사진":"사진 다시 보기 닫기"}</button>
      </div> : id==="E5"||id==="done" ? <Mark>{id==="done" && <div className="ep-actions">
        <button onClick={()=>setReplay(0)}>사진 다시 보기</button><button onClick={()=>closePlayer()}>타이틀로</button>
      </div>}</Mark> : id==="E4" ? <Plate name="kitchen" className="ep-ending-kitchen"/> :
        <div key={id} className={"ep-ending-shot ep-ending-"+id} data-era={id==="E3"?visualsFor(pkg.flags.youthEra).frame:undefined}>
          {media(endingSlot) ? <>{print(media(endingSlot),"none")}<div className="ep-ending-frame"/></> : id==="E2" && <Plate name="child-result"/>}
          {id==="E2" && !photoOf(pkg,SLOT.child) && <p className="ep-ending-voice">웃고 있잖아.</p>}
        </div>}
      <div className="ep-ending-controls"><button onClick={()=>openMenu(menu?"":"pause")}>일시정지</button>
        {["E1","E2","E3","E4"].includes(id)&&<button onClick={skipEnding}>건너뛰기</button>}</div>
      {notice && <p className="ep-status" role="status">{notice}</p>}{setting}
    </div>;
  }
  if(!page) return <div className="ep-shell"><button onClick={()=>closePlayer("장면을 열 수 없어요.")}>타이틀로</button></div>;
  const view=visual(page,active);
  const cast=castOf(active.life,pkg.createdAt);
  const mode=page.kind==="action"?"focus":page.kind==="picker"?"photo":page.kind==="cut"?"cinematic":page.kind;
  return <div className="ep-shell ep-playing" data-page={id} data-scene={page.scene} data-cast={cast.adult} data-age={Math.floor(cast.age/10)*10}>
    <SceneStage {...view} mode={mode}>
      <div className="ep-header"><span>{sceneDates[page.scene]}</span><button type="button" aria-label="작품 메뉴" onClick={()=>openMenu("pause")}>☰</button></div>
      {!menu && (page.kind==="picker" ? <SlotPicker key={id+refresh} active={active} slot={pickPages[id]} childName={childName} signal={stop.signal}
        bind={confirm} skip={skipPick} pause={()=>void save(pauseAtHomework(pkg),{leave:true})} busy={busy} isCurrent={()=>verify()}/>
        : <Choreography key={id+refresh} page={page} active={active} media={media} go={()=>advance()} busy={busy||hiddenPhoto||!visible}
          choose={advance} input={(key,value)=>advance({}, {[key]:value})}/>)}
      {subtitle&&!menu&&<p className="ep-subtitle" role="status">{subtitle}</p>}
      {notice && <p className="ep-status" role="status">{notice}</p>}
      {setting}
    </SceneStage>
  </div>;
}
