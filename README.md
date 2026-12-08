# NOWHERE

NOWHERE는 사용자의 사진과 생애에서 가져온 기억을 무대로 여러 장르의 이야기를 플레이하는 개인화 인터랙티브 비주얼 노벨이다. 한 번의 선택이 하루를 바꿀 수도 있고, 오래 떨어져 있던 생애 구간이 하나의 이야기로 이어질 수도 있다.

초기 플랫폼은 웹이다. 장기 플랫폼은 웹과 Android, iOS다. 주요 사용자는 한국어 사용자다.

작품마다 궁금증, 관계, 웃음, 설렘처럼 플레이를 이어 가는 힘이 다르다. 자신의 삶을 다른 관점에서 보게 되는 감정은 작품의 목적이며, 초반에 직접 설명하지 않는다.

## 현재 상태

NOWHERE-009-A는 자기 삶 「청중 한 명」, 부모 「말버릇」, 자녀 「키 재기」, 배우자 「같은 해, 다른 곳」을 개발 단계에 저작해 웹 플레이어에 넣었다. 네 편은 새 게임의 개발용 샘플에서 재생할 수 있다. 부모·자녀·배우자 작품의 개인 사진 플레이에는 해당 주제 동의가 필요하다. 작품성과 개인화 체감은 REVIEW REQUIRED다. [009-A 보고](poc/phase1b/009a/REPORT.md) · [대표작 평가 자료](poc/phase1b/009a/review/EVALUATION.md) · [웹 재생 검증](web/evidence/009a/README.md)

Phase 1 실험 단계다. NOWHERE-009는 개발 단계에 저작한 Master Story 열두 편(MS11–MS22)을 더했다. 열한 편이 활성이고 이별 주제 작품 하나는 보류다. 부모, 배우자, 자녀 작품은 사용자가 그 주제를 허락했을 때만 고른다. 사진 한두 장, 가족 정보 없음, 날짜 없는 사진으로도 할 수 있는 작품이 넷 있다. 생애 정보를 바꾸거나 지우면 그 값을 쓴 작품만 이어할 수 없게 된다. 작품성과 "내 이야기" 체감은 REVIEW REQUIRED다. [스토리 저작 규격](docs/STORY_AUTHORING.md) · [009 보고](poc/phase1b/009/REPORT.md) · [009 화면](web/evidence/009/README.md)

NOWHERE-008-A는 생년월일과 사용자가 고른 사진을 이 브라우저에서 확인하고, 맞는 작품이 있을 때만 조립해 재생한다. 사진과 프로필은 기기 안에서 지울 수 있다. 맞는 작품이 없으면 그렇게 말한다. 개발용 샘플은 007의 합성 조립본 네 개와 009의 비교 조립본 아홉 개다. 작품성과 개인화 체감은 REVIEW REQUIRED다. 일반 사용자 대상 출시는 승인되지 않았다. [사진 파이프라인](docs/PHOTO_PIPELINE.md) · [008-A 화면](web/evidence/008a/README.md) · [007 검증 및 화면](web/evidence/007/README.md)

로컬에서 게임을 연다.

```
cd web
npm install
npm run dev
```

브라우저 주소는 http://localhost:5173/ 이다. 플레이 중 서사 생성 모델 호출은 없다. 타이틀의 새 게임은 프로필과 사진이다. 개발용 샘플이 합성 사용자 A, B, C와 비교 작품 A-MS07을 연다. 이어하기는 이 브라우저에 저장된 진행을 연다. 처음 사진을 분석할 때 공개 이미지 분류 모델과 런타임 WASM을 내려받는다. 그 요청에는 사진과 프로필을 넣지 않는다. 저장 패키지와 현재 조립본의 해시나 버전이 다르면 저장을 보존하고 오류를 표시한다. 음향은 타이틀 설정에서 켤 수 있다.

기준 문서는 다음이다.

- [AGENTS.md](AGENTS.md)
- [docs/PRD.md](docs/PRD.md)
- [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md)
- [docs/NARRATIVE_DESIGN.md](docs/NARRATIVE_DESIGN.md)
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

NOWHERE-009-A의 ChatGPT 독립 검토와 사람 독자 평가를 기다린다. 검토 전에는 다음 단계와 정식 배포를 보류한다. 실험 기록은 [docs/POC_PLAN.md](docs/POC_PLAN.md)에 있다.
