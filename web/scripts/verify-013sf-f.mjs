import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { createServer } from "vite";

const port = Number(process.env.NOWHERE_013SF_TEST_PORT ?? 5183);
const url = process.env.NOWHERE_TEST_URL ?? "http://127.0.0.1:"+port;
const root = new URL("/playtest/013sf/", url).href;
const out = name => fileURLToPath(new URL("../evidence/013sf-f/"+name,import.meta.url));
const chrome = process.env.NOWHERE_CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
mkdirSync(out(""),{recursive:true});
const report={paths:[],screens:[],network:[],errors:[],checks:[]};
const server=process.env.NOWHERE_TEST_URL ? null : await createServer({
  root:fileURLToPath(new URL("../",import.meta.url)),
  server:{port,strictPort:true,hmr:false},
});
await server?.listen();
const browser=await chromium.launch({executablePath:chrome,headless:true,args:["--no-proxy-server"]});
const selected=process.argv.slice(2);
const fixture=(parents,count)=>({
  id:"synth-"+parents,birthDate:"1988-04-12",profileSchema:2,presentation:"feminine",parents:"present",siblings:"none",
  marriage:{status:"never"},romance:{current:"no",past:"unknown"},
  children:{state:"provided",count,twinRelation:count>1?"no":"unanswered",
    people:Array.from({length:count},(_,i)=>({id:"synth-child-"+i,focus:i===count-1,ageBand:"preschool",presentation:i%2===1?"feminine":"masculine"}))},
  consent:{parents,partner:"refused",children:"granted",separation:"refused"},
});
const status=page=>page.locator(".ep-shell").getAttribute("data-page");
const waitPage=(page,id)=>page.locator('.ep-shell[data-page="'+id+'"]').waitFor({timeout:8000});
const step=(page,id)=>page.locator('[data-choice="'+id+'"]');
async function capture(page,name) {
  await page.screenshot({path:out(name+".jpg"),quality:86,animations:"disabled"});
  report.screens.push(name);
}
async function createPhotos(page) {
  const bytes=await page.evaluate(async()=>{
    return Promise.all([[960,640,"#cc8160","SATURDAY"],[600,900,"#587b9e","CHILD CAMERA"],[760,760,"#887c53","EARLY YEARS"]].map(async ([width,height,color,label],index)=>{
      const canvas=document.createElement("canvas");canvas.width=width;canvas.height=height;
      const ctx=canvas.getContext("2d");ctx.fillStyle=color;ctx.fillRect(0,0,width,height);
      ctx.fillStyle="#f1e4bf";ctx.beginPath();ctx.arc(width*.25,height*.27,70+index*18,0,Math.PI*2);ctx.fill();
      ctx.fillStyle="#253e43";ctx.fillRect(width*.54,height*.48,width*.23,height*.26);
      ctx.fillStyle="#f7ebd2";ctx.font="28px Arial";ctx.fillText("SYNTHETIC / "+label,30,height-42);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",.91));
      return [...new Uint8Array(await blob.arrayBuffer())];
    }));
  });
  return bytes.map((data,i)=>({name:"synth-"+i+".jpg",mimeType:"image/jpeg",buffer:Buffer.from(data)}));
}
async function pick(page,payload) {
  const event=page.waitForEvent("filechooser");
  await page.getByRole("button",{name:"사진첩 열기",exact:true}).click();
  const picker=await event;
  await picker.setFiles(payload);
}
async function choose(page,value) {
  await page.locator('[data-value="'+value+'"]').click();
}
async function clickAfter(page,id,action) {
  await page.waitForTimeout(305);
  await action();
  await page.waitForFunction(previous=>document.querySelector(".ep-shell")?.getAttribute("data-page")!==previous,id,{timeout:7000}).catch(async error=>{
    throw new Error(id+": "+(await page.locator(".ep-status").allTextContents()).join(" "),{cause:error});
  });
}
async function swipe(page,axis,sign,midpoint) {
  const area=await page.locator(".ep-touch-surface").first().boundingBox();
  const x=area.x+area.width*.55,y=area.y+area.height*.55;
  await page.mouse.move(x,y);
  await page.mouse.down();
  if(midpoint) {
    await page.mouse.move(x+(axis==="x"?sign*89:0),y+(axis==="y"?sign*85:0),{steps:6});
    await midpoint();
  }
  await page.mouse.move(x+(axis==="x"?sign*158:0),y+(axis==="y"?sign*138:0),{steps:12});
  await page.mouse.up();
}
async function uiOnboarding(page) {
  const next=()=>page.locator(".sf-primary").click();
  const choice=async id=>{await step(page,id).click();await next();};
  await next();
  await page.locator('input[type="date"]').fill("1988-04-12");
  await next();
  for(const value of ["feminine","never","no","unknown","present","none","provided","1","preschool","masculine","refused","refused","granted","refused"]) await choice(value);
  await next();
}
async function exercise(label,parents,count,viewport,{photos=true,ui=false,variant="byMe",shooter="other",late=false}={}) {
  const context=await browser.newContext({viewport});
  const page=await context.newPage();
  const cues=new Set();
  page.on("pageerror",error=>report.errors.push(String(error.message)));
  page.on("request",request=>{
    if(request.url().startsWith(url) && /\.wav(?:\?|$)/.test(request.url())) cues.add(new URL(request.url()).pathname.split("/").at(-1));
    if(!request.url().startsWith("blob:") && (!request.url().startsWith(url) || !["GET","HEAD"].includes(request.method()))) report.network.push([request.method(),request.url()]);
  });
  await page.goto(root);
  const assets=await createPhotos(page);
  if(!ui) await page.evaluate(async life=>{
    const {saveProfile}=await import("/src/vault.ts");
    if(!(await saveProfile(life,0)).ok) throw new Error("could not seed synthetic profile");
  },fixture(parents,count));
  await capture(page,label+"-title");
  await page.getByRole("button",{name:"이야기 시작",exact:true}).click();
  await page.getByRole("button",{name:photos?"소리와 함께 시작하기":"소리 없이 시작하기",exact:true}).click();
  if(ui) await uiOnboarding(page);
  await waitPage(page,"script-116");
  const counts={};
  const transcript=[];
  const arrangement={react:"laugh",selfie:"skipped",wall:"found",offer:late?"watch":"me",trick:late?"name":"mackerel",book:late?"unsure":"go",answer:"shot",trace:"shadow",place:"out",
    call:variant==="byMe"?"name":"imagined",back:variant==="byMe"?"memory":"none",flap:"peek",credit:late?"guest":"role",neighborReply:"laugh",
    childTook:photos?"search":"skip",childhood:photos?"search":"elsewhere",face2:"imagine",final:"lowered",today:"playground"};
  let savedWaiting=false;
  const started=performance.now();
  for(let index=0; index<410; index++) {
    const id=await status(page);
    const scene=await page.locator(".ep-shell").getAttribute("data-scene");
    counts[scene??id]=(counts[scene??id]??0)+1;
    if(id==="done") break;
    const line=(await page.locator(".ep-dialogue p, .ep-message-bubble").first().textContent({timeout:150}).catch(()=>null))??"";
    if(line) transcript.push({id,text:line});
    const invalid=await page.locator(".ep-dialogue").evaluateAll(elements=>elements.some(el=>el.scrollHeight>el.clientHeight+2));
    assert(!invalid,"dialogue internal overflow at "+id);
    if(["zip","notice","drawing","door-notices","timer-4","send","album-last","wall","envelope","print","reverse","frame","late-frame","camera-front","hall-explore","exhibition","lift","hand-phone","child-shutter","childhood-reverse","last-phone","E1","E2","E3","E4","E5"].includes(id)) await capture(page,label+"-"+id);
    if(id==="homework") {
      if(!savedWaiting) {
        const cancel=page.waitForEvent("filechooser");
        await page.getByRole("button",{name:"사진첩 열기",exact:true}).click();
        await cancel;
        await page.locator('input[type="file"]').evaluate(input=>input.dispatchEvent(new Event("cancel")));
        await page.getByText("사진첩을 닫았다. 휴대전화 화면이 까매졌다.",{exact:true}).waitFor();
        await page.waitForTimeout(330);
        await page.getByRole("button",{name:"오늘은 그만 자고, 내일 고른다"}).click();
        await page.getByRole("button",{name:"이어하기",exact:true}).waitFor({timeout:8000}).catch(async error=>{
          console.error(await page.locator(".ep-status, .ep-title-status").allTextContents());
          throw error;
        });
        await page.reload();
        await page.getByRole("button",{name:"이어하기",exact:true}).click();
        await waitPage(page,"homework");
        savedWaiting=true;
      }
      await pick(page,assets[0]);
      await choose(page,variant);
      if(variant==="together") {await choose(page,"yes");await choose(page,shooter);}
      if(count>1) {
        assert(await page.getByRole("button",{name:"이 아이들로 계속"}).isDisabled());
        await page.locator(".ep-confirm").getByRole("button",{name:/중심 아이/}).click();
        await page.getByRole("button",{name:"이 아이들로 계속"}).click();
      }
      await choose(page,"few");
      await clickAfter(page,id,()=>choose(page,variant==="byMe"?"lensSmile":"other"));
      continue;
    }
    if(id==="child-took"||id==="childhood") {
      await pick(page,assets[id==="child-took"?1:2]);
      if(id==="child-took"&&count>1) {
        await choose(page,"me");
        await clickAfter(page,id,()=>choose(page,"synth-child-0"));
      } else await clickAfter(page,id,()=>choose(page,id==="child-took"?"me":"father"));
      continue;
    }
    if(id==="child-name") {
      await page.getByLabel("그림에 적힌 이름").fill("서우");
      await clickAfter(page,id,()=>page.getByRole("button",{name:"적고 계속"}).click());continue;
    }
    if(id==="role") {
      await clickAfter(page,id,()=>page.getByRole("button",{name:"엄마",exact:true}).click());continue;
    }
    if(id==="hall-explore") {
      await clickAfter(page,id,()=>page.getByRole("button",{name:"지호의 그림 보기"}).click());continue;
    }
    if(id==="drawing") {
      await page.getByRole("button",{name:"해 살펴보기"}).click();
      await page.getByText(/해는 선글라스를/).waitFor();
      await clickAfter(page,id,()=>page.getByRole("button",{name:"그림 내려놓기"}).click());continue;
    }
    if(id==="last-phone") {
      await clickAfter(page,id,()=>swipe(page,"y",1));continue;
    }
    if(id==="script-988") {
      await clickAfter(page,id,()=>page.getByRole("button",{name:"오늘 아침 흔들린 사진",exact:true}).click());continue;
    }
    if(["zip","envelope","print","reverse","return","hand-phone","lift","childhood-reverse","childhood-return"].includes(id)) {
      const axis=["zip","reverse","return","childhood-reverse","childhood-return"].includes(id)?"x":"y";
      const sign=["zip","return","childhood-return","hand-phone"].includes(id)?1:-1;
      await clickAfter(page,id,()=>swipe(page,axis,sign,label==="GEN390"&&["reverse","childhood-reverse","print"].includes(id)
        ?()=>capture(page,label+"-"+id+"-mid") : undefined));continue;
    }
    if(id==="focus-studio"||id==="focus-memory") {
      await clickAfter(page,id,async()=>{
        const area=await page.locator(".ep-touch-surface").boundingBox();
        await page.mouse.move(area.x+area.width/2,area.y+area.height/2);await page.mouse.down();await page.waitForTimeout(990);await page.mouse.up();
      });continue;
    }
    if(id.startsWith("E")) {
      await page.waitForFunction(previous=>document.querySelector(".ep-shell")?.getAttribute("data-page")!==previous,id,{timeout:11000});
      continue;
    }
    const candidates=await page.locator(".ep-choices [data-choice]").evaluateAll(buttons=>buttons.map(button=>button.getAttribute("data-choice")));
    if(candidates.length) {
      const choice=candidates.find(value=>Object.values(arrangement).includes(value))??candidates[0];
      await clickAfter(page,id,()=>step(page,choice).click());continue;
    }
    const button=page.locator(".ep-alternative, .ep-next, .ep-cut-next, .ep-centered>button, .ep-chat-page button, .ep-zoom .ep-actions button:last-child").first();
    if(label==="GEN390" && id==="script-116") {
      for(const [width,height] of [[320,568],[844,390],[1440,900]]) {
        await page.setViewportSize({width,height});
        assert(await page.locator(".ep-dialogue").evaluate(el=>el.scrollHeight<=el.clientHeight+2 && el.getBoundingClientRect().bottom<=window.innerHeight));
        await capture(page,label+"-layout-"+width+"x"+height);
      }
      await page.setViewportSize(viewport);
    }
    assert(await button.count(),"continuation missing for "+id);
    await clickAfter(page,id,()=>button.click({timeout:4000})).catch(async error=>{
      if(await status(page)!==id) return;
      console.error(id,await page.locator(".ep-status").allTextContents());
      await capture(page,label+"-blocked-"+id);
      throw error;
    });
  }
  await waitPage(page,"done");
  assert.equal(await page.locator(".ep-final-mark").innerText(),"NO WHERE");
  assert(await page.getByRole("button",{name:"사진 다시 보기",exact:true}).isVisible());
  await capture(page,label+"-done");
  const final=await page.evaluate(async()=>{
    const {loadEpisode}=await import("/src/013sf/state.ts");
    const loaded=await loadEpisode();
    const photos=[];
    for(const [id,row] of loaded.photos) {
      const bitmap=await createImageBitmap(row.blob);
      const canvas=document.createElement("canvas");
      canvas.width=bitmap.width;canvas.height=bitmap.height;
      const ctx=canvas.getContext("2d");
      ctx.drawImage(bitmap,0,0);
      bitmap.close();
      const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
      const hash=new Uint8Array(await crypto.subtle.digest("SHA-256",pixels));
      photos.push({id,width:canvas.width,height:canvas.height,pixelDisplayHash:[...hash].map(b=>b.toString(16).padStart(2,"0")).join("")});
    }
    return {flags:loaded.row.pkg.flags,bindings:loaded.row.pkg.slotBindings.map(({slotId,photoId,status})=>({slotId,photoId,status})),completed:loaded.row.pkg.progress.completed,photos};
  });
  assert(final.completed);
  const home=final.bindings.find(b=>b.slotId==="slot.homework").photoId;
  for(const slot of ["slot.print","slot.memory","slot.exhibit","slot.credit"]) assert.equal(final.bindings.find(b=>b.slotId===slot).photoId,home);
  assert.equal(final.photos.length,photos?3:1);
  assert.equal(new Set(final.photos.map(photo=>photo.pixelDisplayHash)).size,final.photos.length);
  if(parents!=="granted") assert(!counts.E3);
  assert(transcript.some(item=>item.text.includes("웃고 있잖아")));
  if(variant!=="byMe") assert(!transcript.some(item=>item.text==="그날 나는 이 앞에서 휴대전화를 들고 있었다."));
  if(late) {
    assert(transcript.filter(item=>item.id.startsWith("late-script-") && /이 얼굴|마지막 장|차렷|이름 불렀/.test(item.text)).length>=3);
    assert(!counts.S5A);
  }
  if(photos) for(const cue of ["bell.wav","home.wav","paper.wav","shutter.wav","studio-shutter.wav"]) assert(cues.has(cue),cue+" did not load");
  report.paths.push({label,counts,elapsedAutomationMs:Math.round(performance.now()-started),final,
    cues:[...cues],sourceHashes:assets.map(file=>createHash("sha256").update(file.buffer).digest("hex")),transcript});
  if(photos) {
    const other=await context.newPage();
    await other.goto(url+"/");
    await page.bringToFront();
    await page.getByRole("button",{name:"사진 다시 보기",exact:true}).click();
    await page.locator(".ep-replay img").waitFor();
    const originalUrl=await page.locator(".ep-replay img").getAttribute("src");
    const id=final.bindings.find(binding=>binding.slotId==="slot.childhood").photoId;
    const deleted=await other.evaluate(async photoId=>(await (await import("/src/privacy.ts")).forgetPhoto(photoId)).ok,id);
    assert(deleted);
    await page.getByText("사진이나 생애 정보가 바뀌어 이 저장을 닫았어요.",{exact:true}).waitFor({timeout:8000});
    assert(await page.evaluate(async uri=>fetch(uri).then(()=>false,()=>true),originalUrl));
    report.checks.push("다른 탭에서 유년 사진을 삭제하면 엔딩 다시 보기를 닫고 표시 URL을 해제한다.");
  }
  await context.close();
}

async function safety() {
  const context=await browser.newContext({viewport:{width:390,height:844}});
  const a=await context.newPage();
  const b=await context.newPage();
  await Promise.all([a.goto(url+"/"),b.goto(url+"/")]);
  const life=fixture("granted",1);
  const eras=await a.evaluate(async()=>{
    const {youthEra}=await import("/src/013sf/era.ts");
    return [
      youthEra("1989-02-01",{capturedAt:"1994-07-10",dateSource:"exif"}),
      youthEra("1996-02-01",{capturedAt:"2004-07-10",dateSource:"exif"}),
      youthEra("1989-02-01",{capturedAt:"1994-07-10",dateSource:"missing"}),
      youthEra("1989-02-01",{capturedAt:"2010-07-10",dateSource:"exif"}),
      youthEra("1989-02-01",{}),
    ];
  });
  assert.deepEqual(eras,["film","compact","neutral","neutral","neutral"]);
  report.checks.push("유년 표시본 날짜와 당시 연령이 맞을 때만 필름 또는 초기 디지털 시대 세트를 선택한다.");
  await a.evaluate(async profile=>{
    const {saveProfile}=await import("/src/vault.ts");
    if(!(await saveProfile(profile,0)).ok) throw new Error("synthetic profile missing");
    const {newEpisode}=await import("/src/013sf/state.ts");
    window.startRow=newEpisode(profile);
  },life);
  const changed=await b.evaluate(async life=>{
    const {saveLifeAndRetire}=await import("/src/privacy.ts");
    return saveLifeAndRetire(0,{...life,consent:{...life.consent,parents:"withdrawn"}},"2026-12-12");
  },life);
  assert(changed.ok);
  const stale=await a.evaluate(async()=>{
    const {storeEpisode,loadEpisode}=await import("/src/013sf/state.ts");
    return {write:await storeEpisode(window.startRow,0),loaded:await loadEpisode()};
  });
  assert.equal(stale.write.reason,"stale");
  assert.equal(stale.loaded,null);
  report.checks.push("부모 동의 철회 전에 읽은 프로필로 시작하면 IndexedDB에 작품이 생기지 않는다.");

  const created=await a.evaluate(async()=>{
    const {newEpisode,storeEpisode,today}=await import("/src/013sf/state.ts");
    const {readProfileSnapshot}=await import("/src/vault.ts");
    const {value}=await readProfileSnapshot();
    const row=newEpisode(value.life);
    const proto=Storage.prototype;
    const prior=proto.setItem;
    proto.setItem=function(key,value){
      if(key==="nowhere.013sf.latest") throw new DOMException("fixture","QuotaExceededError");
      return prior.call(this,key,value);
    };
    try { return {result:await storeEpisode(row,value.epoch),today:today()}; }
    finally { proto.setItem=prior; }
  });
  assert(created.result.ok && created.result.mirrorFailed);
  report.checks.push("localStorage 미러 실패 후 IndexedDB 작품을 복구한다.");
  const prep=async page=>page.evaluate(async()=>{
    const {loadEpisode,move,pack}=await import("/src/013sf/state.ts");
    const loaded=await loadEpisode();
    window.pendingWrite={row:pack(loaded.row,move(loaded.row.pkg)),epoch:loaded.epoch};
    return loaded.row.revision;
  });
  assert.equal(await prep(a),await prep(b));
  const quota=await a.evaluate(async()=>{
    const {storeEpisode,loadEpisode}=await import("/src/013sf/state.ts");
    window.nowhereVaultTest={before(label){if(label==="commitStoryFirst") throw new DOMException("fixture","QuotaExceededError");}};
    try {
      const {row,epoch}=window.pendingWrite;
      const result=await storeEpisode(row,epoch);
      return {result,revision:(await loadEpisode()).row.revision};
    } finally {delete window.nowhereVaultTest;}
  });
  assert.equal(quota.result.reason,"quota");
  assert.equal(quota.revision,created.result.revision);
  report.checks.push("할당량 실패 주입 후 이전 페이지와 revision을 유지한다.");
  const commit=async page=>page.evaluate(async()=>{
    const {storeEpisode}=await import("/src/013sf/state.ts");
    return storeEpisode(window.pendingWrite.row,window.pendingWrite.epoch);
  });
  const race=await Promise.all([commit(a),commit(b)]);
  assert.equal(race.filter(r=>r.ok).length,1);
  assert.equal(race.find(r=>!r.ok).reason,"stale");
  report.checks.push("동일 revision을 읽은 두 탭 중 한 탭만 진행을 기록한다.");
  const malformed=await a.evaluate(async()=>{
    const {loadEpisode,move,pack,storeEpisode,validEpisode}=await import("/src/013sf/state.ts");
    const save=await loadEpisode();
    const packed=pack(save.row,move(save.row.pkg));
    const malformedSlot=structuredClone(packed);
    malformedSlot.pkg.slots.pop();
    const laterWithoutPhoto=structuredClone(packed);
    laterWithoutPhoto.pkg.progress={sceneId:"E5",pageId:"E5",completed:false,paused:false};
    return [
      await storeEpisode(malformedSlot,save.epoch),
      validEpisode(save.life,laterWithoutPhoto,new Set()),
      (await loadEpisode()).row.revision,
    ];
  });
  assert(!malformed[0].ok && !malformed[1]);
  assert.equal(malformed[2],created.result.revision+1);
  report.checks.push("정본 슬롯이 누락된 쓰기와 사진·선행 장면 없이 만든 엔딩을 거절한다.");
  await b.goto(url+"/playtest/013bf/");
  assert.equal(await b.locator("h1").count(),1);
  await b.goto(url+"/?dev#story-first");
  await b.locator(".sf-shell, .sf-path, .sf-onboard").first().waitFor();
  report.checks.push("013bf와 Story-first 기반 검증 진입 화면을 열었다.");
  await b.goto(url+"/?dev=regression#library");
  await b.locator("[data-entry]").first().click();
  const startLegacy=b.getByRole("button",{name:"새 게임 시작",exact:true});
  if(await startLegacy.count()) await startLegacy.click();
  await b.locator(".play-shell").waitFor();
  for(let i=0;i<240;i++) {
    if(await b.locator('[data-phase="ended"]').count()) break;
    const candidates=[
      b.locator(".choices button:not([disabled])").first(),
      b.locator(".chapter-node:not([disabled])").first(),
      b.getByRole("button",{name:"엔딩으로",exact:true}),
      b.getByRole("button",{name:"새롭게 발견한 장면",exact:true}),
      b.locator("button.continue"),
    ];
    if(await b.locator("dialog[open]").count()) await b.keyboard.press("Escape");
    else for(const button of candidates) {
      if(await button.count() && await button.first().isEnabled()) {
        await button.first().click({timeout:900}).catch(()=>{});
        break;
      }
    }
    await b.waitForTimeout(85);
  }
  assert(await b.locator('[data-phase="ended"]').count());
  await b.goto(url+"/");
  await b.getByRole("button",{name:/이어하기/}).click();
  await b.locator(".play-shell").waitFor();
  report.checks.push("일반 개발 샘플 한 편이 기존 엔딩에 도달하고 일반 타이틀에서 이어진다.");
  await context.close();
}

try {
  if(!selected.length||selected.includes("gen")) await exercise("GEN390","granted",2,{width:390,height:844});
  if(!selected.length||selected.includes("p")) await exercise("P360","refused",1,{width:360,height:800},{photos:false,ui:true,variant:"together",shooter:"unknown",late:true});
  if(!selected.length||selected.includes("none")) await exercise("GEN430-no-youth","granted",1,{width:430,height:932},{photos:false,variant:"byOther",late:true});
  if(selected.includes("self")) await exercise("P320-self","refused",1,{width:320,height:568},{photos:false,variant:"together",shooter:"self",late:true});
  if(!selected.length||selected.includes("safety")) await safety();
} finally {
  writeFileSync(out((selected.length ? selected.join("-")+"-" : "")+"results.json"),JSON.stringify(report,null,2)+"\n");
  await browser.close();
  await server?.close();
}
assert.deepEqual(report.errors,[]);
assert.deepEqual(report.network,[]);
console.log(report.paths.map(({label,elapsedAutomationMs})=>({label,elapsedAutomationMs})));
