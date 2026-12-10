# NOWHERE-011 아트와 음향

## 배경 아트

NOWHERE의 허구 공간을 위해 개발 단계에서 내장 ImageGen으로 만들고 1672×941 WebP로 압축했다. 프롬프트와 처음 세 장의 교체 전후 시안을 함께 보관한다. 낮은 시점 원화는 이번 작업에서 만든 문틀 원화만 참조했다. 실사 공개에 쓰는 사진과 개인 자료는 생성 입력에 들어가지 않았다. 배경화는 NOWHERE 앱과 검증 자료에서 사용한다. 기존 씬의 공통 아트는 007의 권리 기록을 따른다.

생성 출력 이용과 재배포의 권리 범위는 계정에 적용되는 OpenAI 약관을 따른다. 별도 스톡 이미지, 폰트, 음악 라이선스는 이 배경화와 음원에 추가되지 않았다.

[프롬프트](art-prompts.json) · [아트 보드](art-board.jpg) · [생활 공간, 학교, 역 교체 전후](plates-before-after.jpg) · [기존 아트 출처](../../../docs/ART_DIRECTION.md) · [OpenAI 이용약관](https://openai.com/policies/terms-of-use/)

| 로컬 원판 | 사용 장면 |
| --- | --- |
| `foyer` | 타이틀과 공통 진입 화면. 유리 너머 비와 오른쪽의 온기 |
| `school` | MS23 학교에서 시작하는 발표. 오후 교실의 나무 책상과 빈 칠판 |
| `home`, `low` | 성인과 아이의 높이에서 본 같은 문틀. 집의 조명과 목재 방향을 공유 |
| `period-early`, `home`, `period-late`, `period-recent` | MS24의 네 시대 원화. 요와 작은 방, 목재 실내, 카세트, 나중의 원룸 |
| `station`, `kitchen`, `store` | 대합실, 식당 주방과 상점. 대합실은 유리 뒤 선로와 형광등으로 공간을 잡음 |
| `phone-left`, `phone-right`, `pool` | MS26의 공중전화가 있는 골목, 수화기 놓인 방, 수영장. 상점과 기존 사무실도 분기에 따라 사용 |

## 음원

네 곡과 효과음은 이 작업에서 작성한 음표, 배음과 잡음 합성으로 렌더했다. 외부 음악이나 효과음 샘플을 사용하지 않았다. 로컬 WAV는 24 kHz, 16비트다. 전화 벨은 스테레오, 나머지는 모노다. 원본 악보 데이터와 합성 코드로 재현한다.

[음향 생성 코드](../../scripts/render-011-audio.py)

| 작품 | 실제 음원 | 길이 / 바이트 | 장면 배치 |
| --- | --- | --- | --- |
| 청중 한 명 | [Audience](../../public/audio/011/audience.wav) | 19.46초 / 934,098 | 펠트 건반과 현의 작은 상행. 발표 준비부터 마지막 줄까지 음악을 비우고 돌아오는 바람과 크레디트에서 동기를 다시 품 |
| 말버릇 | [Phrase](../../public/audio/011/phrase.wav) | 24.00초 / 1,152,044 | 좁은 음역의 리드 3박자. 아침과 밤 역에 이어지며 기차가 떠난 뒤 쉬고 크레디트로 돌아옴 |
| 키 재기 | [Height](../../public/audio/011/height.wav) | 20.45초 / 981,862 | 마른 나무 타격음과 느린 현. 5박 간격의 높이가 오르내리다 문틀의 줄에서 멈춤 |
| 같은 해, 다른 곳 | [Parallel](../../public/audio/011/parallel.wav) | 21.18초 / 1,016,514 | 서로 엇갈리는 두 음색과 느린 화성. 전화가 울릴 때 양쪽의 음악을 비우고, 통화 뒤 서로의 저녁과 크레디트에서 돌아옴 |

| 효과음 | 배치 |
| --- | --- |
| `pencil`, `paper`, `applause`, `shutter` | MS23 첫 연필 소리, 종이 공개와 발표 준비, 원고의 박수와 셔터 큐. 박수는 한 사람의 연속 손뼉 |
| `knock`, `train` | MS24 문을 두드리는 친구와 출발하는 기차 |
| `step`, `pencil` | MS25 낮아지는 시점, 선택에 따른 한 줄과 시간의 눈금 |
| `dial`, `ring-left`, `connect`, `hangup` | MS26 다이얼, 플레이어 쪽으로 치우친 벨, 연결과 끊김 |

키 입력이나 터치로 오디오를 깨운 뒤 장면 소리를 시작한다. 기본은 음소거, 설정에서 해제할 수 있다. 화면이 숨겨지면 베드와 곡을 감쇠하고 단발음을 취소한다. 이어하기에서 현재 곡을 처음부터 시작하며 과거 단발음을 재생하지 않는다.

## 공개 검증 사진

아래는 Commons 사진의 리사이즈 JPEG 사본이다. 테스트에서만 로컬 기기에 넣었으며 배포용 `public/`에 포함하지 않는다. 작품 조건을 검증하는 합성 프로필과 사진의 실제 장소·날짜는 별개다. CC BY-SA 사진을 포함한 증거의 사진 부분은 같은 라이선스를 따른다.

| 사진 사본 | 출처 및 라이선스 |
| --- | --- |
| `schoolyard.jpg` | Sietsekierengoffard. Public domain. [ASParis Lower School Playground](https://commons.wikimedia.org/wiki/File:ASParis_Lower_School_Playground.jpg) |
| `playground.jpg` | TylerMascola. CC0 1.0. [Apartment Complex Child Playground 1](https://commons.wikimedia.org/wiki/File:Apartment_Complex_Child_Playground_1.png) |
| `night-portrait.jpg` | PQ77wd. CC BY-SA 4.0. [Sacred Heart Cathedral in Canton](https://commons.wikimedia.org/wiki/File:2_Lighting_Trees_%26_Towers_in_Sacred_Heart_Cathedral_in_Canton,_China_(AUTO).jpg) |
| `night-train.jpg` | Michael D J Lamb. CC BY-SA 4.0. [Wigan North Western](https://commons.wikimedia.org/wiki/File:150113_-_Wigan_North_Western.jpg) |
