# 플레이어 인수인계

상태: 상태 전이는 `engine/play.mjs` 하나다. 검증기 `engine/verify.mjs`가 같은 조건 평가를 쓴다. 웹 화면은 저장소의 `web/`이고, 이 모듈을 그대로 불러 한 블록씩 보여 준다. 저장소 서버는 없다.

작품성 평가는 이 인터페이스의 통과 조건이 아니다.

## 세션

`createSession(pkg, story, { paced })`가 프롤로그를 연다. `paced`의 기본값은 거짓이다. 거짓이면 다음 선택이나 구간 끝까지 진행한다. 참이면 보이는 블록 하나만 내놓는다. 빈 프롤로그는 바로 지도다. 철회된 장은 `chapters`에 들어가지 않는다.

`view(session)`는 남은 장, 대기 중인 선택, 획득한 단서, 히든 해금, 히든을 끝냈는지, 최근 로그 12줄을 돌려준다. `present(session)`는 같은 상태에 현재 블록과 전체 로그를 더한다.

단계는 `map`, `prologue`, `chapter`, `hidden`, `finale`, `ended`다. 선택 대기 중에도 단계는 바뀌지 않고 `pendingChoice`만 있다.

| 호출 | 하는 일 |
|---|---|
| `advance(session)` | 보이는 블록 하나를 진행한다. 선택이 대기 중이면 `choice_pending` |
| `openChapter(session, slot)` | 지도에서, 철회되지 않았고 끝나지 않은 장만 연다. 아니면 `chapter_unavailable` |
| `choose(session, optionId)` | 대기 중인 선택만 적용한다. 플래그와 이어지는 블록을 같은 단계에 둔다 |
| `openHidden(session)` | 지도에서, 해금됐고 아직 끝나지 않았을 때만 연다. 아니면 `busy`, `hidden_locked`, `hidden_done` |
| `openFinale(session)` | 지도에서, 철회되지 않은 장이 모두 끝났을 때만 연다. 히든 플레이 기록은 지우지 않는다. 장이 남으면 `finale_locked` |
| `serialize(session)` / `restore(pkg, story, data)` | 버전 2. 큐, 현재 블록, 대기 중인 선택, 히든에서 넘어온 단서와 플래그를 포함한다 |

히든이 끝나면 단서와 플래그는 이후 장면의 조건으로 넘어간다. 엔딩은 장을 완료로 기록하지 않는다. 지도가 아닌 단계에서 장, 히든, 엔딩을 다시 열면 거절한다.

패키지를 읽는 쪽은 `loadLibrary`와 조립된 `nowhere.personalized-package` JSON이다. 플레이 중 모델이나 네트워크를 호출하지 않는다. 웹은 이 직렬화를 `localStorage`에 두고, 작품 해시나 엔진 버전이 다르면 복원을 거절한다.

## 검증이 같이 쓰는 규칙

`auditPackage(pkg, story)`가 장 순열과 선택 경로를 실제로 진행한다. 히든을 건너뛴 엔딩과, 해금이 되는 경로의 히든 내부 선택·단서·엔딩을 각각 본다. 한 경로에만 제목 시퀀스가 있으면 그 엔딩만 성공으로 치지 않는다. 히든 없이 제목이 없고 히든을 플레이한 같은 선택에만 제목이 있으면 `ending_requires_hidden`이다. 그 밖의 제목 누락은 `finale_unreachable_in_order`다.

상한은 완성 경로 30000개, 장 7개다. 넘으면 `verification_incomplete`이며 완전 검증이 아니다.

실패에는 `order`, `path`, `scene`, `code`가 붙을 수 있다. 검출하는 최소 사례는 획득하지 않은 단서의 회수, 방문하지 않은 장 참조, 단서 없는 반전 회수, 히든 없이 엔딩에 못 가는 구조, 같은 선택인데 순서만으로 히든이 갈리는 경우, 상태만 다르고 재생 문장이 같은 선택, 철회된 장의 상태 누수다.
