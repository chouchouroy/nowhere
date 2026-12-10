# NOWHERE — PM 검토 이력

2026-12-10 초기 복원 및 이후 누적. 개발자 자체 보고와 PM 승인 분리. 브라우저 직접 재실행하지 않은 검토는 정적 검토로 명시.

## 2026-12-10 — dev/main 자동 배포 차단
사용자 결정(2026-12-10): NOWHERE의 dev/main Git push에 따른 Vercel 자동 배포를 금지한다. 저장소 루트와 web/vercel.json의 git.deploymentEnabled에서 두 브랜치를 false로 유지한다. 수동 배포는 사용자 별도 승인 시에만 수행한다. dev가 생성되면 최신 main의 설정을 포함해야 한다. 다른 브랜치 정책 및 기존 CI는 변경하지 않는다.
GitHub 설정 커밋 web 1f39989, 루트 f92bceb. NOWHERE Vercel 프로젝트 조회 불가, 실배포 검증 미완료. 기존 배포/앱 코드/CI 변경 없음.

## 2026-12-10 — GitHub PM 연속성
사용자 요청: 세션이 바뀌어도 진행·결정·지시·아이디어를 GitHub에서 이어받을 수 있도록 PM 전용 문서 관리. 이전 쓰기 403의 원인 미확정. 이번 일반 ChatGPT 세션에서 docs/pm/README.md 생성 성공 c92e124cf35f0c77e5053d533e0d5f020cbb9258, 재조회 성공. 사용자 GitHub 설치 앱에 code read/write, All repositories 표시. 과거 읽기 전용 단정 정정. 지속 갱신 규칙: [README](README.md).

## 2026-12-10 — 사진의 반대편 감정 축 기록
사용자 요청: 아이 사진에 남지 않은 촬영자의 젊음과 아쉬움, 자기 유년 사진을 찍던 부모의 사랑과 젊음, ‘사진에 남은 아이가 웃을 수 있었던건, 웃고있는 당신이 앞에 있었기 때문이다’. [STORY_CONCEPTS](STORY_CONCEPTS.md)에 원문과 부모/자녀 양방향 작품 후보·연출·동의 및 사실 보호 기록. 013 Opus 우선 검토, 011 연출 참고. 사용자가 010-C-A Grok 진행 중이라고 보고했으므로 현 기술 작업 범위/게이트는 변경하지 않음. 신규 작품 및 기존 대본 수정 미착수.

## 010-D — 시각 실험 및 경합 수정 승인, 변환 미채택, 011 지시
SHA ac44cdea8cc1d9bed17f90d14d686cfcd1cdda35. [보고](../../poc/phase1b/010/REPORT-010D.md), [011 인수인계](../../poc/phase1b/010/HANDOVER-011.md), RUBRIC, 실제 이미지 표본(해변 paint/line/AnimeGAN, 서울 광장 AnimeGAN, 거리 crossfade, 실내/야간/모바일 시안), onboarding/vault/privacy/verify-010d/direction/SCENE_DIRECTION/App 정적 확인. 개발자 평가 각4 목표: grade5/1/3, paint4/2/2, line4/2/2, AnimeGAN4/4/3. NPR 효과는 흐린 사진에 가깝고 게임 세계와의 전환이 약함. AnimeGAN 하늘/색면은 개선되나 세부·게임 조화 및 권리 부족; 연구 출력, 제품 제외. White-box 미실행/NC-SA. 전체24장 개별 검토나 직접 모델/브라우저 재실행 아님. 010-D가 보고한 epoch 재획득 경합 실제 수정 코드 확인(기대 epoch 불일치 abort, own transaction 반환 epoch만 전달); storage 함수 검사2/2, 루트110/110, A12/B10/C4/CB5 및 tsc 개발자 보고. GPU 메모리/전화기/카메라 원본 미검증. 파생 캐시 계약만, 제품 연결 안 함. 두 vercel.json false 확인. PM 판단: 실험 종료/후보 미채택 및 좁은 경합 수정 승인, 추가 모델 탐색 보류. 011 Sol 대표작 MS23–26 전용 연출·독자 아트·음악·사진 몰입형 공개, 사실/허구/철회·접근성·세로 화면 보호. 실제 사진은 무변환 표시용 사본, 선택적 grade 연출만. 실제 작품성/출시 미승인. [지시](NEXT_TASK.md).

## 010-C-B — 모델 비의존 기술 경로 승인, 010-D 지시
SHA 39b10f87ca034c3c0406219df121626f5f325c59. [보고](../../poc/phase1b/010/REPORT-010CB.md), 변경 목록, play-facts, 신규 테스트, onboarding, verify-010cb, 결과 JSON, run-010cb/brief, vault/privacy 및 인수인계 정적 확인. 직접 실행 아님. 일반 새 게임 모델 호출/다운로드 없음, 확인 3장/더보기/건너뛰기, 사용자 확인 사실 필터, 기존 캐시/세이브 보존. 루트108=25+83, 이전105=25+80 및 80은 005만, 삭제 아님. 개발자 보고 12+10+4+5 브라우저, tsc 통과. 합성 60/60 사진 참조, 확인0 life/conditioned35, 확인1 42, 확인3 51, 기준54; 확인0 MS22 32, 이름/범용25. 26 정의 중25 비보류, 무확인 조립10; 과거 18 표기를 전체 활성 정의 수로 사용하지 않음. 실제 모바일/카메라 원본 및 실제 사람 개인화/작품성/출시 미승인. 013에 콘텐츠 다양성/무장소 변형/감동 저작 과제, 011에 내부 미분류 문구의 영화적 공개 개선. 이전 commit() clockAfter 재획득 경합 가능성(정적, 미재현) 좁은 테스트 010-D에 포함. 두 vercel.json dev/main false 보존 확인. 추가 인식 모델 탐색 종료. 010-D 실제 화풍 변환 PoC, NPR 우선 비교 및 제한적 모델, 권리/시각 출력/원본 보존/모바일/캐시/철회 검증 후 PM 채택, 011 통합 미승인. [지시](NEXT_TASK.md).

## 010-C-A — 실험 완료 승인, 모델 품질 실패, 모델 비의존 PoC 지시
SHA 6dd1f31415fb287b9d3b70f00cfb2ad39e127c6e. [보고](../../poc/phase1b/010/REPORT-010CA.md), 변경 파일, GATES, dev-caption, map-rules, score-captions, score-smol-dev/score-florence-new, 기존 recognize/onboarding/match/profile 정적 확인. 직접 실행 아님. Florence WebGPU 실제 생성, 홀드아웃 precision 0.556/coverage 0.367, dev coverage 0.402, 신규 0.538/0.295; Smol256M JSON 0, 자유 캡션 0.800/0.204, 신규 0.500/0.136; 사전 0.90/0.60 미달. 500M 3장, SigLIP tokenizer 호환 실패. 현 후보 불채택, 실제 모바일 미검증. 키워드 매핑 및 제한 어휘 택소노미 한계로 모든 모델 품질의 일반화 금지. 제품 CLIP 그대로, 보고상 80/80 엔진·12/12·10/10·4/4·tsc 통과; 이전 105와 다르므로 전체 명령/범위 복원 요청, 삭제된 엔진 테스트는 해당 커밋 변경 목록에서 발견되지 않음. PM 판단: 모델 추가 탐색 중단, 010-C-B에서 일반 신규 흐름의 불합격 CLIP 추론/미확인 캐시 배제 및 메타데이터·선별·선택적 최소 확인·실사진 기반 매칭 PoC. 기존 저장/철회/동의 보호. 출시 및 장기 기술 선택 미승인. 다음 010-D는 검토 후. [지시](NEXT_TASK.md).

## 010-C — 안정성 개선 승인, 이미지 품질 실패, 010-C-A 지시
SHA 633131d10edb82f293e7f3559d5ccaf2ef0f464f. 원격 커밋, [보고](../../poc/phase1b/010/REPORT-010C.md), GATES, dev-eval, probe-siglip, observation-merge, privacy/vault 관련 코드, 결과 JSON, 010-D 인수인계 확인. 직접 브라우저/모델 실행 아님. 개발자 실행 105/105, 12/12, 10/10, 4/4, tsc 통과. 사진 활용 제외 및 폐기, 확인 필드와 거부 태그·사물 병합, Takeout 제목 확인 개선 승인 범위. 단색 12MP 입력과 16×16 대량 벤치는 실카메라/모바일 성능 아님. CLIP 홀드아웃 장소 정밀도 0.452(14/31), coverage 0.633, 사물 0.065(4/62), 상황 0.400. 목표 0.90 실패. 최종 모델로 채택하지 않음; 현재 로더 자체는 아직 바뀌지 않음. SigLIP2 0장 실행/토크나이저 오류는 호환 실패, Florence-2/SmolVLM 미실행은 품질 실패 아님. 공식 Florence-2 ONNX 직접 호출 예제 및 HuggingFaceTB SmolVLM 웹 벤치마크 존재 확인. PM 판단: 010-C-A 한 차례 추가, 분류 API에 캡션을 억지로 끼우지 않고 격리 실험/사실 분리/동일 평가/실기기 확인, 기준 미달이면 모델 비의존 대안 비교. 010-D는 보류. [지시](NEXT_TASK.md). 실제 개인화/작품성/출시 미승인.

## 010-B — 기술 범위 승인, 제한 및 잔여 확인
SHA ce7bda0aa96b7f605ee4fd54847a4d83ff986024. REPORT-010B, HANDOVER-010C, 결과 JSON, privacy.ts, photos.ts, recognize.ts, import-policy.mjs, import-photos.ts, onboarding.tsx, vault.ts, save.ts, personalize.mjs 원격 정적 확인. 102/102 엔진, 10/10 브라우저, 12/12 경합은 개발자 실행. 무사진/실존 패키지 및 blob 확인 개선, 로컬 폴더/Takeout 승인 범위. Google Photos OFF 승인(정책 허용 미확정). 실제 앨범/모바일 미검증, 5,000장 16×16 합성 결과를 실사진 성능으로 보지 않음. 표시용 1600px JPEG만 보관. 기존 작품에 쓰인 사진 활용 제외가 blob 실존 검증을 통과할 가능성, Takeout title 누락의 보고 불일치, userLocked의 전체 잠금은 010-C에 회귀 및 수정 지시. 직접 재현/테스트 재실행 아님. 이미지 모델·개인화 체감·작품성/출시 미승인. 다음 010-C.

## 사진 스타일 변환 — 사용자 제안
실제 사진을 애니메이션풍 배경으로 적절히 활용하면 감동 강화. 010-D PoC 추가, 011 통합. 후보/원본 보존/상업 이용/모바일 성능/파생 삭제 검증. 아직 특정 모델 채택 없음. 사진 전부/장면 전부 변환하지 않음. [NEXT_TASK](NEXT_TASK.md).

## 서사 철학 승인
SHA aecab02e3846bec9ec19f9255eacdfccfc340dc2. 원격 커밋과 두 원문 확인. 돈 중심 대신 시간·노력·정성·사랑·경제적 자원·감정에 대한 공감. 실제 삶을 평가하지 않고 가치 발견. 가족 희생만 가치로 보지 않음. 기존 대본 변경 없음. [원문](../STORY_PHILOSOPHY.md).

## 010-A — 보고된 경합 수정 승인
SHA 56622e0b8122e95ac825ccdfec9a171a998a425b. 보고/전후 JSON/실제 vault·privacy·save·onboarding·App·테스트 확인. 1/12→12/12 경합, 98/98, 대표작 4/4 (에이전트). 작업 시작 세대 고정, 원자적 프로필/패키지 철회와 IDB 저널. 패키지 실존 검증을 010-B로 이관. 복제본 표시 지연/모바일 미검증. 정적 검토.

## 010 — 일반 기능 승인, P0는 010-A 이관
SHA 611eda3a8a047f819ce1703c70f202e16e0e6c22. 필드 출처, 관계 이력(콘텐츠 미사용), 동의, 추천 복귀, 번들/세이브 개선. 세대 재획득/프로필 선저장/폐기 저널/await 경합 발견 및 수정 지시. MS24/25 1.0.1 연결 문장만 수정. 98/98 보고. 실제 작품성 REVIEW REQUIRED.

## 009-A — 대표작 개선 승인
SHA 16f290c5e0f8a6960451614b7af712b49aaf03c2. 대본/선택 경로/스크린샷/코드 및 보고 정적 확인. 주관적 예비 평가 MS23 4.5/5, MS24 4.5, MS25 4, MS26 3.5; 실제 사용자 평가 아님. 18편 활성, 60/60 합성, 59/60 life/conditioned, 66/66 보고. 반복 배경·작은 사진 카드·전용 연출 부족. 실제 감동/개인화 REVIEW REQUIRED.
## 009 및 이전
009 SHA 24c3f7712b76fbb932799d64e0149c285c5134e0 기술 확장 승인, 문학 평가 009-A 이관. 008-A SHA de01adebd1dfbdd1a9f067520ba13c5853285f77 실제 두 사진 사용자 확인 후 MS01 플레이 성공, 모델 단독 성공 아님. 007 영화적 플레이어, 006 기술 플레이어 승인. 005 개발 저작+런타임 조립 전략 유지. 동결/보고 보존.
