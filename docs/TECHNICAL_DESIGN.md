# TECHNICAL DESIGN

상태: Phase 0 기준 문서. 모듈 경계와 로컬 우선은 승인된 방향이다. 라이브러리 버전과 런타임 채택은 미확정이다.

## 원칙

초기부터 마이크로서비스와 서버 인프라를 만들지 않는다. 웹 기술로 시작하고, 이후 모바일 앱 셸로 확장할 수 있게 둔다. 계정, 외부 DB, 클라우드 세이브, 결제, 관리자 페이지는 초기 범위가 아니다.

전통 게임 엔진은 초기 범위에 넣지 않는다. 조작, 물리, 맵이 없고 연출의 중심이 타이포그래피와 시간 조절이기 때문이다. 이 판단은 구현 전에 승인된 방향이며, Phase 2 수직 슬라이스에서 연출 한계가 보이면 다시 검토한다.

## 모듈

논리적으로 분리하고 한 앱 안에 둔다.

- Photo Source: 웹 파일, 이후 모바일 피커, 더 이후의 선택적 외부 사진 원천
- Memory Engine: 메타데이터, 군집, 대표 사진, 출처가 있는 기억
- AI Runtime: 교체 가능한 로컬 모델 실행. 클라우드와 MCP는 경계 뒤의 미래 공급자
- Narrative Engine: 구조화와 검증
- Narrative Director: 사용한 서사 장치의 기록과 중복 검사. 작가 역할이 아니다
- Timeline Engine: 인과, 나이, 복선, 동결의 검증과 보관
- Story Package: 플레이어가 읽는 버전 있는 데이터
- Game Player: 패키지 재생. 플레이 중 모델 호출을 전제로 하지 않음
- Cinema Engine: 타이포그래피, 이미지 키트, 전환, 오디오의 시간 축
- Local Save: 기억, 패키지, 선택, 동결 해시, 삭제와 내보내기

```mermaid
flowchart TD
  photoSource[PhotoSource]
  memoryEngine[MemoryEngine]
  authorModel[AuthoringModel]
  narrativeEngine[NarrativeEngine]
  directorLog[NarrativeDirector]
  timelineEngine[TimelineEngine]
  storyPackage[StoryPackage]
  gamePlayer[GamePlayer]
  cinemaEngine[CinemaEngine]
  localSave[LocalSave]
  photoSource --> memoryEngine
  memoryEngine --> authorModel
  directorLog --> authorModel
  authorModel --> narrativeEngine
  narrativeEngine --> timelineEngine
  timelineEngine --> narrativeEngine
  narrativeEngine --> storyPackage
  storyPackage --> gamePlayer
  gamePlayer --> cinemaEngine
  gamePlayer --> localSave
  localSave --> directorLog
```

접근 A에서는 AuthoringModel이 미스터리, Master Story, 사건, 인물, 장르, 복선, 반전, 시간선 제안, 선택, 히든, 엔딩, 대사를 제안한다. NarrativeEngine과 TimelineEngine이 검증하고, 실패하면 AuthoringModel에 수정을 요청한다.

접근 B에서는 TimelineEngine과 Narrative Director 기록이 구조 제약을 먼저 만들고 AuthoringModel의 창작 범위를 좁힌다. 이 경로는 실험 분기다. 다이어그램의 기본 화살표를 접근 B로 해석하지 않는다.

Story Package가 통과한 뒤에는 GamePlayer만 동작한다. 패키지 안에 실행 코드를 넣지 않는다.

공급자 경계는 AI Runtime에만 둔다. 플레이어는 공급자를 모른다. 미래에 외부 생성 패키지를 가져오는 확장이 가능하도록 패키지 검증을 재생의 입구에 둔다. 그 확장을 지금 구현하지 않는다.

## 초기 기술 방향

승인된 초기 방향:

- TypeScript
- Vite와 React로 된 로컬 우선 웹 앱
- 스키마 검증 후보로 Zod 또는 JSON Schema
- 이후 앱 셸 후보로 Capacitor

Phase 0에서 이 도구들을 설치하지 않는다. Next.js는 서버를 전제로 하므로 초기 방향이 아니다. Unity와 Godot은 초기 방향이 아니다.

연출 구현 후보는 DOM, CSS, Web Audio다. 캔버스나 WebGL은 Phase 2에서 연출 한계가 확인된 뒤에만 검토한다.

## 사진 원천

웹 초기: 사용자가 고른 파일, 지원 브라우저의 폴더 선택. iOS Safari의 폴더 API를 전제하지 않는다.

Android: 시스템 Photo Picker를 기본 경로로 검토한다. `READ_MEDIA_IMAGES`와 `READ_MEDIA_VIDEO`는 Play 정책상 포토 피커로 부족한 핵심 기능일 때만 심사 대상이다. 심사가 거절돼도 피커 경로로 제품이 동작해야 한다. 출처: [Photo and Video Permissions policy](https://support.google.com/googleplay/android-developer/answer/14115180), [Android Photo Picker](https://developer.android.com/training/data-storage/shared/photo-picker).

iOS: PHPicker를 기본 경로로 검토한다. 전체 라이브러리 권한과 제한된 라이브러리는 피커로 부족한 것이 확인된 뒤의 검토 사항이다.

Google Photos: 초기 범위에서 제외한다. 2025-03-31 이후 Library API의 광범위 조회 스코프는 제거되었고, 앱이 만든 미디어만 해당 스코프로 다룬다. 사용자가 고른 항목은 Picker API 세션으로 받는다. 정책은 광범위 라이브러리 접근, 얼굴 클러스터, 데이터 이전, 경쟁 사진 제품을 제한한다. 출처: [Updates to the Google Photos APIs](https://developers.google.com/photos/support/updates), [Photos API User Data and Developer Policy](https://developers.google.com/photos/support/api-policy).

Picker로 받은 사진을 게임 기억으로 쓰고 외부 모델에 넘기는 일이 정책상 허용되는지는 미확정이다. 법률 검토 전 구현하지 않는다. Takeout도 같은 이유로 초기 범위가 아니다. Google Photos 없이도 파일 선택 경로는 완결되어야 한다.

## 저장

후보 기술은 IndexedDB와 OPFS다. 적합성은 구현 시 확인할 대상이며 지금 채택 완료가 아니다.

용도 후보:

- OPFS: 사용자가 보관에 동의한 사진 바이트, 이후 모델 가중치
- IndexedDB: Memory Data, Story Package, 세이브, 동결 해시, 서사 기록

브라우저 데이터 삭제와 저장 공간 부족을 전제한다. 사용자가 명시적으로 실행하는 로컬 내보내기와 가져오기를 복구 수단으로 둔다. 자동 클라우드 백업은 만들지 않는다.

삭제 기능은 사진 사본, 기억, 패키지, 세이브를 각각 또는 함께 지울 수 있어야 한다.

모델 다운로드 트래픽과 AI API 비용은 다른 항목으로 고지한다. API 비용을 0으로 두는 목표와, 가중치 다운로드가 네트워크를 쓴다는 사실은 함께 적는다.

사진 바이트가 외부로 나가지 않는지는 구현 후 네트워크 로그로 확인한다. 이 문서는 그 확인을 대신하지 않는다.

## 검증기

엔진이 패키지를 거부할 수 있는 조건:

- 스키마 버전 불일치, 깨진 식별자
- 출구 없는 분기 사이클
- 도달할 수 없는 장면
- 나이와 등장 시점의 모순
- `fiction` 또는 `model_inference`가 `user_stated`나 `photo_metadata`로 기록됨
- 분석하지 않은 구간의 실제 기억을 단정
- 동결된 챕터 본문의 변경
- 사진 공백을 불행, 사망, 질병, 이별의 사실로 기록
- 회수 계획 없는 반전
- 의미 변화가 없는 선택지만 존재

의도한 타임루프는 반복 식별자와 이탈 또는 인식 조건을 가질 때 통과할 수 있다. 그 조건이 없으면 순환 분기로 거부한다.

검증 실패 메시지는 LLM 수정 입력으로 돌아갈 수 있어야 한다. 실패를 침묵하고 문장을 이어 가지 않는다.

## 성능 구분

개발 PC에서 품질을 먼저 보는 결정은 확정이다. 그 결과가 폰 성능은 아니다.

폰과 브라우저의 생성 성능은 Phase 1의 품질 신호가 생긴 뒤 측정한다. 벤더와 제3자 수치는 [AI_STRATEGY.md](AI_STRATEGY.md)에 출처와 함께 적는다. 그 수치로 모바일 생성을 포기하거나, PC 생성 후 모바일 재생을 공식 경로로 정하지 않는다.

중저가 단말, 발열, 중단, 다운로드 실패, 메모리 부족은 측정 항목이다. 측정 전 성능을 문서에 확정 수치로 추가하지 않는다.
