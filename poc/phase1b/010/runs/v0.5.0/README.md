# NOWHERE-010 적용 범위

009 코호트 생성기와 시드를 재사용했다. FREEZE.json과 v0.3.0, v0.4.0은 바꾸지 않았다. 문장 수정 뒤의 라이브러리 해시이므로 009-A 동결 해시와 다르다. 블라인드 검증이 아니다.

코호트 시드 `nowhere-009-cohort-1`, 조립 시드 `nowhere-010-seed-0`, 라이브러리 `61a32845667b753c9ad7a2d08351177be52c40ab109d9720aaaea844c783e2c5`, 사용자 60명.

전체 60명에서의 탈락은 작품 품질이 아니다. 자녀·배우자·부모 정보가 없거나 주제를 허용하지 않은 사용자가 대부분이다. 동의 집단은 그 정보를 제공하고 해당 주제를 허용한 사용자만 센다.

## 전체

| 작품 | 주제 | 조립 | 탈락 |
|---|---|---|---|
| MS25 | children | 2/60 | no_child_info 48, no_children_consent 8, child_age 2 |
| MS16 | children | 2/60 | no_child_info 48, no_children_consent 8, child_age 2 |
| MS17 | children | 2/60 | no_child_info 48, no_children_consent 8, child_age 2 |
| MS24 | parents | 16/60 | no_parents_consent 44 |
| MS15 | parents | 16/60 | no_parents_consent 44 |
| MS26 | partner | 7/60 | no_marriage_year 35, no_partner_consent 10, place_or_slot 7, insufficient_dates 1 |
| MS18 | partner | 14/60 | no_marriage_year 35, no_partner_consent 10, insufficient_dates 1 |
| MS19 | partner | 10/60 | no_marriage_year 35, no_partner_consent 10, place_or_slot 4, insufficient_dates 1 |

## 해당 주제를 허용한 집단

| 작품 | 주제 | 조립 | 탈락 |
|---|---|---|---|
| MS25 | children | 2/4 | child_age 2 |
| MS16 | children | 2/4 | child_age 2 |
| MS17 | children | 2/4 | child_age 2 |
| MS24 | parents | 16/16 | - |
| MS15 | parents | 16/16 | - |
| MS26 | partner | 7/15 | place_or_slot 7, insufficient_dates 1 |
| MS18 | partner | 14/15 | insufficient_dates 1 |
| MS19 | partner | 10/15 | place_or_slot 4, insufficient_dates 1 |

## 추천

한 사용자에게 실제로 고른 작품 한 편이다. 대표작 검증이 실패하면 이전 작품으로 돌아간다.

- MS21: 13
- MS13: 12
- MS23: 10
- MS22: 10
- MS26: 4
- MS24: 4
- MS11: 3
- MS25: 2
- MS18: 1
- MS14: 1

수치는 [results.json](results.json)에 있다. 문장이 달라졌다는 사실만으로 개인화 체감을 성공으로 보지 않는다.
