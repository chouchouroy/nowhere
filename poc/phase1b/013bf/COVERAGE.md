# NOWHERE-013-B-F — COVERAGE

검증기: `node web/scripts/verify-013bf.mjs`

## M1–M28

| 비트 | 코드 ID | 화면 증거 |
|---|---|---|
| M1 | `ch1_home`, `ch1_notice` | `evidence/01-title-390.jpg`, 통신문 화면 |
| M2 | `ch1_drawing` | `evidence/02-drawing-390.jpg` |
| M3–M4 | `ch1_album`, `ch1_key` | `evidence/03-album-390.jpg` |
| M5 | `ch1_decision` | 상가 사진관 방문 결심 |
| M6 | `ch2_exterior` | 폐업·인화기 고장 문서 |
| M7 | `ch2_timer` | `evidence/04-self-timer-390.jpg` |
| M8–M11 | `ch2_counter`, `ch2_chat` | 질문, 20분 예열, 재건축·낚시, 딸 앨범 동기 |
| M12–M13 | `ch2_wall`, `ch2_trace` | 사진 벽 조사와 촬영자 흔적 선택 |
| M14 | `ch2_message` | `evidence/05-message-390.jpg` |
| M15–M16 | `ch2_focus`, `ch2_trick`, `ch2_result` | `evidence/06-moon-result-390.jpg` |
| M17 | `ch2_book` | 7:30 약속·9시 이삿짐과 `book` 선택 |
| M18 | `ch3_table` | 밤 식탁에서 인화지와 질문 회상 |
| M19 | `ch3_focus`, `ch3_source`, `ch3_reverse` | `evidence/07-reverse-390.jpg` |
| M20–M21 | `ch3_phone` | 꺼진 화면의 평소 얼굴, `flap`, 알람 연결 |
| M22 | `ch5_reply` | `evidence/08-morning-studio-390.jpg` |
| M23 | `ch5a_camera` | `evidence/09-family-photo-390.jpg` |
| M24 | `ch5b_late`, `ch5b_shop`, `ch5_reply`, `ch5b_finish` | 08:20→08:45→08:50→09:05, 두 경로 브라우저 완주 |
| M25 | `ch6_school` | `evidence/10-kindergarten-submit-390.jpg` |
| M26 | `ch7_hall`, `ch7_flap` | `evidence/11-paper-flap-390.jpg` |
| M27 | `ch7_final` | 찍기/안기/건네기 3선택 |
| M28 | `ending` | `evidence/12-ending-paint-390.jpg`~`14-post-credit-390.jpg` |

## 선택 회수

- `trick`: 사장 사진, 지은 첫 메시지, 다음 날 사장이 같은 방법을 돌려주는 장면, 포스트 크레딧.
- `book`: 7:30 촬영과 늦잠 경로 분기.
- `callSource`/`call`: 기억과 상상을 구분해 반대편 문장·사실 블록에 반영. 상상은 사실 블록에서 제외.
- `shooter`/`shooterCertainty`: 유년 촬영자와 확실도를 분리 저장.
- `credit`: 폐업 안내문 아래 `사진 서우 아빠` 또는 `사진 어느 손님`.
- `hang`: 복도에 걸린 흔들린 사진/뒷면 사진/현관 셀카.
- `final`: 포스트 크레딧 마지막 문장.

## 선택 요소 O1–O8

- O1 유년 장, O2 사진 벽 조사, O3 그림 조사, O4 지호 아빠, O5 trick 4종, O6 포스트 크레딧 제어, O7 사진 원본, O8 셀카 선택을 구현했다.
- 사진 슬라이드는 앨범 시트와 엔딩 원본으로 단순화했다. 개별 7장 자동 슬라이드는 없다.

## 자동 검증 결과

- M1–M28 정적 코드 커버리지: 28/28.
- 대표 약속 경로: 35노드, 엔딩 도달.
- 늦잠·현관 셀카 경로: 35노드, 엔딩 도달.
- 필수 자산: 17/17.
- 전용 키: `nowhere.013bf.save.v1`; 일반 게임 키 미사용.
