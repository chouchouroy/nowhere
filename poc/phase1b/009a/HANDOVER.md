# NOWHERE-009-A 인수인계 지시서 (작업 중단 시점)

아래는 작업을 넘긴 시점의 기록이다. 후속 수정과 검증 결과는 [009-A 보고](REPORT.md)에 있다.

작성: Claude Opus 5.5, 2026-12-08. 토큰 한도 때문에 중단했다. **커밋하지 않았고 푸시하지 않았다.** 기준 커밋은 `24c3f77`이다.
작품성과 개인화 체감은 REVIEW REQUIRED다. 아래의 어떤 것도 품질 통과를 뜻하지 않는다. ChatGPT 독립 검토 전에는 다음 단계로 가지 않는다.

## 1. 끝난 것 (작업 트리에 있음, 미커밋)

### 대표작 네 편 (저작 완료, 엔진 조립·검증 통과)
| 대표 | 작품 | 파일 | 대신하는 작품 | 저작용 사용자에서 검증 |
|---|---|---|---|---|
| A 자기 삶 | MS23 「청중 한 명」 1.0.0 | `005/library/stories/MS23.json`, `variants/MS23.scene` | MS12 | FA1, FA2, FC1, P4, P8, P12 |
| B 부모 | MS24 「말버릇」 1.0.0 | `MS24.*` | MS15 | FB1, FB2, P6, P8, P11, P12 |
| C 자녀 | MS25 「키 재기」 1.0.0 | `MS25.*` | MS16, MS17 | FC1(본인 사진 포함), FC2, FC3, P5, P13 |
| D 배우자 | MS26 「같은 해, 다른 곳」 1.0.0 | `MS26.*` | MS18, MS19 | FD1, FD2, P5, P14 |

- `supersedes`는 대표작이 그 사용자에게 **조립될 때만** 옛 작품을 새로 권하지 않는다. 옛 작품은 라이브러리에 남는다. MS20은 계속 held다.
- 기존 작품 수정: MS15 0.1.2("사진에는 아이가 없다" 단정 삭제), MS16 0.1.2(장소군에 안 맞던 공통 문장을 장소별로 나눔).

### 엔진 최소 호환 변경 (`005/engine`)
- `play.mjs`: 프롤로그 선택 플래그가 이후 모든 장과 피날레에 전달된다(`carriedFlags`). `compareChoicePlay`가 첫 선택지가 아닌 경로 뒤에 숨은 선택도 비교한다.
- `text.mjs`: 토큰 `marriage.after`(결혼 연도 − 사진 연도), `kid.myYear`(사용자가 아이의 그 나이였던 해).
- `match.mjs`: `applySupersedes`. `assemble.mjs`: `lifeBind.kidSlots`와 `needsKid`. `birthEra` 조건은 `subject.birthDate` 참조를 남긴다.
- regress-005는 앞선 실행에서 v0.2.0 네 패키지가 동일했다. **마지막 수정 뒤에는 다시 돌리지 않았다.**

### 도구와 결과 (`poc/phase1b/009a/`)
- `personas.mjs`: FA1–FD2. 작품과 같은 저자가 썼다. 독립 코호트가 아니다.
- `check.mjs MSxx`: 모든 저작용 사용자에 대해 조립과 검증을 한다. `playpath.mjs MSxx 사용자 flag=opt,... [장순서]`: 실제 재생 엔진으로 한 경로를 재생한다.
- `run-009a.mjs`: `runs/v0.4.0/flagships/`(작품별 사용자 대본, 재생 경로 5개씩, 같은 사용자·다른 선택과 같은 선택·다른 사용자의 줄 차이)와 `runs/v0.4.0/coverage.{md,json}`(005/009/009-A 비교)을 만든다.
  - 마지막 실행 결과: 라이브러리 해시 `dc7c2894…`. 모든 대표작 패키지가 검증을 통과했다. 플레이 커버리지는 A/B/C 3/3, D 20/20, P 14/14, F 9/9이다. 009에서 플레이할 수 있었는데 009-A에서 못 하게 된 사용자는 없다.
  - `--freeze`는 아직 실행하지 않았다(`009/FREEZE.json`은 그대로).
- 테스트 `005/test/engine-009a.test.mjs`(8개): 프롤로그 전달, 두 토큰, kidSlots, supersedes, 주제 거절, 숨은 선택 비교, 지역 플래그 lint.
  - `node --test --test-concurrency=1 test/*.test.mjs` → 64/64 통과.
  - 병렬 기본 실행은 간헐적으로 1개가 실패한다. 각 테스트 파일이 같은 라이브러리를 동시에 `compileLibrary`로 다시 쓰는 경합으로 추정하며, 확인하지 않았다.

### 웹 (미빌드)
- `web/src/bundle.ts`에 MS23–MS26을 넣었다.
- `web/src/direction-data.json`에 MS23–MS26 연출을 넣었다. 기존 배경을 임시로 썼고 최종이 아니다.
- **tsc, build, 브라우저 플레이는 하지 않았다.** `catalog.ts`에 대표작 샘플은 아직 없다.

## 2. 남은 일 (순서대로)

1. **lint가 찾은 죽은 분기를 고친다.** 다른 장에서 정한 플래그를 `of` 없이 읽어서 문장이 절대 재생되지 않는다.
   - 실제 확인: MS22 「이번에도…」 줄이 나오지 않는다.
   - 대상: MS14 finale `after`(photo 슬롯), MS17 finale `last`(meal), MS18 finale `far`(first)·`close`(second), MS22 `keep.second`의 `first`(first 슬롯)와 finale의 `first`, `second`, `lost`.
   - 고치는 법: 해당 구간의 `{"flag": X` 를 `{"of": "<슬롯>", "flag": X` 로 바꾸고, 버전을 0.1.x 올리고 헤더 주석에 남긴다.
   - MS01(005 기준선, v0.2.0 패키지 동일성 유지)과 MS20(held)은 고치지 않는다. 고친 뒤에는 테스트의 `KNOWN` 목록에서 빼고 `check.mjs`로 다시 검증한다.
2. `node run-009a.mjs --freeze` → `009/FREEZE.json`을 다시 쓴다(`previous`와 `outDir` 포함).
   - `009/cohort-009.mjs`의 출력 경로를 `freeze.outDir ?? runs/v0.3.0/cohort`로 바꾼다. 그래야 v0.3.0 결과를 덮어쓰지 않는다.
   - `009a/cohort-009a.mjs`를 만든다. `makeCohort`(같은 시드)를 쓰고 005/009/009-A 세 라이브러리를 비교하며 `runs/v0.4.0/cohort/`에 쓴다. 보호 장치 지표(동의 누설, MS20, 거절 후 다른 작품 가능)도 넣는다.
3. `009/regress-005.mjs`를 다시 실행한다. v0.2.0 네 패키지가 동일해야 한다.
4. 웹 작업:
   - `catalog.ts`에 대표작 샘플을 넣는다. `runs/v0.4.0/flagships/MS23-FA2.json`, `MS24-FB1.json`, `MS25-FC1.json`, `MS26-FD1.json`을 쓰고 기존 009 항목처럼 import한다.
   - `cd web && npx tsc --noEmit && npm run build`를 실행한다.
   - 브라우저로 네 편을 끝까지 플레이한다. 피날레의 실제 사진 공개, 크레디트, `@title`을 확인하고 제목 이중 의미가 일찍 노출되지 않는지 본다(정규식 `/NOW ?HERE|지금 여기|어디에도 없는/`). 결과는 `web/evidence/009a/`에 둔다.
5. 평가 자료 `poc/phase1b/009a/review/`. 대표작마다 아래를 쓴다. 자기 PASS 표기는 하지 않는다.
   - 009 원작과 비교한 전후. 예: MS12↔MS23은 한 장면 만남에서, 아이의 기질·꿈·지우개·진실 선택이 쌓여 발표와 "끝."으로 이어지는 구조로 바뀌었다.
   - 전체 재생 대본: `runs/v0.4.0/flagships/*-play-*.md`
   - 대표 경로와 그 차이: `*-paths.json`
   - 감정선과 클라이맥스의 설계 의도
   - 사진과 프로필의 쓰임: 왜 이 사용자인가, 사진의 역할, 다른 사진이면 무엇이 바뀌는가, 마지막 공개의 의미
   - 에셋 목록
   - 엔진이 지원하지 않는 연출: 화면 분할(MS26), 시점 전환 표시, 카메라 높이 변화(MS25), 소리 빠짐 타이밍, 문틀 연필 줄 타임랩스, 종이 구멍 너머 시점(MS23)
   - 기획서 `005/stories/MS23-audience-of-one.ko.md`, `MS24-habit-of-speech.ko.md`, `MS25-measuring-height.ko.md`, `MS26-same-year-elsewhere.ko.md`도 쓴다. story JSON의 `plan` 경로가 이 파일들을 가리킨다.
6. **독자 우선 자료**는 의도와 평가 메모 없이 대본만 따로 둔다. 예: `review/read-first/MS23.md`.
7. 문서를 고친다.
   - `docs/STORY_AUTHORING.md`: 허구 틀은 대사마다 반복하지 않고 프롤로그와 시점 전환에서 한 번 세운다. 새 필드 `supersedes`, `flagship`, `lifeBind.kidSlots`, 토큰 `marriage.after`, `kid.myYear`, 프롤로그 플래그 전달, 다른 장 플래그는 `of`로 읽는다는 규칙.
   - `docs/CONTENT_ARCHITECTURE.md`, `docs/DECISIONS.md`, `README.md`, `AGENTS.md`(009-A 문단)
   - `009a/REPORT.md`: 완성(플레이 가능)과 미완성을 구분한 표를 넣는다.
8. 전체 회귀를 돌린다: 테스트(직렬), regress-005, tsc와 build, 브라우저. 그 뒤 커밋한다. 커밋 메시지 끝에 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`를 단다. origin/main에 푸시하고 SHA를 보고한다.

## 3. 지켜야 할 것
- 런타임 서사 LLM, 새 모델 다운로드, 유료 API, 개인정보 외부 전송, 배포를 하지 않는다. 개인 사진을 커밋하지 않는다.
- 매칭 조건을 풀어서 커버리지를 올리지 않는다. 이미 플레이한 패키지는 버전 없이 바꾸지 않는다. `runs/v0.1.0`, `v0.2.0`, `009/runs/v0.3.0`은 보존한다.
- FA1–FD2 결과를 독립 검증으로 적지 않는다. Opus가 특정 사용자를 위해 쓴 글을 런타임 개인화로 세지 않는다.
- 민감 주제 보호 문구와 동의·철회 규칙은 그대로 둔다.
- MS26은 배우자의 실제 과거를 정하지 않는다. 플레이어가 고르며 만들고, 성별 대명사를 쓰지 않으며, 만남과 현재 관계를 말하지 않는다. MS24는 부모의 하루를 "아직 누구의 부모도 아닌 사람"의 허구로 둔다. 이 경계를 유지한다.
