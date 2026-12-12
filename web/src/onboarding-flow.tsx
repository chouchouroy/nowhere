import { useEffect, useMemo, useState } from "react";
import {
  CONSENT_THEMES,
  blankLife,
  missingRequiredFields,
  normalizeLife,
  validateBirth,
} from "../../poc/phase1b/005/engine/life.mjs";
import "./story-first.css";

type Life = ReturnType<typeof blankLife>;
type Choice = { id: string; label: string; note?: string };

type StepId =
  | "notice"
  | "birthDate"
  | "presentation"
  | "marriage"
  | "romanceCurrent"
  | "romancePast"
  | "parents"
  | "siblings"
  | "childrenState"
  | "childrenCount"
  | "childAge"
  | "childPresentation"
  | "childGrade"
  | "focusChild"
  | "twins"
  | "consentParents"
  | "consentPartner"
  | "consentChildren"
  | "consentSeparation"
  | "review";

const PRESENTATION: Choice[] = [
  { id: "masculine", label: "남성적 표현" },
  { id: "feminine", label: "여성적 표현" },
  { id: "neutral", label: "중성적 표현" },
  { id: "unspecified", label: "정하지 않음" },
];
const MARRIAGE: Choice[] = [
  { id: "never", label: "결혼한 적 없음" },
  { id: "married", label: "결혼함" },
  { id: "separated", label: "별거" },
  { id: "divorced", label: "이혼" },
  { id: "widowed", label: "사별" },
  { id: "unknown", label: "모름" },
  { id: "undisclosed", label: "말하고 싶지 않음" },
  { id: "not_applicable", label: "해당 없음" },
];
const ROMANCE: Choice[] = [
  { id: "yes", label: "있음" },
  { id: "no", label: "없음" },
  { id: "unknown", label: "모름" },
  { id: "undisclosed", label: "말하고 싶지 않음" },
  { id: "not_applicable", label: "해당 없음" },
];
const PARENTS: Choice[] = [
  { id: "present", label: "있음" },
  { id: "absent", label: "없음", note: "이 답은 사망을 뜻하지 않습니다." },
  { id: "unknown", label: "모름" },
  { id: "undisclosed", label: "말하고 싶지 않음" },
  { id: "not_applicable", label: "해당 없음" },
];
const SIBLINGS: Choice[] = [
  { id: "none", label: "없음" },
  { id: "one", label: "한 명" },
  { id: "more", label: "둘 이상" },
  { id: "unknown", label: "모름" },
  { id: "undisclosed", label: "말하고 싶지 않음" },
  { id: "not_applicable", label: "해당 없음" },
];
const CHILDREN_STATE: Choice[] = [
  { id: "provided", label: "있음" },
  { id: "none", label: "없음" },
  { id: "not_applicable", label: "해당 없음" },
  { id: "unknown", label: "모름" },
  { id: "undisclosed", label: "말하고 싶지 않음" },
];
const AGE_BANDS: Choice[] = [
  { id: "infant", label: "0–2세" },
  { id: "preschool", label: "3–6세" },
  { id: "elementary", label: "초등학생" },
  { id: "teen", label: "청소년" },
  { id: "adult", label: "성인" },
  { id: "unknown", label: "모름" },
  { id: "undisclosed", label: "말하고 싶지 않음" },
];
const CONSENT: Choice[] = [
  { id: "granted", label: "이 주제의 이야기를 허용합니다" },
  { id: "refused", label: "이 주제의 이야기는 원하지 않습니다" },
];
const THEME_COPY: Record<string, { title: string; note: string }> = {
  parents: { title: "부모에 관한 이야기", note: "어린 시절과 부모의 시선을 다루는 이야기에만 씁니다." },
  partner: { title: "배우자에 관한 이야기", note: "결혼 정보가 없어도 이 동의만으로 관계를 단정하지 않습니다." },
  children: { title: "자녀에 관한 이야기", note: "자녀가 나오는 이야기는 이 동의가 있을 때만 고릅니다." },
  separation: { title: "이별에 관한 이야기", note: "이별 작품은 아직 고르지 않습니다. 동의만 받아 둡니다." },
};

function today() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function marriageState(status: string) {
  if (status === "married") return "provided";
  if (status === "undisclosed") return "declined";
  if (status === "not_applicable" || status === "never") return "not_applicable";
  return "not_provided";
}

function childLabel(life: Life, index: number) {
  const name = life.children.people[index]?.name;
  return name ? name : `${index + 1}번째 아이`;
}

function childIndexOf(steps: StepId[], cursor: number) {
  let seen = -1;
  for (let index = 0; index <= cursor; index++) {
    if (steps[index] === "childAge") seen += 1;
  }
  return Math.max(0, seen);
}

function answeredStep(life: Life, steps: StepId[], cursor: number) {
  const step = steps[cursor];
  const child = life.children.people[childIndexOf(steps, cursor)];
  if (step === "notice") return Boolean(life.birthDate);
  if (step === "birthDate") return Boolean(life.birthDate);
  if (step === "presentation") return Boolean(life.presentation && life.presentation !== "unanswered");
  if (step === "marriage") return Boolean(life.marriage.status && life.marriage.status !== "unanswered");
  if (step === "romanceCurrent") return Boolean(life.romance?.current && life.romance.current !== "unanswered");
  if (step === "romancePast") return Boolean(life.romance?.past && life.romance.past !== "unanswered");
  if (step === "parents") return Boolean(life.parents && life.parents !== "unanswered");
  if (step === "siblings") return Boolean(life.siblings && life.siblings !== "unanswered");
  if (step === "childrenState") return Boolean(life.children.state && life.children.state !== "not_provided");
  if (step === "childrenCount") return life.children.people.length > 0;
  if (step === "childAge") return Boolean(child?.ageBand);
  if (step === "childPresentation") return Boolean(child?.presentation);
  if (step === "childGrade") return child?.grade != null;
  if (step === "focusChild") return life.children.people.filter(item => item.focus).length === 1;
  if (step === "twins") return Boolean(life.children.twinRelation && life.children.twinRelation !== "unanswered");
  if (step?.startsWith("consent")) {
    const theme = step === "consentParents" ? "parents" : step === "consentPartner" ? "partner" : step === "consentChildren" ? "children" : "separation";
    const value = life.consent?.[theme];
    return Boolean(value && value !== "not_asked");
  }
  return false;
}

function firstOpenStep(life: Life) {
  const steps = stepsFor(life);
  for (let index = 0; index < steps.length; index++) {
    if (!answeredStep(life, steps, index)) return index;
  }
  return Math.max(0, steps.length - 1);
}

function stepsFor(life: Life): StepId[] {
  const steps: StepId[] = ["notice", "birthDate", "presentation", "marriage", "romanceCurrent", "romancePast", "parents", "siblings", "childrenState"];
  if (life.children.state === "provided") {
    steps.push("childrenCount");
    const count = life.children.people.length;
    for (let index = 0; index < count; index++) {
      steps.push("childAge", "childPresentation");
      if (life.children.people[index]?.ageBand === "elementary") steps.push("childGrade");
    }
    if (count > 1) steps.push("focusChild", "twins");
  }
  steps.push("consentParents", "consentPartner", "consentChildren", "consentSeparation", "review");
  return steps;
}

function stepChildIndex(steps: StepId[], cursor: number) {
  let seen = -1;
  for (let index = 0; index <= cursor; index++) {
    if (steps[index] === "childAge") seen += 1;
  }
  return Math.max(0, seen);
}

export function OnboardingFlow({ initial, onComplete, onBack }: {
  initial?: unknown;
  onComplete: (life: Life) => void;
  onBack: () => void;
}) {
  const [life, setLife] = useState<Life>(() => normalizeLife(initial ?? blankLife("local-" + crypto.randomUUID())) as Life);
  const [cursor, setCursor] = useState(() => firstOpenStep(normalizeLife(initial ?? blankLife()) as Life));
  const [error, setError] = useState("");
  const [birth, setBirth] = useState(life.birthDate ?? "");
  const steps = useMemo(() => stepsFor(life), [life]);
  const step = steps[Math.min(cursor, steps.length - 1)] ?? "review";
  const childIndex = stepChildIndex(steps, Math.min(cursor, steps.length - 1));
  const progress = steps.length ? (Math.min(cursor, steps.length - 1) + 1) / steps.length : 0;

  useEffect(() => {
    setCursor(current => Math.min(current, Math.max(0, stepsFor(life).length - 1)));
  }, [life.children.state, life.children.people.length]);

  function go(next: number) {
    setError("");
    setCursor(Math.max(0, Math.min(next, stepsFor(life).length - 1)));
  }

  function choose(apply: (current: Life) => Life) {
    setLife(current => apply(current));
    setError("");
  }

  function next() {
    if (step === "birthDate") {
      const checked = validateBirth(birth, today());
      if (!checked.ok) { setError("생년월일을 확인해 주세요."); return; }
      setLife(current => ({ ...current, birthDate: birth, profileSchema: 2 }));
    }
    if (step === "presentation" && (!life.presentation || life.presentation === "unanswered")) { setError("하나를 골라 주세요."); return; }
    if (step === "marriage" && (!life.marriage.status || life.marriage.status === "unanswered")) { setError("하나를 골라 주세요."); return; }
    if (step === "romanceCurrent" && (!life.romance?.current || life.romance.current === "unanswered")) { setError("하나를 골라 주세요."); return; }
    if (step === "romancePast" && (!life.romance?.past || life.romance.past === "unanswered")) { setError("하나를 골라 주세요."); return; }
    if (step === "parents" && (!life.parents || life.parents === "unanswered")) { setError("하나를 골라 주세요."); return; }
    if (step === "siblings" && (!life.siblings || life.siblings === "unanswered")) { setError("하나를 골라 주세요."); return; }
    if (step === "childrenState" && (!life.children.state || life.children.state === "not_provided")) { setError("하나를 골라 주세요."); return; }
    if (step === "childrenCount" && life.children.people.length < 1) { setError("자녀 수를 골라 주세요."); return; }
    if (step === "childAge" && !life.children.people[childIndex]?.ageBand) { setError("연령을 골라 주세요."); return; }
    if (step === "twins" && (!life.children.twinRelation || life.children.twinRelation === "unanswered")) { setError("하나를 골라 주세요."); return; }
    if (step === "childPresentation" && !life.children.people[childIndex]?.presentation) { setError("표현을 골라 주세요."); return; }
    if (step === "childGrade" && life.children.people[childIndex]?.grade == null) { setError("학년을 골라 주세요."); return; }
    if (step === "focusChild" && !life.children.people.some(child => child.focus)) { setError("이야기의 중심이 될 아이를 골라 주세요."); return; }
    if (step.startsWith("consent")) {
      const theme = step === "consentParents" ? "parents" : step === "consentPartner" ? "partner" : step === "consentChildren" ? "children" : "separation";
      const value = life.consent?.[theme];
      if (!value || value === "not_asked") { setError("허용 여부를 골라 주세요."); return; }
    }
    if (step === "review") {
      const ready = { ...life, birthDate: birth || life.birthDate, profileSchema: 2 };
      const missing = missingRequiredFields(ready);
      if (missing.length) { setError("아직 답하지 않은 항목이 있습니다."); return; }
      onComplete(ready);
      return;
    }
    go(cursor + 1);
  }

  function back() {
    if (cursor === 0) onBack();
    else go(cursor - 1);
  }

  function setChild(index: number, patch: Record<string, unknown>) {
    choose(current => ({
      ...current,
      children: {
        ...current.children,
        people: current.children.people.map((child, item) => item === index ? { ...child, ...patch } : child),
      },
    }));
  }

  function setCount(count: number) {
    choose(current => {
      const people = Array.from({ length: count }, (_, index) => current.children.people[index] ?? {
        id: "child-" + crypto.randomUUID(),
        name: null,
        birthYear: null,
        ageBand: null,
        presentation: null,
        focus: count === 1,
        grade: null,
        twinOrSameClass: false,
      });
      return { ...current, children: { ...current.children, state: "provided", people, count } };
    });
  }

  const title = (() => {
    switch (step) {
      case "notice": return "시작하기 전에";
      case "birthDate": return "당신의 생년월일";
      case "presentation": return "당신의 표현";
      case "marriage": return "결혼";
      case "romanceCurrent": return "지금의 연애";
      case "romancePast": return "지난 연애";
      case "parents": return "부모";
      case "siblings": return "나의 형제자매";
      case "childrenState": return "자녀";
      case "childrenCount": return "자녀 수";
      case "childAge": return `${childLabel(life, childIndex)}의 연령`;
      case "childPresentation": return `${childLabel(life, childIndex)}의 표현`;
      case "childGrade": return `${childLabel(life, childIndex)}의 학년`;
      case "focusChild": return "이야기의 중심이 될 아이";
      case "twins": return "자녀들의 관계";
      case "consentParents": return THEME_COPY.parents.title;
      case "consentPartner": return THEME_COPY.partner.title;
      case "consentChildren": return THEME_COPY.children.title;
      case "consentSeparation": return THEME_COPY.separation.title;
      default: return "입력한 내용";
    }
  })();

  const note = (() => {
    switch (step) {
      case "notice": return "이야기는 당신이 알려 준 생애와 관계에서 시작합니다. 사진은 이야기가 필요로 할 때 직접 고릅니다.";
      case "presentation": return "이름이나 사진으로 성별이나 역할을 정하지 않습니다.";
      case "siblings": return "당신의 형제자매입니다. 자녀들 사이의 관계와는 다릅니다.";
      case "parents": return "있음, 없음, 모름, 비공개 모두 답으로 남습니다.";
      case "focusChild": return "여러 아이가 있으면 중심이 될 아이를 직접 고릅니다.";
      case "twins": return "쌍둥이나 같은 반인 자녀가 있으면 알려 주세요.";
      case "consentParents": return THEME_COPY.parents.note;
      case "consentPartner": return THEME_COPY.partner.note;
      case "consentChildren": return THEME_COPY.children.note;
      case "consentSeparation": return THEME_COPY.separation.note;
      default: return "없음, 모름, 말하고 싶지 않음도 답입니다.";
    }
  })();

  function Choices({ value, options, onPick, name }: { value?: string | null; options: Choice[]; onPick: (id: string) => void; name: string }) {
    return (
      <div className="sf-choices" role="radiogroup" aria-label={name}>
        {options.map(option => (
          <button key={option.id} type="button" role="radio" aria-checked={value === option.id} data-choice={option.id}
            className={`sf-choice ${value === option.id ? "is-selected" : ""}`} onClick={() => onPick(option.id)}>
            <span>{option.label}</span>
            {option.note && <small>{option.note}</small>}
          </button>
        ))}
      </div>
    );
  }

  return (
    <section className="sf-onboard" data-step={step} aria-labelledby="sf-onboard-title">
      <header className="sf-onboard-head">
        <button className="utility" type="button" onClick={back}>돌아가기</button>
        <p className="sf-progress-label">{Math.min(cursor + 1, steps.length)} / {steps.length}</p>
      </header>
      <div className="sf-progress" aria-hidden="true"><i style={{ width: `${Math.round(progress * 100)}%` }} /></div>
      <div className="sf-onboard-body">
        <p className="sf-kicker">필수 정보</p>
        <h1 id="sf-onboard-title">{title}</h1>
        <p className="sf-note">{note}</p>
        {step === "notice" && <p className="sf-lead">NOWHERE의 이야기는 당신이 고른 사진과, 지어낸 하루들로 만들어집니다. 사진은 이 기기 안에만 두고, 당신이 알려 준 것만 사실로 씁니다.</p>}
        {step === "birthDate" && (
          <label className="sf-date">
            <span>생년월일</span>
            <input type="date" value={birth} onChange={event => setBirth(event.target.value)} />
          </label>
        )}
        {step === "presentation" && <Choices name="표현" value={life.presentation} options={PRESENTATION} onPick={id => choose(current => ({ ...current, presentation: id }))} />}
        {step === "marriage" && <Choices name="결혼" value={life.marriage.status} options={MARRIAGE} onPick={id => choose(current => ({ ...current, marriage: { ...current.marriage, status: id, state: marriageState(id) } }))} />}
        {step === "romanceCurrent" && <Choices name="지금의 연애" value={life.romance?.current} options={ROMANCE} onPick={id => choose(current => ({ ...current, romance: { current: id, past: current.romance?.past ?? "unanswered" } }))} />}
        {step === "romancePast" && <Choices name="지난 연애" value={life.romance?.past} options={ROMANCE} onPick={id => choose(current => ({ ...current, romance: { current: current.romance?.current ?? "unanswered", past: id } }))} />}
        {step === "parents" && <Choices name="부모" value={life.parents} options={PARENTS} onPick={id => choose(current => ({ ...current, parents: id }))} />}
        {step === "siblings" && <Choices name="형제자매" value={life.siblings} options={SIBLINGS} onPick={id => choose(current => ({ ...current, siblings: id }))} />}
        {step === "childrenState" && <Choices name="자녀" value={life.children.state} options={CHILDREN_STATE} onPick={id => choose(current => ({ ...current, children: { ...current.children, state: id, people: id === "provided" ? current.children.people : [], count: id === "provided" ? current.children.count : 0 } }))} />}
        {step === "childrenCount" && (
          <div className="sf-choices" role="radiogroup" aria-label="자녀 수">
            {[1, 2, 3, 4].map(count => (
              <button key={count} type="button" role="radio" aria-checked={life.children.people.length === count} data-choice={String(count)}
                className={`sf-choice ${life.children.people.length === count ? "is-selected" : ""}`} onClick={() => setCount(count)}>
                <span>{count}명</span>
              </button>
            ))}
          </div>
        )}
        {step === "childAge" && (
          <Choices name="연령" value={life.children.people[childIndex]?.ageBand} options={AGE_BANDS} onPick={id => setChild(childIndex, { ageBand: id, grade: id === "elementary" ? life.children.people[childIndex]?.grade ?? null : null })} />
        )}
        {step === "childPresentation" && <Choices name="아이 표현" value={life.children.people[childIndex]?.presentation} options={PRESENTATION} onPick={id => setChild(childIndex, { presentation: id })} />}
        {step === "childGrade" && (
          <div className="sf-choices" role="radiogroup" aria-label="학년">
            {[1, 2, 3, 4, 5, 6].map(grade => (
              <button key={grade} type="button" role="radio" aria-checked={life.children.people[childIndex]?.grade === grade} data-choice={"grade-" + grade}
                className={`sf-choice ${life.children.people[childIndex]?.grade === grade ? "is-selected" : ""}`} onClick={() => setChild(childIndex, { grade })}>
                <span>{grade}학년</span>
              </button>
            ))}
          </div>
        )}
        {step === "focusChild" && (
          <div className="sf-choices" role="radiogroup" aria-label="중심 아이">
            {life.children.people.map((child, index) => (
              <button key={child.id ?? index} type="button" role="radio" aria-checked={Boolean(child.focus)} data-choice={child.id ?? String(index)}
                className={`sf-choice ${child.focus ? "is-selected" : ""}`}
                onClick={() => choose(current => ({ ...current, children: { ...current.children, people: current.children.people.map((item, itemIndex) => ({ ...item, focus: itemIndex === index })) } }))}>
                <span>{childLabel(life, index)}</span>
              </button>
            ))}
          </div>
        )}
        {step === "twins" && (
          <Choices name="쌍둥이 또는 같은 반" value={life.children.twinRelation === "unanswered" ? "" : life.children.twinRelation}
            options={[{ id: "yes", label: "쌍둥이이거나 같은 반입니다" }, { id: "no", label: "그렇지 않습니다" }, { id: "unknown", label: "모름" }]}
            onPick={id => choose(current => ({ ...current, children: { ...current.children, twinRelation: id, people: current.children.people.map(child => ({ ...child, twinOrSameClass: id === "yes" })) } }))} />
        )}
        {step.startsWith("consent") && (() => {
          const theme = step === "consentParents" ? "parents" : step === "consentPartner" ? "partner" : step === "consentChildren" ? "children" : "separation";
          return <Choices name={THEME_COPY[theme].title} value={life.consent?.[theme] === "withdrawn" ? "refused" : life.consent?.[theme]} options={CONSENT}
            onPick={id => choose(current => ({ ...current, consent: { ...current.consent, [theme]: id } }))} />;
        })()}
        {step === "review" && (
          <dl className="sf-review">
            <div><dt>생년월일</dt><dd>{life.birthDate || birth}</dd></div>
            <div><dt>표현</dt><dd>{PRESENTATION.find(item => item.id === life.presentation)?.label}</dd></div>
            <div><dt>결혼</dt><dd>{MARRIAGE.find(item => item.id === life.marriage.status)?.label}</dd></div>
            <div><dt>자녀</dt><dd>{CHILDREN_STATE.find(item => item.id === life.children.state)?.label}{life.children.state === "provided" ? ` · ${life.children.people.length}명` : ""}</dd></div>
            <div><dt>동의</dt><dd>{CONSENT_THEMES.map(theme => `${THEME_COPY[theme].title}: ${life.consent?.[theme] === "granted" ? "허용" : "원하지 않음"}`).join(" · ")}</dd></div>
          </dl>
        )}
        {error && <p className="sf-error" role="alert">{error}</p>}
      </div>
      <footer className="sf-onboard-foot">
        <button className="sf-primary" type="button" onClick={next}>{step === "review" ? "이 내용으로 시작" : "계속"}</button>
      </footer>
    </section>
  );
}
