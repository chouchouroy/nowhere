import manuscript from "./manuscript.json";

type Flags = Record<string, string>;
type Option = { line: number; text: string; flags: Flags };
export type Page = {
  id: string; line: number; scene: string; kind: string; text: string; speaker?: string;
  options?: Option[]; when: string[];
};

export const pages = manuscript as Page[];
const range = (a:number,b:number,line:number) => line>=a && line<=b;

function matchExpression(expr: string, flags: Flags) {
  if (expr in flags) return Boolean(flags[expr]);
  return expr.split("|").some(group => group.split("&").every(comparison => {
    const m = /^(\w+)(!?=)([\w·]*)$/.exec(comparison);
    if (!m) return false;
    const has = m[3].split("·").includes(flags[m[1]] ?? "");
    return m[2]==="=" ? has : !has;
  }));
}

const edits: Record<number,string> = {
  229:"같이 나온 사진은 거의 없었다.",231:"같이 나온 사진도 꽤 있었다. 이 그림 옆엔 어떤 사진을 두면 좋을까.",
  257:"다른 사람이 찍어 줬다.",258:"내가 팔을 뻗어 찍은 사진이다.",
  364:"",372:"그게… 기억이 안 나네요.",373:"",374:"직접 찍으셨구나.",375:"그렇구나.",
  365:"이 사진은 어떻게 찍었을까요?",
  666:"사진에 내 그림자가 있었다.",668:"사진 어딘가에 내가 비쳐 있었다. 사장님 유리창처럼.",
  700:"{{아이}}야. 여기. 여기 봐.",750:"(속) 그날 나는 어디 있었더라.",
  1224:"내가 안 나온 사진이었다. 찍은 건 {{찍은아이}}였다.",
  1225:"이 사진을 찍은 건 {{찍은아이}}다.",
  1217:"있었다. {{찍은아이}}가 찍은 사진 속의 나.",
  1287:"아마 {{shooter2}}였을지도 모른다. 카메라에 가린 얼굴을 그려 본다.",
  1290:"사진관이나 학교에서 찍은 사진. 카메라 뒤에는 어떤 사람이 있었을까.",
  1293:"누가 찍었는지는 알 수 없다. 카메라에 가린 얼굴을 그려 본다.",
  1305:"카메라 뒤의 얼굴은 끝까지 보이지 않았다.",
  1323:"사진 두 장이 나란히 놓여 있었다.",
  690:"그날, 나는 카메라 뒤에 있었다.",
};
const ownsCamera = (f:Flags) => f.hw==="byMe" || (f.hw==="together" && f.shooter==="self");
export function activePages(flags: Flags) {
  const f:Flags = {...flags, "photo.date":flags.photoDate ?? "", hasChildDate:flags.childDate ? "yes" : "no"};
  return pages.flatMap((p):Page[] => {
    if (p.scene==="S5A" && f.book!=="go") return [];
    if (!p.when.every(expr=>matchExpression(expr,f))) return [];
    if (p.scene==="S8-G" && f.childhood!=="bound") return [];
    if (range(664,672,p.line) && f.hw!=="byMe") return [];
    if (range(786,787,p.line) && !(f.back==="memory" && f.callSource==="memory" && ownsCamera(f))) return [];
    if ([1219,688].includes(p.line) && !(p.line===688 ? f.photoDate : f.childDate)) return [];
    if (p.line===1221) return []; // The confirmed subjects do not establish where the child looked.
    if ([389,1209].includes(p.line) && !p.text) return [];
    if (p.line===1199 && f.childTook!=="search") return [];
    if (p.line===1208 && f.childTook!=="skip") return [];
    if (p.line===1247 && (f.perspective!=="GEN" || !["skip","elsewhere"].includes(f.childhood))) return [];
    if (range(1038,1065,p.line) && f.neighbor!=="seen") return [];
    if (p.line===1146 && f.call!=="wait") return [];
    if (p.line===715 && f.callSource!=="imagined") return [];
    if (p.line===684 && f.place==="unknown") return [];
    let result = {...p, text:edits[p.line] ?? p.text};
    if ([352,353,356,361,362,365].includes(p.line) && !ownsCamera(f)) {
      result.text = result.text.replace(/이거 어떻게 했어요\?.*$/, "어떻게 찍었을까요?").replace(/이럴 땐 불렀어요, 기다렸어요\?/, "이럴 땐 불렀을까요, 기다렸을까요?");
    }
    if (p.line===381 && !ownsCamera(f)) result.text = "어떻게 찍었는지는 모르겠어요.";
    if (p.line===382 && !ownsCamera(f)) result.text = "그 순간은 사진에 없으니까.";
    if (p.line===494 && !ownsCamera(f)) result.text = "내가 다 맞춰 놓을게. 누르기만 해요.";
    if (p.line===690 && !ownsCamera(f)) result.text = "사진 속 순간을 오래 들여다봤다.";
    if (p.line===696 && !ownsCamera(f)) result.text = "셔터를 누르기 직전, 렌즈 뒤에서는 무슨 일이 있었을까.";
    if (p.line===729 && !ownsCamera(f)) result.text = "그날, 카메라 뒤에서는 어떤 얼굴이었을까.";
    if (p.line===757 && f.shooter==="unknown") result.text = "사진 너머는 보이지 않았다. 누가 찍었는지는 기억나지 않는다.";
    if (p.line===758 && f.shooter==="unknown") result.text = "사진 너머의 시선을 가만히 그려 보았다.";
    if (p.line===614) result.text = "사진 속에 {{아이}}가 있었다.";
    if (p.line===617 && f.hw==="together") result.text = "한참 보더니 사진 속 나를 손가락으로 짚었다.";
    if (p.line===618 && f.shooter==="self") result.text = "{{호칭}}다!";
    if ([619,620].includes(p.line) && f.shooter!=="other") return [];
    if (p.line===621) return [];
    if (p.line===506 && f.trick==="mackerel") result.text = p.text;
    if (p.line===787) result.text = ({
      name:'이날 "{{아이}}야, 여기 봐" 하고 불렀어요.',sound:"이날 이상한 소리를 냈어요. 뽀옹.",
      toy:"이날 휴대전화 위에 장난감을 올렸어요.",wait:"이날 아무 말 없이 기다렸어요.",
    } as Flags)[f.call] ?? "";
    if (p.line===1082) result.text = "그 흔들림 사이로 두 사람의 얼굴이 보였다.";
    if (result.kind==="choice") result.options = optionsFor(p,f);
    return result.text || ["cut","choice","slot-skip"].includes(result.kind) ? [result] : [];
  });
}

function optionsFor(p: Page, f: Flags): Option[] {
  const option = (line:number,text:string,flags:Flags):Option=>({line,text,flags});
  if(p.id==="answer") return [
    option(625, f.hw==="byMe" ? '"{{호칭}}는 찍었지."' : f.hw==="byOther" ? '"다른 사람이 찍었어."' : f.shooter==="self" ? '"{{호칭}}가 팔을 뻗어 찍었어."' : f.shooter==="other" ? '"응, 다른 사람이 찍어 줬어."' : '"누가 찍었는지는 기억 안 나."', {answer:"shot"}),
    option(629,'"여기 있잖아."', {answer:"here"}), option(635,"웃고 만다",{answer:"laugh"}),
  ];
  if(p.id==="imagine-call") return [option(714,"이름 부르기",{call:"name"}),option(714,"이상한 소리",{call:"sound"}),option(714,"장난감",{call:"toy"}),option(714,"기다리기",{call:"wait"})];
  if(p.id==="last-phone") return [option(1411,"찍기",{final:"shot"}),option(1420,"휴대전화 내리기",{final:"lowered"})];
  const opts = (p.options ?? []).filter(o => {
    if (o.line===784) return f.callSource==="memory" && ownsCamera(f);
    if (range(699,709,o.line)) return ownsCamera(f);
    if (o.line===1047) return f.book==="go" && f.hang==="shaky";
    if (o.line===1055) return f.album==="few";
    if (o.line===1059) return f.album==="many";
    return true;
  });
  if (p.line===681) opts.push(option(684,"잘 모르겠다",{place:"unknown"}));
  return opts;
}

const reply = (line:number,text:string):Page => ({id:"answer-"+line,line,scene:"S3",kind:line===626||line===631?"dialogue":"narration",text,speaker:line===626||line===631?"나":undefined,when:[]});
export function withAnswer(sourcePages:Page[], flags:Flags) {
  if(!flags.answer) return sourcePages;
  const options=sourcePages.find(p=>p.id==="answer")?.options;
  const lines = flags.answer==="shot" ? [reply(626,options?.[0].text.replace(/^"|"$/g,"") ?? ""), {...reply(627,"아—."),kind:"dialogue",speaker:"아이"},reply(628,"{{아이}}는 사진을 한참 더 보다가, 별말 없이 식탁에 내려놓았다.")]
    : flags.answer==="here" ? [reply(630,"내 얼굴을 가리켰다."),reply(631,"여기 있잖아."),reply(632,"{{아이}}가 사진과 내 얼굴을 번갈아 봤다."),{...reply(633,flags.hw==="together"?"둘 다 여기 있네.":"사진에 말고."),kind:"dialogue",speaker:"아이"},reply(634,"할 말이 없었다.")]
    : [reply(636,"대답 대신 웃었다. {{아이}}도 따라 웃었다. 무엇 때문에 웃는지는 둘 다 몰랐다.")];
  return sourcePages.flatMap(p=>p.id==="answer"?[p,...lines]:[p]);
}

const jong = (word:string) => { const code = word.trim().at(-1)?.charCodeAt(0) ?? 0; return code >= 0xac00 && code <= 0xd7a3 && (code-0xac00)%28!==0; };
export function personal(text:string, inputs:Record<string,string>, flags:Flags) {
  const kid=inputs.childName || "아이";
  const words:Record<string,string> = {"아이":kid,"호칭":inputs.role || "보호자","보호자":inputs.role || "보호자","찍은아이":flags.tookLabel || kid,"형제":"다른 아이","shooter2":inputs.shooterLabel || ({father:"아빠",mother:"엄마",family:"가족",studio:"사진관이나 학교",parent:"엄마나 아빠"} as Flags)[flags.shooter2] || "누군가","photo.date":flags.photoDate,"childTook.date":flags.childDate};
  return text.replace(/\{\{([^}]+)\}\}(는|가|를|와|야|라고)?/g,(_full,key:string,particle:string|undefined)=>{
    const word=words[key] ?? "";
    if(!particle || !word) return word;
    if(key==="아이" || key==="찍은아이") {
      if(jong(word) && ["는","가","를","와"].includes(particle) && word!=="아이") return word+"이"+particle;
      if(particle==="야" && jong(word)) return word+"아";
    }
    const pair:Flags={는:"은",가:"이",를:"을",와:"과",야:"아",라고:"이라고"};
    return word+(jong(word)?pair[particle] ?? particle:particle);
  });
}

export const startPage = pages[0];
export const endingIds = ["E1","E2","E3","E4","E5","done"];
