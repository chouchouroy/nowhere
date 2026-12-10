# NOWHERE

NOWHERE는 사용자의 사진과 생애에서 가져온 기억을 무대로 여러 장르의 이야기를 플레이하는 개인화 인터랙티브 비주얼 노벨이다. 한 번의 선택이 하루를 바꿀 수도 있고, 오래 떨어져 있던 생애 구간이 하나의 이야기로 이어질 수도 있다.

초기 플랫폼은 웹이다. 장기 플랫폼은 웹과 Android, iOS다. 주요 사용자는 한국어 사용자다.

작품마다 궁금증, 관계, 웃음, 설렘처럼 플레이를 이어 가는 힘이 다르다. 자신의 삶을 다른 관점에서 보게 되는 감정은 작품의 목적이며, 초반에 직접 설명하지 않는다. 그 시선은 [서사 철학](docs/STORY_PHILOSOPHY.md)에 있다.

## 프로젝트 매니저 인수인계

ChatGPT PM의 최신 진행 및 승인 상태는 [PM 운영](docs/pm/README.md), [현재 상태](docs/pm/STATUS.md), [다음 작업](docs/pm/NEXT_TASK.md), [검토 이력](docs/pm/REVIEW_LOG.md)을 참조한다. 과거 단계 안내보다 최신 검토 상태를 먼저 확인한다.

## 현재 상태

NOWHERE-010은 같은 18편을 유지한 채 개인정보 철회, 사실 출처, 선택적 관계 이력, 추천과 이어하기를 안정화했다. 010-B에서 일반 게임은 실제 사진 한 장 이상이 있어야 시작한다. 폴더로 가져올 수 있고, Google Photos 직접 연결은 켜 두지 않았다. 010-C와 010-C-A에서 이미지 이해를 다시 측정했고, 제품 모델은 바꾸지 않았다. 010-C-B에서 일반 새 게임은 이미지 인식 없이, 사용자가 확인한 정보와 사진의 날짜만으로 작품을 고른다. 010-D에서 사진 화풍 변환을 비교했고 채택하지 않았다. 일반 게임은 표시용 사진을 그대로 쓴다. 개발용 샘플은 주소 끝에 `?dev`를 붙였을 때만 타이틀에 나온다. 부모·자녀·배우자 작품은 해당 주제를 허용했을 때만 고른다. 작품성과 개인화 체감은 REVIEW REQUIRED다. [010-D 보고](poc/phase1b/010/REPORT-010D.md) · [010-C-B 보고](poc/phase1b/010/REPORT-010CB.md) · [010-C-A 보고](poc/phase1b/010/REPORT-010CA.md) · [010-C 보고](poc/phase1b/010/REPORT-010C.md) · [010-B 보고](poc/phase1b/010/REPORT-010B.md) · [010 보고](poc/phase1b/010/REPORT.md) · [009-A 보고](poc/phase1b/009a/REPORT.md)

Phase 1 실험 단계다. NOWHERE-009는 개발 단계에 저작한 Master Story 열두 편(MS11–MS22)을 더했다. 열한 편이 활성이고 이별 주제 작품 하나는 보류다. 부모, 배우자, 자녀 작품은 사용자가 그 주제를 허락했을 때만 고른다. 사진 한두 장, 가족 정보 없음, 날짜 없는 사진으로도 할 수 있는 작품이 넷 있다. 생애 정보를 바꾸거나 지우면 그 값을 쓴 작품만 이어할 수 없게 된다. 작품성과 "내 이야기" 체감은 REVIEW REQUIRED다. [스토리 저작 규격](docs/STORY_AUTHORING.md) · [009 보고](poc/phase1b/009/REPORT.md) · [009 화면](web/evidence/009/README.md)

NOWHERE-008-A는 생년월일과 사용자가 고른 사진을 이 브라우저에서 확인하고, 맞는 작품이 있을 때만 조립해 재생한다. 사진과 프로필은 기기 안에서 지울 수 있다. 맞는 작품이 없으면 그렇게 말한다. 개발용 샘플은 007의 합성 조립본 네 개와 009의 비교 조립본 아홉 개다. 작품성과 개인화 체감은 REVIEW REQUIRED다. 일반 사용자 대상 출시는 승인되지 않았다. [사진 파이프라인](docs/PHOTO_PIPELINE.md) · [008-A 화면](web/evidence/008a/README.md) · [007 검증 및 화면](web/evidence/007/README.md)

로컬에서 게임을 연다.

```
cd web
npm install
npm run dev
```

브라우저 주소는 http://localhost:5173/ 이다. 플레이 중 서사 생성 모델 호출은 없다. 타이틀의 새 게임은 프로필과 사진이다. 개발용 샘플은 http://localhost:5173/?dev 의 타이틀에만 있다. 이어하기는 이 브라우저에 저장된 진행을 연다. 처음 사진을 분석할 때 공개 이미지 분류 모델과 런타임 WASM을 내려받는다. 그 요청에는 사진과 프로필을 넣지 않는다. 실행기 규격이 다르거나 개인정보 철회를 확인하지 못하면 저장을 보존하고 오류를 표시한다. 음향은 타이틀 설정에서 켤 수 있다.

기준 문서는 다음이다.

- [AGENTS.md](AGENTS.md)
- [docs/PRD.md](docs/PRD.md)
- [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md)
- [docs/NARRATIVE_DESIGN.md](docs/NARRATIVE_DESIGN.md)
- [docs/STORY_PHILOSOPHY.md](docs/STORY_PHILOSOPHY.md)
- [docs/TECHNICAL_DESIGN.md](docs/TECHNICAL_DESIGN.md)
- [docs/AI_STRATEGY.md](docs/AI_STRATEGY.md)
- [docs/ART_DIRECTION.md](docs/ART_DIRECTION.md)
- [docs/SCENE_DIRECTION.md](docs/SCENE_DIRECTION.md)
- [docs/POC_PLAN.md](docs/POC_PLAN.md)
- [docs/ROADMAP.md](docs/ROADMAP.md)
- [docs/DECISIONS.md](docs/DECISIONS.md)
- [docs/CONTENT_ARCHITECTURE.md](docs/CONTENT_ARCHITECTURE.md)
- [docs/STORY_AUTHORING.md](docs/STORY_AUTHORING.md)

확정된 요구사항, 비교 후보, 미확정 사항은 [docs/DECISIONS.md](docs/DECISIONS.md)에 모아 둔다. 기술 성능 수치는 출처가 있는 외부 자료와 아직 없는 자체 검증을 구분한다.

## 사용자에게 숨기는 것

제목에 후반 반전으로 쓰는 이중 의미가 있다. 그 의미는 개발 문서에만 적고, 홍보와 온보딩과 일반 메뉴와 초반 스토리에는 쓰지 않는다. 설명은 [docs/NARRATIVE_DESIGN.md](docs/NARRATIVE_DESIGN.md)에 있다.

## 개인정보

실제 개인 사진과 민감한 기억은 이 저장소에 넣지 않는다. 초기 PoC의 기억 데이터는 합성 데이터다. 사진 원본은 서버와 외부 모델로 보내지 않는 것을 기본으로 한다.

## 다음 단계

ChatGPT의 독립 시각 검토 전 NOWHERE-011과 정식 배포는 시작하지 않는다. 실험 기록은 [docs/POC_PLAN.md](docs/POC_PLAN.md)에 있다.
