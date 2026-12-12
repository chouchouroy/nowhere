import { useState } from "react";
import { DialoguePager, Drawing, Envelope, Gesture, Lens, Orbit, Phone, PhotoZoom, Plate, print } from "./Stage";
import { art } from "./art";
import { personal, type Page } from "./story";
import type { Loaded, Pkg } from "./state";
import { castOf, photoOf, SLOT } from "./state";
import { visualsFor } from "./era";

type Media = (slot:string)=>string|undefined;
const windowOf=(line:number,a:number,b:number)=>a<=line&&line<=b;
function adultArt(active:Loaded) {
  const {adult,age}=castOf(active.life,active.row.pkg.createdAt);
  if(adult==="neutral") return "adult-neutral";
  const band=age<30?"young-":age<40?"":age<50?"middle-":"older-";
  return "adult-"+band+adult;
}
export const sceneDates:Record<string,string>= {
  S1:"수요일 밤 11:42",S2:"목요일 오후 4:10",S3:"목요일 저녁 7:40",S4:"목요일 밤 10:50",
  S5A:"금요일 오전 7:30",S5B:"금요일 오전 8:45",S6:"금요일 오전 8:55",S7:"금요일 오후 3:40",
  S8:"금요일 밤 9:40","S8-G":"금요일 밤","S8-E":"금요일 밤","S8-N":"금요일 밤",S9:"토요일 오전 8:20",
};
export const seconds:Record<string,number> = {
  "timer-1":800,"timer-2":750,"timer-3":1100,"timer-4":1500,pickup:1250,morning:1000,late:1100,
  "timer-again":1200,"memory-shutter":530,reflection:1050,"camera-front":1150,"family-shutter":700,
  "quiet-paper":2000,"quiet-call":3000,"back-to-adult":720,"quiet-childhood":3000,pair:1350,kitchen:1000,"quiet-kitchen":3000,
};
export const eventFor = (p:Page)=> ({
  zip:["paper","가방 지퍼 소리"],unfold:["paper","도화지 펴는 소리"],door:["bell","문 종소리"],"timer-1":["timer","셀프타이머 소리"],
  "timer-again":["timer","셀프타이머 소리"],"timer-3":["studio-shutter","카메라 셔터 소리"],send:["message","메신저 알림"],
  "focus-studio":["clock","벽시계 소리"],"shutter-maker":["studio-shutter","카메라 셔터 소리"],"shutter-still":["studio-shutter","카메라 셔터 소리"],
  "shutter-second":["studio-shutter","카메라 셔터 소리"],"shutter-name":["studio-shutter","카메라 셔터 소리"],"shutter-sound":["studio-shutter","카메라 셔터 소리"],
  "script-379":["printer","인화기가 예열되는 소리"],"script-554":["printer","사진 인화 소리"],
  pickup:["park","바깥에서 들리는 아이들 소리"],envelope:["paper","봉투 여는 소리"],print:["paper","인화지 꺼내는 소리"],
  "memory-shutter":["shutter","휴대전화 셔터 소리"],morning:["alarm","알람 소리"],late:["alarm","알람 소리"],
  "camera-front":["clock","벽시계 소리"],"family-shutter":["studio-shutter","카메라 셔터 소리"],"script-932":["printer","인화기 소리"],
  "hall-explore":["bell","문 열리는 소리"],lift:["paper","색종이 들리는 소리"],"drop-paper":["paper","종이 내려앉는 소리"],
  "child-shutter":["shutter","휴대전화 셔터 소리"],
  kitchen:["kitchen","프라이팬에 달걀 떨어지는 소리"],"lower-after-shot":["shutter","휴대전화 셔터 소리"],
} as Record<string,[string,string]>)[p.id];

export function ambience(page:Page|undefined) {
  if(!page) return "";
  const {line,scene}=page;
  if(scene==="S2") return windowOf(line,494,546)?"":"studio";
  if(scene==="S3") return "home";
  if(scene==="S4") return line>=680?"":"home";
  if(scene==="S5A"||scene==="S5B") return windowOf(line,890,926)?"":"studio";
  if(scene==="S6") return "hall";
  if(scene==="S7") return windowOf(line,1098,1167)?"":"hall";
  if(scene==="S8-G"||scene==="S9") return "";
  return "home";
}

export function visual(page:Page,active:Loaded) {
  const {line,scene,id,kind,speaker}=page;
  const {pkg}=active.row;
  const {kid}=castOf(active.life,pkg.createdAt);
  const child="kid-"+kid;
  const grown=adultArt(active);
  let bg="home",cast:string|undefined;
  if(scene==="S2") {
    bg=line<=311?"shop-front":"studio";
    if(/^timer-[1-4]$/.test(id)) bg=id;
    if(id==="timer-again") bg="timer-2";
    if(line>322 && !windowOf(line,435,448) && !["messages","album-middle","album-last","shop-pictures","timer-again"].includes(id)
      && !windowOf(line,413,425)) cast=windowOf(line,507,553)?"moon-smile":"moon";
  } else if(scene==="S3") {bg=id==="pickup"?"pickup":"table";if(line>=596 && line<645) cast=child;}
  else if(scene==="S4") {
    const {adult}=castOf(active.life,pkg.createdAt);
    bg=line>=730&&line<771 ? (pkg.flags.place==="in"?"room-back":pkg.flags.hw==="byMe"?"phone-back-"+adult:"park-back") : "table";
  }
  else if(scene==="S5A" || scene==="S5B") {
    bg=id==="morning"||id==="late"?"home":windowOf(line,890,912)&&scene==="S5A"?"camera":scene==="S5B"&&line<959?"shop-front":"studio-morning";
    if(line>821 && !windowOf(line,844,858) && !windowOf(line,890,907) && !["frame","late-frame"].includes(id)) cast=line>=880?"moon-smile":"moon";
  } else if(scene==="S6") {bg="school";if(speaker==="선생님" || line<=1007) cast="teacher";}
  else if(scene==="S7") {
    bg=id==="hand-phone"?"phone-handoff":"hall";
    if(windowOf(line,1132,1150)) cast=grown;
    else if(windowOf(line,1038,1063)) cast="jiho";
    else if(line>=1088 && (!windowOf(line,1098,1121))) cast=child;
  } else if(scene.startsWith("S8")) {
    const era=visualsFor(pkg.flags.youthEra);
    bg=id==="childhood-reverse"||windowOf(line,1280,1308)?era.views[2]:line<=1188?"sleep":"home";
    if(windowOf(line,1301,1302) && pkg.flags.face2==="imagine") {
      bg=era.views[1];
      cast="adult-neutral";
    }
  }
  else if(scene==="S9") {bg=windowOf(line,1410,1421)?"egg-view":"kitchen";if(line>=1423) cast=child;}
  if(["action","explore","picker","input","cut"].includes(kind) && !["focus-studio","child-shutter","family-shutter","camera-front","quiet-kitchen"].includes(id)) cast=undefined;
  return {background:bg,cast};
}

type Props = {
  page:Page; active:Loaded; media:Media; go:()=>void; busy:boolean;
  choose:(flags:Record<string,string>)=>void; input:(key:string,value:string)=>void;
};
const labels:Record<string,string> = {
  zip:"가방 열기",unfold:"도화지 펴기",door:"문 열기",send:"사진 보내기",messages:"메시지 열기",wall:"사진 벽 둘러보기",
  "focus-studio":"초점 맞추기","focus-memory":"초점 맞추기",envelope:"봉투 열기",print:"사진 꺼내기","flip-print":"사진 뒤집기",
  peek:"살짝 들기",frame:"액자 보기","late-frame":"액자 보기",reply:"답장 열기","late-reply":"답장 열기",submit:"봉투에서 사진 꺼내기",
  "single-print":"사진 건네기",exhibition:"우리 그림 보기",lift:"색종이 들기","drop-paper":"색종이 놓기",
  "hand-phone":"휴대전화 건네기","child-shutter":"찍기","lower-camera":"그려 보기","lower-phone":"휴대전화 내리기",
  "lower-after-shot":"휴대전화 내리기",portrait:"찍힌 사진 보기",
};
function MoonPortrait({pkg}:{pkg:Pkg}) {
  return <div className={"ep-moon-portrait ep-moon-"+pkg.flags.trick}><Plate name="moon-smile"/></div>;
}
export function PhotoInFrame({media,slot,derivative}:{media:Media;slot:string;derivative?:string}) {
  return <div className="ep-print-large">{print(media(slot),derivative)}</div>;
}

export function Choreography({page,active,media,go,busy,choose,input}:Props) {
  const [panel,setPanel]=useState("");
  const [text,setText]=useState("");
  const [read,setRead]=useState(false);
  const {pkg}=active.row;
  const f=pkg.flags,data=pkg.storyInputs;
  const {id,line,kind}=page;
  const phr=(copy:string)=>personal(copy,data,f);
  const home=media(SLOT.home);
  const recent=media("slot.memory") ?? home;
  const childName=data.childName||"아이";
  const sheet=(flap=0)=> <Drawing flap={flap} role={data.role} name={data.childName}/>;
  const say=(extra?:React.ReactNode)=><DialoguePager page={page} text={phr(page.text)} speaker={page.speaker==="아이"?childName:page.speaker==="지은(메시지)"?"지은":page.speaker??""}
    go={go} blocked={busy}>{extra}</DialoguePager>;
  const gesture=(direction:Parameters<typeof Gesture>[0]["direction"],render:Parameters<typeof Gesture>[0]["render"],label=labels[id]??phr(page.text))=>
    <Gesture id={id} label={label} direction={direction} render={render} onDone={go}/>;

  if(id==="child-name"||id==="role"||id==="back-line") {
    const key=id==="role"?"role":id==="child-name"?"childName":"backLine";
    return <div className="ep-centered ep-input-scene">
      {id==="back-line"?<div className="ep-paper ep-back-writing">{data.childName||"햇살반"}</div>:sheet()}
      <form onSubmit={event=>{event.preventDefault();input(key,text.trim()||(id==="role"?data.role||"보호자":""));}}>
        <label htmlFor="ep-story-input">{page.text}</label>
        {id==="role" && <div className="ep-actions">{["아빠","엄마","보호자"].map(label=><button type="button" key={label} onClick={()=>input(key,label)}>{label}</button>)}</div>}
        <input id="ep-story-input" value={text} onChange={event=>setText(event.target.value)} maxLength={id==="back-line"?40:16}
          placeholder={id==="role" ? "다르게 불러요" : id==="child-name" ? "별명도 괜찮아요" : "40자까지"}/>
        <button type="submit" disabled={busy}>{text?"적고 계속":id==="child-name"?"이름 없이 계속":id==="back-line"?"이름만 두기":"계속"}</button>
      </form>
    </div>;
  }
  if(id==="drawing") {
    const clues:Record<string,string>={sun:"해는 선글라스를 썼다. 이 그림에서 제일 멋을 부린 건 해다.",
      child:childName+"다. 입이 얼굴의 반이다. 웃는 건지 소리를 지르는 건지 모르겠다. 둘 다일 것이다.",
      paper:"풀을 위쪽에만 칠했는지 아래 끝이 들떠 있었다. 밑에 뭔가 그려져 있는 것 같은데, 스탠드 불빛으로는 보이지 않았다.",
      other:"숟가락, 우산. 누가 누군지 맞혀 보려다 그만두었다. 다들 웃고 있으니 됐다."};
    return <div className="ep-centered ep-explore"><Drawing interactive role={data.role} name={data.childName} onDiscover={part=>setPanel(clues[part])}/>
      <p aria-live="polite">{panel}</p><button onClick={go} disabled={busy}>그림 내려놓기</button></div>;
  }
  if(id==="notice"||id==="door-notices") return <div className="ep-centered ep-notice"><article className="ep-paper">
    {page.text.split("\n").map((value,index)=>value?<p key={index}>{value}</p>:<br key={index}/>)}</article><button onClick={go} disabled={busy}>계속</button></div>;
  if(id==="zip") return gesture("right",t=><div className="ep-backpack"><div className="ep-zip"><span style={{left:(8+t*80)+"%"}}>▰</span></div><div className="ep-bag-pocket"/></div>);
  if(id==="unfold") return gesture("tap",()=>sheet());
  if(id==="door") return gesture("left",t=><div className="ep-door" style={{transform:"rotateY("+(-t*45)+"deg)"}}><span>봄날사진관</span><i/></div>);
  if(id==="send") return gesture("tap",()=> <Phone><span className="ep-chat-header">봄날사진관</span>{print(home,"phoneScreen")}<span className="ep-send">보내기</span></Phone>);
  if(id==="messages"||id==="reply"||id==="late-reply") return gesture("tap",()=> <Phone cracked>
    <span className="ep-chat-header">지은</span>{id==="messages"?<div className="ep-message-bubble">아빠 가게 사진 또 왔네ㅋㅋ</div>:<MoonPortrait pkg={pkg}/>}</Phone>);
  if(id==="shop-pictures"||id==="album-middle"||id==="album-last"||kind==="message") {
    return <div className="ep-centered ep-chat-page"><Phone cracked>
      <h2 className="ep-chat-header">지은</h2>
      {id==="shop-pictures" && <div className="ep-chat-collage">{["shop-front","studio","timer-4"].map(name=><Plate name={name} key={name}/>)}</div>}
      {id==="album-middle" && <div className="ep-album">{["yard-front","park-front","yard-side"].map(name=><Plate name={name} key={name}/>)}</div>}
      {id==="album-last" && <div className="ep-album ep-album-last"><div/><p>찍은 사람</p></div>}
      {kind==="message" && <div className="ep-message-bubble" aria-live="polite">{phr(page.text)}</div>}
      <button onClick={()=>{setRead(true);go();}} disabled={busy||read}>다음 메시지</button>
    </Phone></div>;
  }
  if(id==="wall") return <div className="ep-centered ep-explore"><div className="ep-wall-grid">
    {["wedding","camera","timer-4","studio"].map((name,i)=><button key={name} onClick={()=>setPanel(name)} aria-label={["결혼사진 액자","카메라","빈 의자","사진관 액자"][i]}><Plate name={name}/></button>)}
    </div>{panel && <div className="ep-examined"><Plate name={panel}/></div>}<button onClick={go} disabled={busy}>이 사진이다</button></div>;
  if(id==="glass-found"||id==="glass-missed") return gesture("tap",()=> <div className="ep-wall-detail"><Plate name="wedding"/><span className="ep-window-reflection"/></div>,"유리창 들여다보기");
  if(id==="focus-studio"||id==="focus-memory") return gesture("hold",progress=><Lens blur={6-progress*6}>
    {id==="focus-studio"?<Plate name="moon"/>:print(recent,"grade")}</Lens>);
  if(id.startsWith("shutter-")) return gesture("tap",()=> <Lens><Plate name={id==="shutter-still"?"moon":"moon-smile"}/><i className="ep-real-shutter"/></Lens>,"셔터 누르기");
  if(id==="portrait"||id==="frame"||id==="late-frame") return gesture("tap",()=> <div className="ep-wall-detail"><MoonPortrait pkg={pkg}/></div>);
  if(line===874||line===877) return <div className="ep-centered ep-explore"><div className="ep-wall-detail"><MoonPortrait pkg={pkg}/><span className="ep-credit-paper">{phr(page.text)}</span></div><button onClick={go} disabled={busy}>계속</button></div>;
  if(id==="envelope"||id==="print") return gesture("up",t=><Envelope open={id==="print"} progress={t} url={home}/>);
  if(id==="zoom") return <PhotoZoom url={recent} next={go}/>;
  if(id==="reverse"||id==="return"||id==="childhood-reverse"||id==="childhood-return") {
    const youth=id.startsWith("childhood");
    const adult=castOf(active.life,pkg.createdAt).adult;
    const opposite=f.hw==="byMe"||f.shooter==="self" ? "phone-back-"+adult : "park-back";
    const era=visualsFor(f.youthEra);
    return <Orbit id={id} url={youth?media(SLOT.youth):recent} photos={youth?era.views:f.place==="in"?["room-front","room-side","room-back"]:["park-front","park-side",opposite]}
      reverse={id.endsWith("return")} youth={youth} filter={youth?(era.frame==="film"?"sepia":era.frame==="compact"?"mono":"none"):"grade"} onDone={go}/>;
  }
  if(id==="flip-print") return gesture("left",t=><div className="ep-flipping" style={{transform:"rotateY("+t*170+"deg)"}}>{print(recent)}</div>);
  if(id==="submit"||id==="single-print") return gesture("up",t=><div className="ep-print-pass" style={{translate:"0 "+(-t*125)+"px"}}>{print(home)}</div>);
  if(id==="hall-explore") return <div className="ep-centered ep-explore"><div className="ep-display-wall">
    <button onClick={()=>choose({neighbor:"seen"})} disabled={busy}>지호의 그림<Plate name="drawing"/></button>
    <button onClick={()=>choose({neighbor:"skip"})} disabled={busy}>{childName}의 그림<Plate name="drawing"/></button>
  </div><button onClick={()=>choose({neighbor:"seen"})} disabled={busy}>지호의 그림 보기</button><button onClick={()=>choose({neighbor:"skip"})} disabled={busy}>우리 그림 보기</button></div>;
  if(id==="exhibition") return gesture("tap",()=> <div className="ep-exhibition">{sheet()}
    {f.hang==="shaky"?<Plate name="family-print"/>:print(media("slot.exhibit")??home)}</div>);
  if(id==="lift"||id==="drop-paper"||id==="peek") return gesture(id==="drop-paper"?"down":"up",t=>sheet(id==="drop-paper"?1-t:id==="peek"?t*.18:t));
  if(id==="lower-camera") return gesture("down",t=><div className="ep-imagined-face">
    <Plate name="adult-neutral"/>
    <div className="ep-camera-mask" style={{translate:"0 "+(t*30)+"vh"}}><Plate name={visualsFor(f.youthEra).views[2]}/></div>
  </div>);
  if(id==="hand-phone"||id==="lower-phone"||id==="lower-after-shot") return gesture("down",t=><div className="ep-phone-lowering" style={{translate:"0 "+(t*48)+"vh"}}>
    <Phone>{id==="hand-phone"?<Plate name="phone-handoff"/>:<Plate name="egg-view"/>}</Phone></div>);
  if(id==="child-shutter") return gesture("tap",()=> <Lens><Plate name={adultArt(active)} className="ep-avatar-frame"/><i className="ep-real-shutter"/></Lens>);
  if(kind==="cut") return <>
    {id==="quiet-paper" && <div className="ep-centered">{sheet(1)}</div>}
    {id==="memory-shutter" && <div className="ep-flash">{print(recent,"viewfinder")}</div>}
    {id==="family-shutter" && <div className="ep-flash"><Plate name="family-print"/></div>}
    {id==="reflection" && <div className="ep-centered"><Phone><div className="ep-dark-reflection"><Plate name={adultArt(active)}/></div></Phone></div>}
    {id==="pair" && <div className="ep-centered"><div className="ep-pair">{print(home)}{print(media(SLOT.youth),"none")}</div></div>}
    <button className="ep-cut-next" onClick={go} disabled={busy} aria-label="다음 장면">⌄</button>
  </>;
  if(kind==="choice") {
    if(id==="last-phone") return <div className="ep-last-phone">
      <Gesture id="last-view" label="휴대전화 내리기" direction="down" onDone={()=>choose({final:"lowered"})}
        render={t=><div style={{translate:"0 "+(t*50)+"vh"}}><Lens><Plate name="egg-view"/></Lens></div>}/>
      <button className="ep-real-shutter" aria-label="찍기" onClick={()=>choose({final:"shot"})}/>
    </div>;
    if(line===988) return <div className="ep-centered ep-explore">
      <h2>{page.text}</h2><div className="ep-submit-choices">
        <Gesture id="hang-shaky" label="오늘 아침 흔들린 사진" direction="up" onDone={()=>choose({hang:"shaky"})} render={t=><div style={{translate:"0 "+(-t*95)+"px"}}><Plate name="family-print"/></div>}/>
        <Gesture id="hang-real" label="그날 사진" direction="up" onDone={()=>choose({hang:"real"})} render={t=><div style={{translate:"0 "+(-t*95)+"px"}}>{print(home)}</div>}/>
      </div></div>;
    return say(<div className="ep-choices">{page.options?.map((option,i)=><button key={i} data-choice={Object.values(option.flags)[0]}
      disabled={busy} onClick={()=>choose(option.flags)}>{phr(option.text)}</button>)}</div>);
  }
  if(kind==="action") return gesture("tap",()=> <div className="ep-action-object"><Plate name="drawing"/></div>);
  if(kind==="slot-skip") return <button className="ep-cut-next" onClick={go}>계속</button>;
  if(kind==="document") return <div className="ep-centered ep-notice">
    <article className="ep-paper ep-back-writing">{phr(page.text==="\u007B\u007B아이\u007D\u007D" && !data.childName?"햇살반":page.text)}</article><button onClick={go}>계속</button></div>;
  const inset=line>=347&&line<378&&page.scene==="S2" ? <div className="ep-inset ep-monitor">{print(home,"monitor")}</div>
    : line>=605&&line<=639 ? <div className="ep-inset">{print(media("slot.print")??home)}</div>
    : page.scene==="S4"&&line<730 ? <div className="ep-inset">{print(recent,line>=679&&line<716?"focus":"printFrame")}</div>
    : line>=1080&&line<=1090 ? <div className="ep-inset ep-exhibition">{sheet()}{f.hang==="shaky"?<Plate name="family-print"/>:print(media("slot.exhibit")??home)}</div>
    : line>=1100&&line<1121 ? <div className="ep-inset ep-flap-inset">{sheet(1)}</div>
    : windowOf(line,1163,1170) || windowOf(line,1183,1188) ? <div className="ep-inset ep-result"><Plate name="child-result"/></div>
    : windowOf(line,1216,1227) && photoOf(pkg,SLOT.child) ? <div className="ep-inset">{print(media(SLOT.child),"phoneScreen")}</div>
    : null;
  return <>{inset}{say()}</>;
}
