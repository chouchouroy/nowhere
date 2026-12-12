import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { PhotoSlotView } from "../scene/PhotoSlotView";
import { art } from "./art";
import type { Page } from "./story";

export function Plate({ name, className="" }: {name:string;className?:string}) {
  return <img className={"ep-plate "+className} src={art[name]} alt="" draggable={false}/>;
}

export function SceneStage({background,cast,mode,children}:{background:string;cast?:string;mode:string;children:ReactNode}) {
  return <main className="ep-stage" data-mode={mode}>
    <Plate name={background} className="ep-world" />
    {cast && <Plate key={cast} name={cast} className="ep-cast" />}
    <div className="ep-vignette"/>
    {children}
  </main>;
}

export function DialoguePager({page,text,speaker,go,blocked,children}:{page:Page;text:string;speaker:string;go:()=>void;blocked:boolean;children?:ReactNode}) {
  const next=useRef<HTMLButtonElement>(null);
  useEffect(()=>{next.current?.focus({preventScroll:true});},[page.id]);
  return <div className={"ep-dialogue ep-"+page.kind}>
    {speaker && <div className="ep-speaker">{speaker}</div>}
    {text && <p aria-live="polite">{text}</p>}
    {children ?? <button ref={next} className="ep-next" onClick={go} disabled={blocked} aria-label="다음 대사"><span aria-hidden="true">⌄</span></button>}
  </div>;
}

export function Mark({children}:{children:ReactNode}) {
  return <div className="ep-ending-mark" aria-live="polite"><div className="ep-final-mark">NO WHERE</div>
    <p>사진에 남지 않은 시간.</p>{children}</div>;
}

type Direction="up"|"down"|"left"|"right"|"hold"|"tap";
const learned=new Set<string>();
function Hint({action,direction,using}:{action:string;direction:Direction;using:boolean}) {
  const [visible,setVisible]=useState(false);
  useEffect(()=>{
    if(using || learned.has(action)) {setVisible(false);return;}
    const timer=window.setTimeout(()=>setVisible(true),3200);
    const end=window.setTimeout(()=>setVisible(false),6500);
    return ()=>{clearTimeout(timer);clearTimeout(end);};
  },[action,using]);
  if(!visible || using) return null;
  return <span aria-hidden="true" className={"ep-hand ep-hand-"+direction}>
    <svg viewBox="0 0 32 32" width="27" height="27"><path d="M11 18V8a2 2 0 0 1 4 0v8-2a2 2 0 0 1 4 0v2a2 2 0 0 1 4 0v2a2 2 0 0 1 4 0v4c0 4-3 7-7 7h-3c-3 0-5-2-7-4l-5-6c-1-2 1-3 3-2l3 3" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round"/></svg>
  </span>;
}

export function Gesture({id,label,direction,onDone,render,wide=false}:{id:string;label:string;direction:Direction;onDone:()=>void;render:(progress:number)=>ReactNode;wide?:boolean}) {
  const [progress,setProgress]=useState(0);
  const [using,setUsing]=useState(false);
  const amount=useRef(0);
  const origin=useRef<{x:number;y:number;id:number}|null>(null);
  const animation=useRef(0);
  const recover=useRef(0);
  const done=useRef(false);
  const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
  const callback=useRef(onDone);
  callback.current=onDone;
  useEffect(()=>()=>{cancelAnimationFrame(animation.current);clearTimeout(recover.current);},[]);
  const update=(next:number)=>{amount.current=next;setProgress(next);};
  function finish() {
    if(done.current) return;
    done.current=true;
    learned.add(id.replace("childhood-",""));
    cancelAnimationFrame(animation.current);
    setUsing(true);
    update(1);
    callback.current();
    recover.current=window.setTimeout(()=>{done.current=false;setUsing(false);update(0);},680);
  }
  function down(event:PointerEvent<HTMLDivElement>) {
    if(event.button!==0 || done.current || origin.current) return;
    if(reduced || direction==="tap") return;
    origin.current={id:event.pointerId,x:event.clientX,y:event.clientY};
    event.currentTarget.setPointerCapture(event.pointerId);
    setUsing(true);
    if(direction!=="hold") return;
    const initial=amount.current;
    const start=performance.now();
    const tick=(now:number)=>{
      update(Math.min(1,initial+(now-start)/850));
      if(amount.current===1) finish();
      else animation.current=requestAnimationFrame(tick);
    };
    animation.current=requestAnimationFrame(tick);
  }
  function move(event:PointerEvent<HTMLDivElement>) {
    if(origin.current?.id!==event.pointerId || direction==="hold" || done.current) return;
    const dx=event.clientX-origin.current.x;
    const dy=event.clientY-origin.current.y;
    const distance=direction==="left"?-dx:direction==="right"?dx:direction==="up"?-dy:dy;
    const width=event.currentTarget.clientWidth;
    update(Math.max(0,Math.min(1,distance/(wide?Math.min(205,width*.56):115))));
  }
  function end(event:PointerEvent<HTMLDivElement>) {
    if(origin.current?.id!==event.pointerId) return;
    origin.current=null;
    cancelAnimationFrame(animation.current);
    if(done.current) return;
    if(event.type!=="pointercancel" && direction!=="hold" && amount.current>.70) {finish();return;}
    if(direction!=="hold") update(0);
    setUsing(false);
  }
  return <div className={"ep-gesture "+(wide?"ep-gesture-wide":"")}>
    <div className="ep-touch-surface" data-gesture={direction} onPointerDown={down} onPointerMove={move}
      onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end} onClick={direction==="tap"||reduced?finish:undefined}>
      {render(progress)}
      <Hint action={id.replace("childhood-","")} direction={direction} using={using}/>
    </div>
    <button className="ep-alternative" onClick={finish}>{label}</button>
  </div>;
}

export function Drawing({flap=0, interactive=false,name,role,onDiscover}:{flap?:number;interactive?:boolean;name?:string;role?:string;onDiscover?:(part:string)=>void}) {
  return <div className="ep-drawing">
    <img src={art.drawing} alt="크레파스로 그린 가족 그림" draggable={false}/>
    <span className="ep-drawing-name">{name}</span>
    <span className="ep-drawing-role">{role}</span>
    <span className="ep-camera-paper" style={{transform:"perspective(260px) rotateX("+(-flap*125)+"deg)"}}/>
    {interactive && <>
      <button className="ep-object ep-sun" aria-label="해 살펴보기" onClick={()=>onDiscover?.("sun")}/>
      <button className="ep-object ep-child" aria-label="가운데 아이 살펴보기" onClick={()=>onDiscover?.("child")}/>
      <button className="ep-object ep-camera-hit" aria-label="카메라 색종이 살펴보기" onClick={()=>onDiscover?.("paper")}/>
      <button className="ep-object ep-items" aria-label="손에 든 물건 살펴보기" onClick={()=>onDiscover?.("other")}/>
    </>}
  </div>;
}

export function Phone({children,cracked=false,className=""}:{children:ReactNode;cracked?:boolean;className?:string}) {
  return <div className={"ep-phone "+className+(cracked?" ep-cracked":"")}><div className="ep-phone-glass">{children}</div></div>;
}
export function Lens({children,blur=0}:{children?:ReactNode;blur?:number}) {
  return <div className="ep-lens" style={{"--lens-blur":blur+"px"} as CSSProperties}>
    <div className="ep-lens-image">{children}</div><i/><i/><i/><i/><span className="ep-focus-mark"/>
  </div>;
}
export function print(url:string|undefined,derivative="printFrame") {
  return url && <PhotoSlotView photoUrl={url} derivative={derivative}/>;
}
export function Orbit({id,url,photos,reverse,onDone,youth=false,filter="grade"}:{id:string;url?:string;photos:readonly string[];reverse:boolean;onDone:()=>void;youth?:boolean;filter?:string}) {
  return <Gesture id={id} direction={reverse?"right":"left"} label={reverse?"사진으로 돌아가기":"반대편 보기"} onDone={onDone} wide
    render={motion=>{
      const position=(reverse?1-motion:motion)*3;
      return <div className="ep-orbit" data-orbit={position.toFixed(2)}>
        {photos.map((shot,index)=>{
          const offset=(index+1-position)*80;
          return <div key={shot+index} className="ep-orbit-pane" style={{transform:"translateX("+offset+"%) scale("+(1+Math.min(.12,Math.abs(offset)*.001))+")"}}>
            <Plate name={shot}/>
          </div>;
        })}
        {url && <div className={"ep-orbit-pane ep-orbit-photo "+(youth?"ep-orbit-youth":"")} style={{transform:"translateX("+(-position*94)+"%) rotateY("+(position*-15)+"deg)"}}>
          {print(url,filter)}
        </div>}
      </div>;
    }}/>;
}

export function Envelope({progress,open,url}:{progress:number;open:boolean;url?:string}) {
  return <div className="ep-envelope">
    <div className="ep-envelope-inner"/>
    {open && <div className="ep-envelope-print" style={{transform:"translateY("+(-12-progress*88)+"%)"}}>{print(url)}</div>}
    <div className="ep-envelope-pocket"/><div className="ep-envelope-fold" style={{transform:"rotateX("+((open?1:progress)*-168)+"deg)"}}/>
    <span className="ep-envelope-stamp">봄날사진관</span><span className="ep-envelope-note">7:30</span>
  </div>;
}

export function PhotoZoom({url,next}:{url?:string;next:()=>void}) {
  const [zoom,setZoom]=useState(1);
  const [pos,setPos]=useState({x:0,y:0});
  const active=useRef(new Map<number,{x:number;y:number}>());
  return <div className="ep-zoom">
    <div className="ep-zoom-photo" onDoubleClick={()=>{setZoom(z=>z===1?2:1);setPos({x:0,y:0});}}
      onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);active.current.set(e.pointerId,{x:e.clientX,y:e.clientY});}}
      onPointerMove={e=>{
        const prior=active.current.get(e.pointerId);
        if(!prior) return;
        const other=[...active.current].find(([id])=>id!==e.pointerId)?.[1];
        active.current.set(e.pointerId,{x:e.clientX,y:e.clientY});
        if(other) {
          const before=Math.hypot(prior.x-other.x,prior.y-other.y);
          const after=Math.hypot(e.clientX-other.x,e.clientY-other.y);
          setZoom(z=>Math.max(1,Math.min(3,z+(after-before)/120)));
        } else if(zoom>1) setPos(p=>({x:Math.max(-120,Math.min(120,p.x+e.clientX-prior.x)),y:Math.max(-150,Math.min(150,p.y+e.clientY-prior.y))}));
      }}
      onLostPointerCapture={e=>active.current.delete(e.pointerId)}>
      <div style={{transform:"translate("+pos.x+"px,"+pos.y+"px) scale("+zoom+")"}}>{print(url)}</div>
    </div>
    <div className="ep-actions"><button onClick={()=>{setZoom(z=>z===1?2:1);setPos({x:0,y:0});}}>{zoom===1?"확대":"전체 보기"}</button><button onClick={next}>계속</button></div>
  </div>;
}
