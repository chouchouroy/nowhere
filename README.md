# NOWHERE

NOWHERE는 사용자의 사진과 생애 정보로 단 하나의 시간 미스터리를 만드는 개인화 인터랙티브 서사 게임이다. 추억 앨범, 사진 슬라이드쇼, AI 영상 제작 서비스, 인생 시뮬레이션과 다른 작품이다.

초기 플랫폼은 웹이다. 장기 플랫폼은 웹과 Android, iOS다. 주요 사용자는 한국어 사용자다.

재미와 미스터리가 플레이를 이어 가게 한다. 자신의 삶을 다른 관점에서 보게 되는 감정은 작품의 목적이며, 초반에 직접 설명하지 않는다.

## 현재 상태

Phase 1 실험 단계다. 실행할 앱, 설치할 패키지는 없다. 2026-12-08 NOWHERE-005로 전략을 바꿨다. 개발 단계에 저작한 작품 라이브러리에서 런타임이 LLM 없이 사용자 기억에 맞는 작품을 고르고 조립한다. 기술 PoC는 통과했고 작품성은 독립 평가 전이다. [콘텐츠 아키텍처](docs/CONTENT_ARCHITECTURE.md) · [005 보고](poc/phase1b/005/README.md)

기준 문서는 다음이다.

- [AGENTS.md](AGENTS.md)
- [docs/PRD.md](docs/PRD.md)
- [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md)
- [docs/NARRATIVE_DESIGN.md](docs/NARRATIVE_DESIGN.md)
- [docs/TECHNICAL_DESIGN.md](docs/TECHNICAL_DESIGN.md)
- [docs/AI_STRATEGY.md](docs/AI_STRATEGY.md)
- [docs/ART_DIRECTION.md](docs/ART_DIRECTION.md)
- [docs/POC_PLAN.md](docs/POC_PLAN.md)
- [docs/ROADMAP.md](docs/ROADMAP.md)
- [docs/DECISIONS.md](docs/DECISIONS.md)
- [docs/CONTENT_ARCHITECTURE.md](docs/CONTENT_ARCHITECTURE.md)

확정된 요구사항, 비교 후보, 미확정 사항은 [docs/DECISIONS.md](docs/DECISIONS.md)에 모아 둔다. 기술 성능 수치는 출처가 있는 외부 자료와 아직 없는 자체 검증을 구분한다.

## 사용자에게 숨기는 것

제목에 후반 반전으로 쓰는 이중 의미가 있다. 그 의미는 개발 문서에만 적고, 홍보와 온보딩과 일반 메뉴와 초반 스토리에는 쓰지 않는다. 설명은 [docs/NARRATIVE_DESIGN.md](docs/NARRATIVE_DESIGN.md)에 있다.

## 개인정보

실제 개인 사진과 민감한 기억은 이 저장소에 넣지 않는다. 초기 PoC의 기억 데이터는 합성 데이터다. 사진 원본은 서버와 외부 모델로 보내지 않는 것을 기본으로 한다.

## 다음 단계

NOWHERE-005 결과의 ChatGPT 독립 콘텐츠·코드 검토와 독립 작품성 평가를 기다린다. 그 전에는 다음 단계를 시작하지 않는다. 실험 기록은 [docs/POC_PLAN.md](docs/POC_PLAN.md)에 있다.
