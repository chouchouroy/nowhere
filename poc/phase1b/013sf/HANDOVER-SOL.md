# NOWHERE-013-SF-I → Codex Sol 인수인계

2026-12-12. Cursor Grok. 이 문서는 기반 기능이 열어 둔 연결 지점이다. 《사진의 반대편》 장면, 배경, 인물, 조작 유도, 대사창, 엔딩 연출은 아직 없다. PM 검토 전에 이 인수인계만으로 본편 구현을 시작하지 않는다.

## 이미 있는 것

| 영역 | 위치 |
|---|---|
| 프로필 v2 | `poc/phase1b/005/engine/life.mjs`의 `normalizeLife`, `missingRequiredFields`, `focusChild`, `childAgeBand` |
| 작품 선정 | `poc/phase1b/005/engine/story-first.mjs`의 `rankStoryFirst`, `evaluateStoryFirst`, `noSuitableWork` |
| 부분 패키지 | `assemblePartial`. 해시 식별자는 `schemaKind + storyId + packageId + createdAt`이라 사진 연결 뒤에도 같다. 실행기 `sf-0.1.0` |
| 슬롯 | `poc/phase1b/005/engine/photo-slots.mjs`. 저작 슬롯은 `PHOTO_SLOTS_013SF` |
| 연결·재사용·확정 | `bindSlot`, `reuseSlot`, `skipOptional`, `pauseRequired`, `addConfirmation`, `freezeSlot`, `freezePlayed` |
| 늦은 결과 | `acceptPickResult`. 요청 id, 세대, 슬롯, 장면 이탈, 확정, 철회, 중복 |
| 게이트 | `storyFirstGateDecision`는 `waiting` / `ok` / `absent` / `corrupt`를 구분한다. `checkComplete`는 종착 장면, 필수 확인, 실제 사진, 슬롯 id를 본다. 웹 `packageGate`는 `schemaKind === "story-first"`만 이 규칙을 쓴다. 일반 작품은 `legacyPackageGate`가 `waiting`과 `corrupt`를 `absent`로 닫는다 |
| 사진 선택 | `web/src/photo-pick.ts`의 `pickPhotoFromSystem`, `inspectPickedFile` |
| 표시 연출 | `web/src/photo-derive.ts`의 `derivativeStyle`, `renderDerivative`, `recoverUnfilteredDisplay` |
| 원자 저장 | `web/src/vault.ts`의 `commitStoryFirst`. 웹에서는 `web/src/story-first-save.ts`의 `saveStoryFirstAtomic`. 호출은 작업 시작 때의 `epoch`와 `expectedRevision`을 넘긴다 |
| 온보딩 | `web/src/onboarding-flow.tsx`. 기존 `web/src/onboarding.tsx`는 일반 경로 |
| 장면 계약 | `web/src/scene/contracts.ts`. 표시 컴포넌트는 `web/src/scene/PhotoSlotView.tsx` |
| 검증 화면 | `web/src/story-first-harness.tsx`. `?dev#story-first`. 개발 도구라고 화면에 적혀 있다 |

## 013-SF-I-FIX 이후 저장·슬롯 계약

PM 검토 전 본편 구현은 시작하지 않는다. 아래는 기반 안정성 보완 뒤의 호출 계약이다.

### 호출

- 사진 없는 시작은 `reachSlot(pkg, "slot.homework")` 뒤 `saveStoryFirstAtomic`으로 저장한다. 도달했지만 아직 고르지 않은 필수 슬롯의 게이트는 `waiting`이다. `loadStoryFirstPackage`와 `resumeStoryFirst`는 `ok`와 `waiting`을 연다. 삭제·철회·없는 사진은 `absent` 또는 `retired`라 같은 선택 지점으로 열리지 않는다.
- 저장은 비동기 작업이 시작될 때 읽은 `epoch`와 그 시점의 `expectedRevision`을 그대로 넘긴다. 저장 직전에 세대 번호를 다시 읽어 오래된 행에 붙이지 않는다. `commitStoryFirst`는 트랜잭션 안의 현재 revision이 기대값과 같아야 쓰고, 성공하면 revision을 1 올린다. 오래된 탭의 쓰기는 `stale`이다. 호출자는 최신 패키지를 다시 읽고 화면을 그 상태로 되돌린다.
- 새 표시본만 `photoWrite: "create"`와 `meta.origin: "story-first"`로 넣는다. 기존 보관함 사진은 `source: "vault-reuse"`, `photoWrite: "none"`이다. 기존 행의 메타와 제외 상태는 덮어쓰지 않는다.
- 사진 선택 중 장면을 떠나거나 동의를 철회하면 `acceptPickResult`가 늦은 결과를 거절한다. 이미 확정한 사진보다 이른 `requestSeq`는 `bindSlot`이 `stale_request`로 거절한다.
- IndexedDB 저장이 성공하고 `nowhere.sf.play.v1` 미러만 실패하면 `{ ok: true, mirrorFailed: true }`다. 진행은 IndexedDB가 권위다. 미러가 없으면 `resumeStoryFirst`가 Story-first 패키지를 찾아 미러를 다시 쓴다. IndexedDB 저장 자체가 실패하면 이전 패키지와 revision을 그대로 둔다.
- 다른 탭의 삭제·철회는 `BroadcastChannel("nowhere.privacy")`와 `storage`로 현재 플레이 화면이 받는다. 표시를 멈추고 `releasePhotoUrls`로 blob URL을 해제한다. 엔딩도 같은 게이트를 다시 본다.
- 작품 기록만 지울 때는 `deleteStoryFirstPackage`다. 사진은 지우지 않는다. `cleanupOrphanStoryFirstPhotos`는 `meta.origin === "story-first"`이고 어떤 패키지도 참조하지 않는 표시본만 지운다.

### 슬롯과 완결

- `bindSlot`은 사진을 연결할 때 `confirmationComplete`를 통과해야 `bound`가 된다. 필수 질문의 값이 허용 목록 안에 있어야 한다. `together`는 `q.shooter`와 `togetherBoth`가 필요하다. `unknown`은 답으로 남고, 확인된 사실로 바꾸지 않는다. 여러 자녀의 숙제는 중심 아이 id가 `childIds`에 있어야 한다.
- `canAdvanceFrom(pkg, "slot.homework")`가 참일 때만 S1을 떠난다. 사진이 없는 필수 장면에서 이후 장면이나 완결로 가지 않는다.
- `checkComplete` / `completeGate`는 `progress.sceneId`가 `E1` 또는 `done`이고, 관점의 필수 슬롯이 실제 저장 사진과 유효한 확인을 가져야 한다. 없는 슬롯 id, 다른 실행기 버전, 깨진 스키마는 실패한다. 선택 슬롯 `slot.childTook`와 `slot.childhood`는 연결되면 같은 사진 id로 저장되고, 재접속 뒤 필터 없는 표시본으로 보여 준다. `freezeAt`이 `S1-end`가 아닌 선택 슬롯은 연결 또는 건너뛰기 때 잠근다.
- 온보딩은 저장된 결혼 이력을 현재 혼인으로 바꾸지 않는다. `status`가 없으면 `unanswered`다. `declined`만 `undisclosed`, `not_applicable`은 그대로다. 쌍둥이 `unknown`은 `children.twinRelation: "unknown"`이고 일반 추천에서 `twins_unconfirmed`다. 이미 답한 항목은 다시 묻지 않고, 출생 연도 입력란은 필수 화면에 두지 않는다. 저장된 출생 연도와 연령대가 충돌하면 그 항목은 미완료다.

### 오류

| 결과 | 의미 | 화면 |
|---|---|---|
| `stale` | epoch 또는 revision이 작업 시작 값과 다름 | 최신 저장을 다시 읽고, 이번 쓰기는 버린다 |
| `quota` | IndexedDB 용량 부족 | 이전 진행을 유지하고 알린다 |
| `mirrorFailed` | IndexedDB는 성공, localStorage 미러 실패 | 진행은 확정한다. 다음 이어하기가 미러를 복구한다 |
| `waiting` | 필수 사진 선택 전 | 같은 슬롯만 연다 |
| `absent` | 연결했던 사진이 없음 | 작품을 열지 않는다 |
| `retired` | 철회·삭제 저널 | 작품과 사진 표시를 멈춘다 |
| `confirmation` / `focus_missing` / `bad_slot` / `not_ended` | 확인·슬롯·종착 조건 실패 | 완결로 넘기지 않는다 |

### 검증과 한계

수정 전 Chrome에서 사진 없는 S1 저장 뒤 새로고침은 온보딩으로 돌아갔다. 수정 뒤 같은 경로는 S1 사진 선택으로 이어진다. 자세한 결과는 `REPORT-013SF-I-FIX.md`다. 단위 테스트는 `engine-013sfi.test.mjs`와 `engine-013sfi-fix.test.mjs`다. 브라우저 검증은 `web/scripts/verify-013sfi.mjs`, `web/scripts/verify-013sfi-fix.mjs`와 `web/evidence/013sfi-fix/`다. iOS, Android, HEIC, 실기기, 본편 냉독은 하지 않았다.

## Sol이 붙일 자리

1. `web/src/scene/`의 `SceneStage`, `DialoguePager`, `HintLayer`, `EndingMark`는 타입만 있다. 본편 UI는 여기에 만든다. 검증 하니스의 장면 화면을 작품 화면으로 바꾸지 않는다.
2. 부분 패키지의 `pkg.slots`, `pkg.slotBindings`, `pkg.flags`, `pkg.progress`, `pkg.storyInputs`, `pkg.frozenScenes`를 장면 그래프가 읽는다. 이미 `playedSceneIds`에 있는 장면의 `frozenScenes` 스냅샷은 다시 쓰지 않는다.
3. `slot.homework`는 S1 끝에서 `freezePlayed(pkg, "S1")`로 잠근다. S4의 `q.trace`, `q.place`, `q.call`, `q.back`은 `addConfirmation`으로만 더한다. 사진을 교체하지 않는다.
4. `slot.print`, `slot.memory`, `slot.exhibit`, `slot.credit`은 `reuseOf: slot.homework`다. `reuseSlot`이 같은 `photoId`를 돌려준다.
5. `slot.childTook`는 선택이다. 건너뛰면 `skipped`. `slot.childhood`는 부모 주제 동의가 있을 때만 슬롯이 생기고, 사진이 있는지는 묻지 않은 채 고르기 기회를 먼저 준다.
6. `slot.seen`은 C 관점 필수 슬롯이다. `held: true`라 초기 `slotsForPerspective`에 들어가지 않는다. C를 일반 추천에 넣지 않는다.
7. 엔딩의 마지막 사진은 `derivativeStyle("none")` 또는 `PhotoSlotView`의 `unfiltered`다. 글, 날짜, 촬영자, 표지를 올리지 않는다. 고품질 회화·애니메이션 변환은 호출하지 않는다.
8. 이야기 안 이름, 호칭, 뒷면 한 줄은 `pkg.storyInputs`에만 둔다. 프로필로 옮기지 않는다.
9. 조작 화면의 대체 버튼, 키보드, 스크린리더, 동작 줄이기는 그 화면에 둔다. 설정 메뉴에만 숨기지 않는다.
10. 개발 경로는 `App`의 `storyfirst` 화면이다. 일반 카탈로그와 `bundle.ts`에는 013sf를 넣지 않았다.

## 지원하는 매칭

- P: 자녀 동의 `granted`, 자녀 있음, 중심 아이 `preschool`.
- GEN: P이면서 부모 동의 `granted`. 유년 사진은 나중에 사용자가 고른다.
- 사용자의 `siblings`는 이 작품에서 쓰지 않는다. 자녀가 둘 이상이면 `childrenAreSiblings`다. 중심 아이는 사용자가 고른 `focus`만 쓴다. 한 명일 때만 그 아이가 중심이다.
- 초등 1–2, C, 그 밖 연령, 쌍둥이·같은 반은 `evaluateStoryFirst`가 `supported: false`다.

## 원고 보완 조건

b33c63b 원고는 동결이다. 기반 코드가 대사를 고치지 않았다. Sol은 아래를 본편 데이터에 반영하고, 대사 문장을 임의로 줄이거나 바꾸지 않는다. 변경이 필요하면 별도 변경표와 PM 승인이 먼저다.

- S3 `hw=byOther`에도 「호칭은 찍었지」가 남아 있다. `together`와 `self`·`unknown`에도 타인 촬영을 확정하는 대사가 남아 있다. S4의 모든 갈래에 「그날 나는 이 앞에서 휴대전화를 들고 있었다」와 나의 흔적, 부름 기억, 뒷면 촬영자가 남아 있다. 촬영자로 자신을 쓰는 것은 `byMe` 또는 확인된 `self`뿐이어야 한다. `byOther`와 `unknown`의 질문, 대사, 크레딧, 나중 회수는 분리한다. 셀프타이머·삼각대처럼 `q.shooter`에 맞지 않으면 미확인이다.
- `q.album`의 `childOnly`는 찾기 어려웠다는 뜻만이다. 「거의 없다」로 자동 확정하지 않는다. 기반 코드는 그 답을 자동으로 넣지 않는다.
- `hw=together`는 중심 아이와 사용자가 함께 나왔는지를 따로 확인한다. 하니스는 `togetherBoth`로 받아 둔다. 미소, 시선, 촬영 장치, 팔, 사람, 날짜는 확인 없이 단정하지 않는다.
- S4 `back=memory`의 `callSource=imagined`는 대본의 선택과 VARIANTS의 숨김이 충돌한다. 숨김이 우선이다. 창작한 부름을 실제 기억으로 기록하지 않는다.
- `slot.homework` 확정 뒤 S4에서 더하는 확인값은 별도 출처다. `addConfirmation`이 그 자리다. 기존 사진을 바꾸지 않는다.
- S8 유년 촬영자의 `studio` / `unknown` / `undisclosed`, 무인 촬영 가능성, C의 `now` / `self` / 성인 사진 / 부모 동의 없음은 서로 다른 분기다. 확인되지 않은 카메라, 연대, 시선을 추정하지 않는다.
- S7에서 아이가 찍는 사진은 이야기 속 가상 컷이다. S8의 실제 과거 사진과 섞지 않는다. E2는 웃음과 촬영자가 확인되지 않았으면 S7의 아이 말을 실제 사진에 붙이지 않는다. 다른 자녀의 실제 목소리를 흉내 내지 않는다.
- E3를 건너뛰는 것과 자녀 관점의 필수 `slot.seen`을 같은 일로 보지 않는다.
- C는 지금의 자기 사진만으로 부모의 사랑을 증명하지 않는다. 부모 동의가 없으면 부모 장면에 들어가지 않는다.
- 초기 대상은 저작된 유치원 P/GEN뿐이다. 실제 나이와 가상 역할, 호칭, 양육 관계가 맞을 때만 쓴다. 초등, 자녀 C, 조부모 등 미검증 변형은 별도 냉독과 PM 확인 전에 일반 추천하지 않는다.
- 제목 문구 「전부, 여기 있다.」는 구현 후 사용자 평가용으로 채택되어 있다. 제목 뒤에 후일담을 두지 않는다. 필수·선택 사진과 대사를 짧은 문장으로 대체하지 않는다.
- 현재 실제 사진의 표시본은 필터 없는 1600px JPEG다. 카메라 원본 파일이 아니다. 고품질 애니메이션화는 목표로 남기되, 채택되지 않은 모델은 호출하지 않는다.

## 테스트

013-SF-I 단위 테스트는 `poc/phase1b/005/test/engine-013sfi.test.mjs`이고 브라우저 검증은 `web/scripts/verify-013sfi.mjs`와 `web/evidence/013sfi/`다. 안정성 보완은 위 「013-SF-I-FIX 이후 저장·슬롯 계약」과 `REPORT-013SF-I-FIX.md`를 본다. 실기기와 본편 냉독은 하지 않았다.
