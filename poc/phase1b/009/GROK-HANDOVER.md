# NOWHERE-009 → Cursor Grok 후속 지시서

작성: Claude Opus 5.5, 2026-12-08. 대상: Cursor Grok(기본 구현 에이전트).

> **ChatGPT 독립 검토 전에는 시작하지 않는다.** 아래는 검토가 통과한 뒤의 작업 후보다. 우선순위와 범위는 ChatGPT가 정한다.
> 작품 문장은 이 지시서의 범위가 아니다. 대본을 고쳐야 하면 고난도 서사 작업으로 따로 승인받는다. 기술 작업 중 대본을 다른 문장으로 바꾸지 않는다.

먼저 읽을 것: [009 보고](REPORT.md), [스토리 저작 규격](../../../docs/STORY_AUTHORING.md), [콘텐츠 아키텍처 009 절](../../../docs/CONTENT_ARCHITECTURE.md), [사진 파이프라인 009 결과](../../../docs/PHOTO_PIPELINE.md).

## 지금의 구조

| 위치 | 내용 |
|---|---|
| `poc/phase1b/005/engine/match.mjs` | `storyGates`(생애 정보, 동의, 활성화), `isDated`, `stagePolicy`, `undated` 슬롯 |
| `poc/phase1b/005/engine/assemble.mjs` | `@when` 술어(`era`, `birthEra`, `kidAge`, `recAge`, `life`, `dated`), `lifeRefs` 수집 |
| `poc/phase1b/005/engine/life.mjs` | `CONSENT_THEMES`, `blankConsent`, `lifeFactMap`, `changedLifeRefs` |
| `poc/phase1b/005/engine/text.mjs` | 부분 날짜 `formatDate`, 날 없는 기록의 날 토큰 차단 |
| `poc/phase1b/005/test/engine-009.test.mjs` | 009 테스트 10개 |
| `poc/phase1b/009/` | `check.mjs`(작품 하나 점검), `run-009.mjs`(커버리지·비교·유사도, `--freeze`), `regress-005.mjs`, `cohort-009.mjs`, `FREEZE.json`, `personas.mjs` |
| `web/src/onboarding.tsx` | 주제 동의 접기, 프로필 변경 시 `retireLifeRefs` |
| `web/src/privacy.ts` | 폐기 목록 `nowhere.retired.v1`, `retireWhere`, `retireLifeRefs` |
| `web/src/save.ts` | 폐기 해시 세이브 거부 |
| `web/scripts/verify-009.mjs` | 브라우저 검증 |

실행 순서: `node --test test/*.test.mjs`(005 폴더) → `node run-009.mjs` → `node regress-005.mjs` → `node cohort-009.mjs`(009 폴더). `run-009.mjs`는 `runs/v0.3.0`을 지우고 다시 쓰므로 회귀와 코호트를 그 뒤에 돌린다. 라이브러리를 바꾸면 `node run-009.mjs --freeze`로 다시 고정하고 `FREEZE.json`의 `previous`에 이유를 적는다.

## 작업 후보

### G1. 관계 이력 필드 (이별 작품의 전제)

MS20은 `held`다. 활성화하려면 사용자가 명시적으로 적는 관계 이력이 필요하다. 결혼 상태 미입력, 배우자 사진 없음에서 어떤 값도 추론하지 않는다.

- `LifeProfile`에 선택 필드 후보: 관계 이력 항목(식별자, 사용자가 고른 상태, 연도, 작품 활용 허락). 상태 어휘는 ChatGPT가 정한다.
- `requires`에 그 필드를 추가하고, 없으면 `life_missing`.
- 활성화 자체는 편집 결정이다. 코드에서 `activation`을 바꾸지 않는다.
- 완료 기준: 필드 없음/있음/허락 없음 세 경우의 엔진 테스트, 화면에서 지우면 폐기되는지 브라우저 테스트.

### G2. 태그 출처

`tag.*` 사실은 모델 추정과 사용자 확인이 섞여 있다. 작품은 출처를 구분하지 않고 변형을 고른다.

- 패키지의 `records`에 변형 선택에 쓰인 사실의 출처(`model_estimate`, `user_confirmed`)를 남긴다.
- 개인화 깊이 보고에서 `conditioned`를 출처별로 나눈다.
- 완료 기준: 비교 묶음 JSON에 출처가 보이고, 커버리지 보고가 둘을 따로 센다.

### G3. 동의 화면 다듬기

현재는 "이야기에 담아도 되는 주제" 접기 안의 토글 셋이다(부모, 배우자, 자녀). 이별은 "아직 고를 수 없다"는 문장뿐이다.

- 거절과 미선택의 차이를 사용자에게 설명할지, 같은 것으로 둘지 결정을 받는다(엔진은 같게 취급한다).
- 동의를 거두면 그 주제의 패키지가 폐기된다는 것을 토글 옆에서 알린다.
- 접근성: 버튼의 `aria-pressed`는 있다. 키보드 순서와 스크린 리더 문구를 점검한다.
- 화면 문구는 ChatGPT 검토를 받는다. 최종 연출 전 문구에 제목의 이중 의미를 넣지 않는다.

### G4. `conditioned` 지표 보강

`conditioned`는 장면 변형이 하나라도 `when`으로 골라졌다는 뜻이다. 문장이 사용자에게 맞는다는 증거가 아니다. 생애 정보가 없는 사용자의 개인화는 전부 이것이다.

- 변형이 몇 비트에서 갈렸는지, 바뀐 문장 수를 패키지별로 센다.
- 같은 작품의 두 사용자 조립본 사이 문장 차이 비율을 보고에 넣는다.
- 완료 기준: 커버리지 보고에 비트 수와 차이 비율 열이 생긴다. 분류 기준을 바꾸면 보고에 적는다.

### G5. 낮은 적용 범위

코호트에서 MS16 2/60, MS17 2/60, MS14 7/60이다. MS22는 54/60이지만 life 0, name-only 13, generic 11로 개인화가 가장 얇다.

- 조건을 넓히는 것은 작품 결정이다. 엔진 쪽에서는 어떤 조건 때문에 빠졌는지(`gated`, `exclusions`) 작품별 집계를 보고에 넣는다.
- 대본 추가가 필요하다는 결론이 나오면 별도 승인으로 넘긴다.

### G6. 자산

[보고서 15절](REPORT.md#15-필요한-자산)의 목록. 개발 단계 제작물만. 사용자별 이미지 생성은 승인되지 않았다.

- 새 배경을 넣으면 `direction-data.json`의 해당 장면 `asset`만 바꾼다. 대본은 바꾸지 않는다.
- 라이선스와 출처를 자산마다 기록한다.

### G7. `lifeRefs`가 없는 이전 패키지

009 이전(008, 008-A)에 브라우저에서 만든 로컬 패키지에는 `lifeRefs`가 없다. 지금은 그런 행에만 이전 규칙(프로필 값 비교)을 적용한다.

- 이전 규칙이 넓게 폐기하는지 좁게 폐기하는지 테스트로 고정한다.
- 이전 패키지를 다시 조립해 `lifeRefs`를 채우는 이행을 할지 결정을 받는다. 이미 플레이한 장은 다시 쓰지 않는다.

### G8. 스키마와 고정 자료

- `nowhere.story-definition/0.1`에 009 필드(`theme`, `consent`, `activation`, `requires`, `lifeBind`, `stagePolicy`, `slots[].undated`)의 JSON 스키마를 추가하고 컴파일 단계에서 검사한다.
- `personas.mjs`의 P1–P14를 테스트 고정 자료로 옮긴다. 작품 점검이 테스트에 들어가도록 `check.mjs`의 핵심을 테스트로 만든다.
- 자녀 나이는 출생 연도만으로 계산한다. 생월이 생기면 정확한 나이를 계산하고 대본의 "무렵"은 그대로 둔다(대본 변경은 별도 승인).

## 하지 않는 것

런타임 서사 LLM, 새 모델 다운로드, 유료 API, 사용자별 이미지 생성, 서버·DB, 개인정보 외부 전송, 정식 배포, 전면 UI 개편, 대규모 엔진 재작성. `runs/v0.1.0`, `runs/v0.2.0`은 지우거나 덮어쓰지 않는다. `run-009.mjs`는 `runs/v0.3.0`을 다시 쓰므로, 009 기준선이 커밋된 뒤의 새 실험은 출력 폴더를 새 버전으로 바꿔 돌린다.
