# 플레이어 인수인계

상태: 순수 로직. 화면, 애니메이션, 저장소 서버는 없다. 구현은 `engine/play.mjs`다. 검증기 `engine/verify.mjs`가 같은 조건 평가와 상태 전이를 쓴다.

작품성 평가는 이 인터페이스의 통과 조건이 아니다.

## 세션

`createSession(pkg, story)`가 프롤로그를 재생하고 지도 단계로 돌아온다. 철회된 장은 `chapters`에 들어가지 않는다.

`view(session)`가 지금 고를 수 있는 장, 대기 중인 선택, 획득한 단서, 히든 가능 여부, 최근 로그를 돌려준다.

| 호출 | 하는 일 |
|---|---|
| `openChapter(session, slot)` | 방문하지 않은 장을 연다. 조건부 대사는 이미 방문한 장의 상태만 본다 |
| `choose(session, optionId)` | 대기 중인 선택을 적용하고 플래그와 이어지는 블록을 진행한다 |
| `openHidden(session)` | 해금 조건이 참일 때만 히든 프레임을 연다 |
| `openFinale(session)` | 히든을 보지 않은 상태로 엔딩 프레임을 연다 |
| `serialize(session)` / `restore(pkg, story, data)` | 진행을 JSON으로 저장하고 다시 연다. 큐 안의 선택 도중은 저장 대상이 아니다 |

패키지를 읽는 쪽은 `loadLibrary`와 조립된 `nowhere.personalized-package` JSON이다. 플레이 중 모델이나 네트워크를 호출하지 않는다.

## 검증이 같이 쓰는 규칙

`auditPackage(pkg, story)`가 장 순열과 선택 경로를 실제로 진행한다. 상한은 완성 경로 30000개, 장 7개다. 넘으면 `verification_incomplete`이며 완전 검증이 아니다.

실패에는 `order`, `path`, `scene`, `code`가 붙을 수 있다. 검출하는 최소 사례는 획득하지 않은 단서의 회수, 방문하지 않은 장 참조, 단서 없는 반전 회수, 히든 없이 엔딩에 못 가는 구조, 같은 선택인데 순서만으로 히든이 갈리는 경우, 상태만 다르고 재생 문장이 같은 선택, 철회된 장의 상태 누수다.
