# 009 독립 코호트 G01–G60

> 라이브러리 해시를 고정한 뒤 작성한 생성기다. 같은 저자가 라이브러리와 생성기를 썼고 라이브러리를 읽었다. 블라인드 검증이 아니다.
> 분포는 [cohort-009.mjs](../../../cohort-009.mjs)에 고정돼 있고 결과를 본 뒤 바꾸지 않았다. 시드를 바꿔 다시 돌릴 수 있다.
> 모든 사용자는 웹 플레이어와 같은 datasetFrom 경로를 지난다. 연도만 있는 사진과 날짜 없는 사진은 날짜 없는 기록이 된다.

시드 `nowhere-009-cohort-1`, 사용자 60명, 라이브러리 `7a13719a0f2906dc3457c990182a0ebe8e06def8ecd39dd5284f082f96139f39` (FREEZE.json과 일치).

> 다시 고정함: 코호트 결과와 무관하게 보고서 작성 중 발견했다. MS16·MS17이 자녀의 출생 연도만으로 "N살이었다"고 단정해 한 살 틀릴 수 있었다. 열두 줄을 "N살 무렵이었다"로 고치고 두 작품 버전을 0.1.1로 올렸다. 매칭 조건은 바꾸지 않았다. 이전 해시 `b0094da5cf6d167e631c2bf84347307310ae73a0b4f81ac62a35158029f12405`. 시드와 생성기는 그대로다.

| 지표 | 005 라이브러리 | 009 라이브러리 |
|---|---|---|
| 계획 커버리지 | 29/60 | 60/60 |
| 플레이 커버리지 | 0/60 | 60/60 |
| 개인화 플레이 커버리지 (life 또는 conditioned) | 0/60 | 59/60 |
| 일반형만 가능 | 0/60 | 1/60 |
| 사용자당 작품 수 (최소/평균/최대) | 0/0/0 | 1/4.53/9 |

| 부분 집단 | 사용자 | 005 플레이 | 009 플레이 | 009 개인화 플레이 | 009 평균 작품 수 |
|---|---|---|---|---|---|
| 가족 정보 없음 | 34 | 0 | 34 | 33 | 4.09 |
| 사진 1–2장 | 16 | 0 | 16 | 16 | 3.25 |
| 생애 구간 1개 이하 | 23 | 0 | 23 | 22 | 3.52 |
| 민감 주제 동의 없음 | 30 | 0 | 30 | 29 | 3.57 |
| 미분류 사진 포함 | 31 | 0 | 31 | 30 | 4.77 |
| 날짜 없는 사진 포함 | 49 | 0 | 49 | 48 | 4.71 |

## 보호 장치

- 주제를 거절한 사용자 42명 중 다른 작품을 플레이할 수 있는 사용자 42명.
- 동의하지 않은 주제의 작품이 조립·검증을 통과한 경우: 없음.
- 보류 작품 MS20이 플레이 가능으로 잡힌 경우: 없음.

## 작품별 플레이 가능 사용자 수

| 작품 | 사용자 |
|---|---|
| MS11 | 58 |
| MS12 | 18 |
| MS13 | 56 |
| MS14 | 7 |
| MS15 | 16 |
| MS16 | 2 |
| MS17 | 2 |
| MS18 | 14 |
| MS19 | 10 |
| MS21 | 35 |
| MS22 | 54 |

## 패키지 개인화 깊이 (플레이 가능한 모든 패키지)

life 120, conditioned 111, name-only 20, generic 21.

첫 실행은 이름만 쓴 패키지도 life로 셌다(life 176, conditioned 75, generic 21). 이름 삽입은 개인화가 아니므로 분류를 좁혀 다시 실행했다. 라이브러리와 코호트는 바꾸지 않았다.

`conditioned`는 사진의 장소군, 연도, 나이, 날짜 유무로 다른 장면 변형을 고른 것이다. 문장이 사용자에게 맞는다는 증거가 아니다. 체감 개인화는 사람 평가가 필요하다. REVIEW REQUIRED.

## 사용자별

| 사용자 | 집단 | 사진 | 날짜 없음 | 미분류 | 구간 | 가족 정보 | 동의 | 005 라이브러리 | 009 라이브러리 | 개인화 깊이 |
|---|---|---|---|---|---|---|---|---|---|---|
| G01 | G01–G60 (009 독립) | 1 | 1 | 0 | 0 | 없음 | 없음 | - | MS13 MS11 | MS13:life MS11:conditioned |
| G02 | G01–G60 (009 독립) | 8 | 2 | 1 | 4 | 없음 | parents | - | MS13 MS15 MS12 MS21 MS22 MS11 | MS13:life MS15:conditioned MS12:life MS21:life MS22:name-only MS11:life |
| G03 | G01–G60 (009 독립) | 4 | 1 | 1 | 2 | 있음 | partner | - | MS19 MS18 MS22 MS12 MS11 MS13 | MS19:life MS18:life MS22:generic MS12:generic MS11:conditioned MS13:life |
| G04 | G01–G60 (009 독립) | 12 | 2 | 2 | 3 | 없음 | parents | - | MS13 MS15 MS12 MS22 MS11 | MS13:life MS15:conditioned MS12:life MS22:name-only MS11:life |
| G05 | G01–G60 (009 독립) | 2 | 0 | 1 | 2 | 있음 | 없음 | - | MS22 MS11 MS13 | MS22:conditioned MS11:life MS13:life |
| G06 | G01–G60 (009 독립) | 2 | 1 | 0 | 1 | 있음 | 없음 | - | MS22 MS11 MS13 MS21 | MS22:name-only MS11:life MS13:life MS21:life |
| G07 | G01–G60 (009 독립) | 5 | 0 | 1 | 3 | 있음 | children | - | MS21 MS22 MS11 MS13 | MS21:conditioned MS22:conditioned MS11:conditioned MS13:life |
| G08 | G01–G60 (009 독립) | 4 | 2 | 2 | 1 | 없음 | separation | - | MS21 MS22 MS11 MS13 | MS21:conditioned MS22:name-only MS11:conditioned MS13:conditioned |
| G09 | G01–G60 (009 독립) | 12 | 1 | 2 | 5 | 있음 | 없음 | - | MS22 MS11 MS13 | MS22:conditioned MS11:conditioned MS13:life |
| G10 | G01–G60 (009 독립) | 1 | 0 | 0 | 1 | 있음 | partner | - | MS12 MS18 MS21 MS22 | MS12:generic MS18:life MS21:conditioned MS22:conditioned |
| G11 | G01–G60 (009 독립) | 3 | 1 | 1 | 1 | 없음 | 없음 | - | MS21 MS22 MS11 MS13 | MS21:conditioned MS22:generic MS11:conditioned MS13:conditioned |
| G12 | G01–G60 (009 독립) | 3 | 1 | 0 | 1 | 없음 | 없음 | - | MS13 MS22 MS11 | MS13:life MS22:name-only MS11:life |
| G13 | G01–G60 (009 독립) | 5 | 4 | 0 | 1 | 있음 | parents, partner | - | MS15 MS22 MS11 MS13 MS18 MS21 | MS15:conditioned MS22:name-only MS11:life MS13:life MS18:life MS21:life |
| G14 | G01–G60 (009 독립) | 12 | 4 | 1 | 5 | 없음 | 없음 | - | MS13 MS12 MS21 MS22 MS11 | MS13:life MS12:life MS21:life MS22:conditioned MS11:life |
| G15 | G01–G60 (009 독립) | 5 | 1 | 0 | 4 | 없음 | parents | - | MS21 MS13 MS15 MS22 MS11 | MS21:life MS13:life MS15:conditioned MS22:name-only MS11:life |
| G16 | G01–G60 (009 독립) | 2 | 2 | 0 | 0 | 없음 | parents | - | MS13 MS11 MS15 | MS13:life MS11:life MS15:conditioned |
| G17 | G01–G60 (009 독립) | 6 | 1 | 0 | 2 | 있음 | parents, partner | - | MS12 MS14 MS19 MS13 MS15 MS18 MS22 MS21 MS11 | MS12:life MS14:conditioned MS19:life MS13:life MS15:conditioned MS18:life MS22:conditioned MS21:life MS11:life |
| G18 | G01–G60 (009 독립) | 12 | 3 | 2 | 3 | 없음 | 없음 | - | MS12 MS13 MS21 MS22 MS11 | MS12:conditioned MS13:conditioned MS21:conditioned MS22:conditioned MS11:conditioned |
| G19 | G01–G60 (009 독립) | 1 | 1 | 0 | 0 | 없음 | 없음 | - | MS11 MS13 MS21 | MS11:conditioned MS13:life MS21:conditioned |
| G20 | G01–G60 (009 독립) | 4 | 1 | 0 | 1 | 없음 | 없음 | - | MS21 MS22 MS12 MS11 MS13 | MS21:conditioned MS22:conditioned MS12:conditioned MS11:conditioned MS13:conditioned |
| G21 | G01–G60 (009 독립) | 12 | 4 | 3 | 3 | 있음 | children | - | MS21 MS13 MS22 MS11 | MS21:conditioned MS13:conditioned MS22:generic MS11:conditioned |
| G22 | G01–G60 (009 독립) | 5 | 2 | 1 | 2 | 있음 | 없음 | - | MS13 MS22 MS12 MS21 MS11 | MS13:life MS22:conditioned MS12:life MS21:life MS11:life |
| G23 | G01–G60 (009 독립) | 8 | 3 | 0 | 3 | 있음 | partner | - | MS19 MS21 MS18 MS22 MS11 MS13 | MS19:life MS21:life MS18:life MS22:conditioned MS11:life MS13:life |
| G24 | G01–G60 (009 독립) | 12 | 6 | 1 | 4 | 있음 | partner, children | - | MS17 MS16 MS19 MS21 MS13 MS18 MS22 MS11 | MS17:life MS16:life MS19:life MS21:conditioned MS13:life MS18:life MS22:conditioned MS11:conditioned |
| G25 | G01–G60 (009 독립) | 2 | 1 | 0 | 1 | 없음 | parents | - | MS12 MS15 MS22 MS11 MS13 | MS12:conditioned MS15:conditioned MS22:name-only MS11:conditioned MS13:life |
| G26 | G01–G60 (009 독립) | 5 | 1 | 2 | 4 | 없음 | 없음 | - | MS13 MS21 MS12 MS22 MS11 | MS13:life MS21:life MS12:life MS22:conditioned MS11:life |
| G27 | G01–G60 (009 독립) | 3 | 0 | 0 | 2 | 있음 | partner | - | MS12 MS11 MS18 MS22 | MS12:conditioned MS11:conditioned MS18:life MS22:conditioned |
| G28 | G01–G60 (009 독립) | 3 | 1 | 0 | 2 | 없음 | 없음 | - | MS13 MS22 MS21 MS11 | MS13:life MS22:generic MS21:life MS11:life |
| G29 | G01–G60 (009 독립) | 2 | 1 | 0 | 1 | 없음 | 없음 | - | MS22 MS11 MS13 | MS22:name-only MS11:conditioned MS13:generic |
| G30 | G01–G60 (009 독립) | 3 | 0 | 1 | 2 | 있음 | parents | - | MS13 MS15 MS22 MS11 MS14 | MS13:life MS15:conditioned MS22:conditioned MS11:conditioned MS14:conditioned |
| G31 | G01–G60 (009 독립) | 12 | 2 | 1 | 5 | 있음 | parents, partner | - | MS12 MS19 MS13 MS15 MS21 MS18 MS14 MS22 MS11 | MS12:conditioned MS19:life MS13:conditioned MS15:conditioned MS21:conditioned MS18:life MS14:conditioned MS22:conditioned MS11:conditioned |
| G32 | G01–G60 (009 독립) | 5 | 2 | 0 | 3 | 없음 | 없음 | - | MS13 MS22 MS11 | MS13:life MS22:conditioned MS11:life |
| G33 | G01–G60 (009 독립) | 3 | 1 | 1 | 2 | 없음 | 없음 | - | MS13 MS22 MS11 | MS13:life MS22:conditioned MS11:generic |
| G34 | G01–G60 (009 독립) | 2 | 0 | 1 | 2 | 없음 | parents | - | MS15 MS22 MS11 MS13 MS14 | MS15:conditioned MS22:conditioned MS11:life MS13:life MS14:conditioned |
| G35 | G01–G60 (009 독립) | 6 | 2 | 1 | 3 | 있음 | partner, children | - | MS16 MS19 MS13 MS12 MS17 MS22 MS18 MS11 | MS16:life MS19:life MS13:conditioned MS12:conditioned MS17:life MS22:conditioned MS18:life MS11:conditioned |
| G36 | G01–G60 (009 독립) | 1 | 1 | 0 | 0 | 있음 | partner | - | MS11 MS13 MS21 | MS11:life MS13:life MS21:life |
| G37 | G01–G60 (009 독립) | 3 | 0 | 0 | 3 | 없음 | 없음 | - | MS13 MS22 MS11 | MS13:life MS22:generic MS11:conditioned |
| G38 | G01–G60 (009 독립) | 12 | 3 | 0 | 3 | 없음 | parents | - | MS21 MS14 MS15 MS13 MS22 MS11 | MS21:conditioned MS14:conditioned MS15:conditioned MS13:life MS22:conditioned MS11:conditioned |
| G39 | G01–G60 (009 독립) | 2 | 0 | 0 | 1 | 있음 | 없음 | - | MS22 | MS22:conditioned |
| G40 | G01–G60 (009 독립) | 4 | 2 | 4 | 1 | 없음 | 없음 | - | MS22 MS11 MS13 | MS22:generic MS11:generic MS13:generic |
| G41 | G01–G60 (009 독립) | 3 | 1 | 2 | 2 | 없음 | 없음 | - | MS22 MS12 MS11 MS13 MS21 | MS22:conditioned MS12:name-only MS11:name-only MS13:generic MS21:conditioned |
| G42 | G01–G60 (009 독립) | 2 | 0 | 1 | 1 | 없음 | 없음 | - | MS21 MS11 MS12 MS13 MS22 | MS21:conditioned MS11:name-only MS12:name-only MS13:generic MS22:name-only |
| G43 | G01–G60 (009 독립) | 4 | 2 | 1 | 2 | 없음 | 없음 | - | MS21 MS22 MS11 MS13 | MS21:conditioned MS22:name-only MS11:conditioned MS13:life |
| G44 | G01–G60 (009 독립) | 5 | 2 | 0 | 3 | 있음 | partner | - | MS21 MS19 MS13 MS18 MS22 MS11 | MS21:life MS19:life MS13:life MS18:life MS22:generic MS11:life |
| G45 | G01–G60 (009 독립) | 3 | 2 | 0 | 1 | 있음 | parents, partner | - | MS15 MS22 MS12 MS18 MS21 MS11 MS13 | MS15:conditioned MS22:generic MS12:generic MS18:life MS21:conditioned MS11:conditioned MS13:life |
| G46 | G01–G60 (009 독립) | 3 | 1 | 1 | 2 | 없음 | parents | - | MS21 MS15 MS22 MS14 MS11 MS13 | MS21:life MS15:conditioned MS22:conditioned MS14:conditioned MS11:life MS13:life |
| G47 | G01–G60 (009 독립) | 2 | 1 | 0 | 1 | 없음 | 없음 | - | MS22 MS11 MS13 | MS22:name-only MS11:life MS13:life |
| G48 | G01–G60 (009 독립) | 1 | 1 | 0 | 0 | 있음 | 없음 | - | MS13 MS11 | MS13:life MS11:conditioned |
| G49 | G01–G60 (009 독립) | 1 | 1 | 1 | 0 | 없음 | parents | - | MS11 MS13 MS15 | MS11:name-only MS13:life MS15:conditioned |
| G50 | G01–G60 (009 독립) | 8 | 2 | 0 | 4 | 있음 | partner | - | MS19 MS13 MS18 MS22 MS21 MS11 | MS19:life MS13:life MS18:life MS22:conditioned MS21:life MS11:life |
| G51 | G01–G60 (009 독립) | 6 | 2 | 0 | 3 | 없음 | parents | - | MS15 MS21 MS22 MS11 MS13 MS14 | MS15:conditioned MS21:conditioned MS22:conditioned MS11:conditioned MS13:life MS14:conditioned |
| G52 | G01–G60 (009 독립) | 3 | 2 | 1 | 1 | 없음 | 없음 | - | MS22 MS11 MS13 | MS22:conditioned MS11:name-only MS13:generic |
| G53 | G01–G60 (009 독립) | 3 | 0 | 1 | 2 | 있음 | partner | - | MS22 MS13 MS18 MS19 MS11 | MS22:generic MS13:life MS18:life MS19:life MS11:name-only |
| G54 | G01–G60 (009 독립) | 5 | 1 | 1 | 3 | 없음 | 없음 | - | MS21 MS22 MS11 MS13 | MS21:life MS22:conditioned MS11:life MS13:life |
| G55 | G01–G60 (009 독립) | 8 | 2 | 0 | 3 | 있음 | 없음 | - | MS21 MS12 MS13 MS22 MS11 | MS21:life MS12:life MS13:life MS22:conditioned MS11:life |
| G56 | G01–G60 (009 독립) | 4 | 1 | 1 | 3 | 없음 | parents | - | MS21 MS15 MS22 MS11 MS13 | MS21:life MS15:conditioned MS22:generic MS11:life MS13:life |
| G57 | G01–G60 (009 독립) | 12 | 2 | 2 | 3 | 있음 | partner | - | MS19 MS21 MS13 MS22 MS18 MS11 | MS19:life MS21:conditioned MS13:life MS22:conditioned MS18:life MS11:conditioned |
| G58 | G01–G60 (009 독립) | 2 | 1 | 0 | 1 | 없음 | 없음 | - | MS22 MS11 MS13 | MS22:conditioned MS11:conditioned MS13:life |
| G59 | G01–G60 (009 독립) | 3 | 0 | 1 | 1 | 없음 | 없음 | - | MS11 MS22 | MS11:life MS22:name-only |
| G60 | G01–G60 (009 독립) | 5 | 2 | 0 | 3 | 있음 | 없음 | - | MS21 MS22 MS11 MS13 | MS21:conditioned MS22:generic MS11:conditioned MS13:conditioned |
