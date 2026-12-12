# NOWHERE-013-B-F — 구현 및 검증 보고

상태: **독립 완결편 구현 및 보호 Preview 배포 완료, REVIEW REQUIRED. 실기기·작품성은 미완료.**

## 결과

`poc/phase1b/013bf/`에 《사진의 반대편 — 완결편》 독립 플레이어를 구현했다. 개발용 작품 목록에는 기존 A/B 시안을 유지한 채 완결편을 별도 항목으로 추가했다. 직접 경로는 `/playtest/013bf/`다.

제품 엔진, 일반 작품 라이브러리, 프로필, 사진 저장소, 013-A/013-B/013-B-R 원본은 수정하지 않았다.

## 구현

- 8장과 엔딩, M1–M28.
- 의미 단위 대사 진행, 화자, 문서, 메신저, 사진첩, 조사, 초점, 선택 분기.
- 약속 경로와 늦잠 경로, 사진 뒷면과 현관 셀카.
- 일시정지, 음량, 동작 줄이기, 대화 기록, 다시 시작, 작품 선택.
- 장면/선택/사진 ID를 포함한 전용 localStorage 저장 및 이어하기, 완결편 기록만 삭제.
- 회화본→합성 사진 원본→사실 블록→크레딧→웃는 사장 안내문.
- 390×844 및 세로/가로 반응형 레이아웃.

## 검증

| 항목 | 결과 |
|---|---|
| `node web/scripts/verify-013bf.mjs` | PASS; M1–M28 28/28, 두 경로 각 35노드, 자산 17/17 |
| JS 구문 검사 | PASS (`story.mjs`, `player.mjs`, `playtest-slice.mjs`) |
| `git diff --check` | PASS |
| 390×844 Chrome 대표 경로 | PASS, 14장 캡처 |
| 약속 경로 | 시작→엔딩 PASS |
| 늦잠·현관 셀카 경로 | 시작→엔딩 PASS |
| 이어하기 | 새로고침 뒤 `이어하기`와 엔딩 복원 확인 |
| 대화 기록 | 이전 대사·화자·장 표시 확인 |
| 오디오 활성화 | 사용자 탭 뒤 `소리 켬`, 오류 0 |
| 외부 요청 | 0 |
| 콘솔 오류/경고 | 0 |
| 자동 배포 차단 | 루트와 `web/vercel.json`의 dev/main `false` 유지 |

헤드리스 자동 진행은 약 20.7초로, 읽지 않고 즉시 누른 기술 시간이다. 표시 텍스트 약 5,274자, 42노드, 선택 59개로 실제 읽기·조작 시간은 약 19–30분으로 추정한다. 실제 사람 계측은 아니다.

## 배포

기존 Vercel `web` 프로젝트에 수동 Preview를 배포했다.

- Preview: <https://web-qy4lm151p-sangbeom-nams-projects.vercel.app/playtest/013bf/>
- Deployment ID: `dpl_BzRkiLb6a5SYcjwTpLEhNwBbXrq3`
- 상태: `READY`
- 환경: `preview`; `productionUrl: null`
- 보호: `vercel_authentication`
- 인증 우회가 가능한 Vercel CLI 요청으로 `/playtest/013bf/`의 완결편 HTML 응답을 확인했다.

Production 배포, GitHub Actions, 신규 프로젝트, 인증 정책 변경은 하지 않았다. dev/main 자동 배포 차단도 유지했다.

## 미검증과 한계

- `npm install`은 저장소 정책상 별도 승인 필요로 거절되어 Vite build와 TypeScript 검사를 실행하지 못했다. 정적 서버에서 독립 페이지를 검증했다.
- iOS Safari/Android Chrome 실기기, 동적 주소창, 백그라운드 오디오 장시간 복귀는 미검증이다.
- 기존 짧은 PCM 루프를 재사용했으며 90초 이상 신규 편곡과 실제 청감은 미검증이다.
- 실제 사람 냉독, 감동, 작품성, 개인화 체감은 REVIEW REQUIRED다.
- 합성 인물의 시각 일관성은 정적 모델 시트 기준이며 전신 애니메이션은 없다.
- 엔딩은 핵심 합성 원본 한 장을 중심으로 하며 최대 7장 자동 슬라이드는 구현하지 않았다.

## Git

구현 커밋 `1bb0a3f30de3df412549ea6c86832cc9d3947a6a`를 `origin/main`에 푸시했다. 이 보고서의 배포 기록은 후속 문서 커밋으로 남긴다. main 푸시는 자동 배포를 일으키지 않도록 기존 차단 설정을 유지했다.
