# 로컬 모델 출력 전문

각 블록은 저장된 응답의 message.content 그대로다. 원호출 JSON에 요청·모델 메타데이터·측정 스냅숏도 있다.

## W01 · A-motive-direct · design

종료 stop · 출력 263토큰

```text
{
  "candidates": [
    {
      "anchor": 1,
      "goal": "Secure specific academic records.",
      "cause": "Duplicate makes recipient a copy.",
      "falseBelief": "Original is safe in archive.",
      "truth": "Original is transferred via relay.",
      "action": "forward",
      "rival": "conceal",
      "early": "absent",
      "decisive": "original",
      "choices": [
        "publish",
        "hold"
      ]
    },
    {
      "anchor": 0,
      "goal": "Prevent rival's unauthorized access.",
      "cause": "Move transfers original.",
      "falseBelief": "Rival lacks necessary access.",
      "truth": "Rival gained access via loan.",
      "action": "move",
      "rival": "duplicate",
      "early": "arrived",
      "decisive": "piece",
      "choices": [
        "entrust",
        "publish"
      ]
    }
  ]
}
```

## W01 · A-motive-direct · repair

종료 stop · 출력 27토큰

```text
{"action":"forward","rival":"conceal","early":"absent","decisive":"original","choices":["publish","hold"]}
```

## W01 · A-motive-direct · display

종료 stop · 출력 250토큰

```text
{
  "title": "기억의 파편",
  "hook": "낡은 책장에서 낯선 이름표가 발견된다.",
  "chapter1": "어린 시절, 운동장에는 종이 손목띠가 둘러져 있었다.",
  "initialClue": "실습 도서관에서 오래된 대출 카드가 나왔다.",
  "hypothesis": "이 기록들은 한 인물의 연속된 경험을 보여준다.",
  "chapter2": "성인이 된 후, 도서관에서 일하며 또 다른 기억을 마주했다.",
  "test": "두 시기, 도서관에서의 역할과 경험이 달라졌다.",
  "truth": "필요한 기록은 이미 다른 곳으로 옮겨진 상태였다.",
  "choice1": "기록을 공개한다.",
  "outcome1": "기록은 대중에게 공개되고 원본은 기록 보관소에 남는다.",
  "choice2": "기록을 보류한다.",
  "outcome2": "기록은 개인의 소유로 남고 원본은 플레이어에게 넘어간다."
}
```

## W02 · C-partial-direct · design

종료 stop · 출력 264토큰

```text
{
  "candidates": [
    {
      "anchor": 1,
      "goal": "Steal family recipe book.",
      "cause": "Conceal hides original in place.",
      "falseBelief": "He saw the book move.",
      "truth": "She never touched the book.",
      "action": "move",
      "rival": "duplicate",
      "early": "absent",
      "decisive": "original",
      "choices": [
        "publish",
        "hold"
      ]
    },
    {
      "anchor": 0,
      "goal": "Frame neighbor for theft.",
      "cause": "Forward transfers original via relay.",
      "falseBelief": "Package arrived at destination.",
      "truth": "Relay never possessed item.",
      "action": "forward",
      "rival": "split",
      "early": "arrived",
      "decisive": "via",
      "choices": [
        "entrust",
        "publish"
      ]
    }
  ]
}
```

## W02 · C-partial-direct · repair

종료 stop · 출력 26토큰

```text
{"action":"move","rival":"duplicate","early":"absent","decisive":"original","choices":["publish","hold"]}
```

## W02 · C-partial-direct · display

종료 stop · 출력 284토큰

```text
{
  "title": "기억의 조각들",
  "hook": "낡은 서랍 속에서 발견된 낯선 종이 조각이 시간을 뒤흔든다.",
  "chapter1": "1981년, 작은 인쇄소에서 낯선 인쇄물의 흔적을 발견했다.",
  "initialClue": "낡은 버스 승차권과 함께 발견된 흐릿한 종이 조각이 존재한다.",
  "hypothesis": "이 물건들은 과거의 어떤 중요한 사건과 연결되어 있을 것이다.",
  "chapter2": "1992년, 학업을 중단하고 일을 시작한 한 인물의 삶이 교차한다.",
  "test": "조각과 승차권의 시점 차이를 통해 사건의 단편을 맞춰보자.",
  "truth": "원래 책은 건드려지지 않았으나, 누군가는 움직였다고 믿었다.",
  "choice1": "발표한다.",
  "outcome1": "모두가 알게 되나, 진실은 기록 보관소에 남는다.",
  "choice2": "보류한다.",
  "outcome2": "나만이 알게 되나, 그 권한은 내 손에 남는다."
}
```

## W03 · A-motive-guided · design

종료 stop · 출력 251토큰

```text
{
  "candidates": [
    {
      "anchor": 1,
      "goal": "Hide valuable loan card.",
      "cause": "conceal hides original in place",
      "falseBelief": "Card still accessible later.",
      "truth": "Card is permanently misplaced.",
      "action": "conceal",
      "rival": "move",
      "early": "absent",
      "decisive": "original",
      "choices": ["publish", "hold"]
    },
    {
      "anchor": 2,
      "goal": "Frame colleague for misuse.",
      "cause": "duplicate makes recipient a copy",
      "falseBelief": "Copy looks identical to original.",
      "truth": "Original was subtly altered.",
      "action": "duplicate",
      "rival": "forward",
      "early": "arrived",
      "decisive": "piece",
      "choices": ["entrust", "publish"]
    }
  ]
}
```

## W03 · A-motive-guided · repair

종료 stop · 출력 27토큰

```text
{"action":"conceal","rival":"move","early":"absent","decisive":"original","choices":["hold","publish"]}
```

## W03 · A-motive-guided · display

종료 stop · 출력 302토큰

```text
{
  "title": "기억의 서가",
  "hook": "어떤 책을 잃어버린 듯, 오래된 기억들이 흐릿하게 겹쳐진다.",
  "chapter1": "낡은 도서관에서 발견된 이름표가 낯선 학창 시절을 소환한다.",
  "initialClue": "운동장에서 발견된 전단지와 오래된 대출 카드가 함께 놓여있다.",
  "hypothesis": "주인공은 과거의 어떤 중요한 물건을 숨기려 했을 것이다.",
  "chapter2": "또 다른 시점에서, 현재의 직장이 과거의 어떤 행적과 연결되어 있음을 암시한다.",
  "test": "현재의 도서관에서 특정 장소에 카드가 실제로 있는지 확인한다.",
  "truth": "그것은 영원히 잊히기를 바란 기억의 조각이었고, 숨김은 영구적인 상실을 의미했다.",
  "choice1": "기억을 공개한다 (Publish)",
  "outcome1": "기억은 모두에게 알려지나, 주인공은 그 물건을 되찾지 못한다.",
  "choice2": "기억을 간직한다 (Hold)",
  "outcome2": "기억은 비밀로 남으나, 주인공은 그 물건의 흔적을 완전히 놓치게 된다."
}
```

## W04 · A-partial-guided · design

종료 stop · 출력 242토큰

```text
{
  "candidates": [
    {
      "anchor": 1,
      "goal": "Frame rival for missing documents.",
      "cause": "Forward original via relay.",
      "falseBelief": "Recipient received true file.",
      "truth": "Original remains at source.",
      "action": "forward",
      "rival": "duplicate",
      "early": "absent",
      "decisive": "original",
      "choices": ["publish", "entrust"]
    },
    {
      "anchor": 2,
      "goal": "Hide sensitive personal records.",
      "cause": "Conceal hides original in place.",
      "falseBelief": "Record is securely hidden.",
      "truth": "Fragment is misplaced.",
      "action": "conceal",
      "rival": "split",
      "early": "arrived",
      "decisive": "piece",
      "choices": ["hold", "publish"]
    }
  ]
}
```

## W04 · A-partial-guided · repair

종료 stop · 출력 27토큰

```text
{"action":"forward","rival":"duplicate","early":"absent","decisive":"original","choices":["publish","entrust"]}
```

## W04 · A-partial-guided · display

종료 stop · 출력 259토큰

```text
{
  "title": "기억의 파편들",
  "hook": "그는 매번 같은 장소에서 낯선 물건을 주워 들었다.",
  "chapter1": "어린 시절, 운동장에서 발견한 종이 손목띠는 잊히지 않았다.",
  "initialClue": "낡은 도서관 대출 카드에는 오래된 날짜가 찍혀 있었다.",
  "hypothesis": "그는 두 시기 동안 도서관을 이용하며 무언가를 숨기려 했을 것이다.",
  "chapter2": "성인이 된 후, 도서관에서 일하며 그는 또 다른 기록을 접했다.",
  "test": "그가 보관하던 물건들의 출처를 추적하는 것이 중요해졌다.",
  "truth": "그의 행동은 중요한 원본 자료를 안전하게 지키기 위한 조치였다.",
  "choice1": "공개한다",
  "outcome1": "모두가 기록의 진실을 알게 되었다.",
  "choice2": "신탁한다",
  "outcome2": "기록은 지정된 곳에 안전하게 보관되었다."
}
```

## W05 · B-motive-direct · design

종료 stop · 출력 242토큰

```text
{
  "candidates": [
    {
      "anchor": 0,
      "goal": "Steal sensitive company ledger.",
      "cause": "Duplicating ledger for profit.",
      "falseBelief": "Boss trusts duplicate copy.",
      "truth": "Original ledger moved secretly.",
      "action": "forward",
      "rival": "conceal",
      "early": "absent",
      "decisive": "original",
      "choices": ["publish", "entrust"]
    },
    {
      "anchor": 0,
      "goal": "Frame rival for embezzlement.",
      "cause": "Splitting forged documents.",
      "falseBelief": "Recipient owns all evidence.",
      "truth": "Original documents remain hidden.",
      "action": "split",
      "rival": "duplicate",
      "early": "arrived",
      "decisive": "piece",
      "choices": ["hold", "hold"]
    }
  ]
}
```

## W05 · B-motive-direct · repair

종료 stop · 출력 28토큰

```text
{"action":"forward","rival":"conceal","early":"absent","decisive":"original","choices":["publish","entrust"]}
```

## W05 · B-motive-direct · display

종료 stop · 출력 318토큰

```text
{
  "title": "기억의 잔상",
  "hook": "그는 왜 갑자기 낡은 체육관의 손목띠를 만지작거렸을까?",
  "chapter1": "어린 시절, 운동장 구석에서 우연히 발견한 반사 조끼의 감촉이 그를 괴롭혔다.",
  "initialClue": "낡은 기록물 더미 속에서 반짝이는 작은 금속 조각이 발견되었다.",
  "hypothesis": "그 금속 조각은 과거의 어떤 중요한 약속을 상기시키려는 것 같다.",
  "chapter2": "성인이 된 그는 물류창고의 낯선 공기 속에서 잊고 있던 열망을 되살렸다.",
  "test": "그는 조각을 특정 장소에 다시 두고, 그 장소의 변화를 면밀히 살폈다.",
  "truth": "그의 행동은 정보를 훔치기 위함이었으나, 실제로는 기록을 숨기려는 것이었다.",
  "choice1": "그는 이 사실을 대중에게 공개할 것인가?",
  "outcome1": "공개 시, 기록은 공개된 기록 보관소로 이동한다.",
  "choice2": "그는 이 사실을 누군가에게 맡길 것인가?",
  "outcome2": "위탁 시, 기록은 목격자의 관리 하에 남게 된다."
}
```

## W06 · C-motive-guided · design

종료 stop · 출력 265토큰

```text
{
  "candidates": [
    {
      "anchor": 1,
      "goal": "Suppress embarrassing past financial records.",
      "cause": "Conceal original payment receipt.",
      "falseBelief": "Recipient destroyed original document.",
      "truth": "Recipient merely held original.",
      "action": "conceal",
      "rival": "duplicate",
      "early": "absent",
      "decisive": "original",
      "choices": [
        "publish",
        "hold"
      ]
    },
    {
      "anchor": 0,
      "goal": "Ensure proof of timely transit survives.",
      "cause": "Forward original bus ticket copy.",
      "falseBelief": "Relay agent lost the original.",
      "truth": "Relay agent kept the original.",
      "action": "forward",
      "rival": "move",
      "early": "arrived",
      "decisive": "piece",
      "choices": [
        "entrust",
        "publish"
      ]
    }
  ]
}
```

## W06 · C-motive-guided · repair

종료 stop · 출력 37토큰

```text
{"action": "forward", "rival": "move", "early": "arrived", "decisive": "piece", "choices": ["entrust", "publish"]}
```

## W06 · C-motive-guided · display

종료 stop · 출력 261토큰

```text
{
  "title": "시간의 조각들",
  "hook": "오래된 종이 조각과 낡은 승차권이 한 장소에 놓여 있었다.",
  "chapter1": "어린 시절, 나는 급히 버스에 올라타 목적지를 향했다.",
  "initialClue": "손때 묻은 종이 조각 하나가 바닥에 떨어져 있었다.",
  "hypothesis": "이 조각은 잊힌 약속의 증거일 것이다.",
  "chapter2": "성인이 된 후, 나는 지역 방송국의 봉사자가 되었다.",
  "test": "그 조각이 내가 기억하는 시간대와 일치하는지 확인했다.",
  "truth": "그것은 누군가 중요한 이동을 증명하기 위해 남긴 흔적이었다.",
  "choice1": "조각을 누군가에게 맡기기로 했다.",
  "outcome1": "증인의 손에 그 조각이 남게 되었다.",
  "choice2": "조각을 공개적으로 기록하기로 결정했다.",
  "outcome2": "그 조각은 기록 보관소에 보관되었다."
}
```

## W07 · B-partial-direct · design

종료 stop · 출력 241토큰

```text
{
  "candidates": [
    {
      "anchor": 0,
      "goal": "Reclaim ancestral family heirloom.",
      "cause": "Unauthorized sale of artifact.",
      "falseBelief": "Original is secretly held.",
      "truth": "Original was sold legally.",
      "action": "forward",
      "rival": "conceal",
      "early": "absent",
      "decisive": "original",
      "choices": ["publish", "hold"]
    },
    {
      "anchor": 0,
      "goal": "Sabotage rival's upcoming project.",
      "cause": "Misdirected data transfer.",
      "falseBelief": "Recipient received correct file.",
      "truth": "Recipient received corrupted copy.",
      "action": "duplicate",
      "rival": "split",
      "early": "arrived",
      "decisive": "piece",
      "choices": ["entrust", "publish"]
    }
  ]
}
```

## W07 · B-partial-direct · repair

종료 stop · 출력 27토큰

```text
{"action":"forward","rival":"conceal","early":"absent","decisive":"original","choices":["publish","hold"]}
```

## W07 · B-partial-direct · display

종료 stop · 출력 254토큰

```text
{
  "title": "기억의 잔상",
  "hook": "낡은 손목띠와 반사 조끼가 같은 인물에게 나타났다.",
  "chapter1": "오래된 학교 체육관에서 낯선 손목띠를 발견했다.",
  "initialClue": "체육관 바닥에 찍힌 희미한 긁힘 자국이 눈에 띈다.",
  "hypothesis": "이것은 과거의 어떤 사건과 관련이 있을 것이다.",
  "chapter2": "몇 년 후, 물류창고에서 다시 반사 조끼를 보게 된다.",
  "test": "조끼 주머니 속에서 작은 종이 조각을 발견한다.",
  "truth": "유산은 몰래 숨겨진 것이 아니라 정당하게 팔렸다.",
  "choice1": "사실을 대중에게 공개한다.",
  "outcome1": "기록 보관소에 모든 것이 보관된다.",
  "choice2": "이 사실을 나만 알고 간직한다.",
  "outcome2": "이 유물은 플레이어의 소유가 된다."
}
```

## W08 · A-partial-direct · design

종료 stop · 출력 255토큰

```text
{
  "candidates": [
    {
      "anchor": 0,
      "goal": "Reclaim lost family archive.",
      "cause": "Original transfers via relay.",
      "falseBelief": "Archive vanished permanently.",
      "truth": "Archive is misplaced locally.",
      "action": "forward",
      "rival": "conceal",
      "early": "absent",
      "decisive": "original",
      "choices": [
        "publish",
        "hold"
      ]
    },
    {
      "anchor": 1,
      "goal": "Frame rival for past theft.",
      "cause": "Duplicate makes recipient a copy.",
      "falseBelief": "Rival possesses evidence.",
      "truth": "Evidence is duplicated elsewhere.",
      "action": "duplicate",
      "rival": "move",
      "early": "arrived",
      "decisive": "piece",
      "choices": [
        "entrust",
        "publish"
      ]
    }
  ]
}
```

## W08 · A-partial-direct · repair

종료 stop · 출력 27토큰

```text
{"action":"forward","rival":"conceal","early":"absent","decisive":"original","choices":["publish","hold"]}
```

## W08 · A-partial-direct · display

종료 stop · 출력 271토큰

```text
{
  "title": "기억의 서가",
  "hook": "주인공은 낯선 장소에서 오래된 책갈피를 발견한다.",
  "chapter1": "어린 시절, 운동장에서 받은 종이 손목띠가 기억을 자극한다.",
  "initialClue": "도서관에서 발견된 대출 카드에 낯선 날짜가 찍혀 있다.",
  "hypothesis": "이 기억들은 과거의 특정 사건과 연결되어 있을 것이다.",
  "chapter2": "성인이 되어 도서관에서 일하며 과거의 조각들을 모으기 시작한다.",
  "test": "관련 문서들을 대조하며 기억의 일관성을 확인한다.",
  "truth": "찾으려던 기록은 멀리 사라진 것이 아니라 근처에 잘못 보관되어 있었다.",
  "choice1": "기록을 공개적으로 발표한다.",
  "outcome1": "기록은 대중에게 알려지고, 주인공은 기록의 소유권을 얻는다.",
  "choice2": "기록을 개인적으로 보관한다.",
  "outcome2": "기록은 주인공 자신에게만 남고, 대중은 알지 못한다."
}
```

## W09 · C-partial-guided · design

종료 stop · 출력 248토큰

```text
{
  "candidates": [
    {
      "anchor": 1,
      "goal": "Hide incriminating debt payment proof.",
      "cause": "Duplicate sensitive loan document.",
      "falseBelief": "Original copy is now safely destroyed.",
      "truth": "Duplicate is held by rival.",
      "action": "duplicate",
      "rival": "forward",
      "early": "absent",
      "decisive": "original",
      "choices": ["publish", "entrust"]
    },
    {
      "anchor": 0,
      "goal": "Ensure vital schedule change remains secret.",
      "cause": "Split official travel itinerary.",
      "falseBelief": "Split pieces cannot be reassembled.",
      "truth": "Rival possesses one key piece.",
      "action": "split",
      "rival": "move",
      "early": "arrived",
      "decisive": "piece",
      "choices": ["hold", "publish"]
    }
  ]
}
```

## W09 · C-partial-guided · repair

종료 stop · 출력 26토큰

```text
{"action":"split","rival":"move","early":"arrived","decisive":"piece","choices":["hold","publish"]}
```

## W09 · C-partial-guided · display

종료 stop · 출력 291토큰

```text
{
  "title": "시간의 조각들",
  "hook": "오래된 종이 조각들이 낯선 시간을 속삭인다.",
  "chapter1": "1981년, 인쇄소에서 발견된 작은 글자들이 첫 단서를 남겼다.",
  "initialClue": "낡은 종이 조각 하나가 1981년의 흔적을 보여준다.",
  "hypothesis": "이 조각들은 누군가 중요한 약속을 숨기기 위해 찢어낸 것 같다.",
  "chapter2": "1992년, 버스 안에서 발견된 승차권은 갑작스러운 삶의 전환을 알린다.",
  "test": "현재 남아있는 모든 조각들을 모아보려는 시도를 해본다.",
  "truth": "경쟁자가 핵심 조각 하나를 가지고 있어 완전한 그림은 불가능하다.",
  "choice1": "조각들을 모두 숨긴다.",
  "outcome1": "모든 조각은 비밀리에 보관되지만, 진실은 영원히 흩어진다.",
  "choice2": "조각들을 공개한다.",
  "outcome2": "조각들은 기록으로 남지만, 진실의 핵심은 여전히 경쟁자 손에 있다."
}
```

## W10 · C-motive-direct · design

종료 stop · 출력 254토큰

```text
{
  "candidates": [
    {
      "anchor": 0,
      "goal": "Silencing rival's damaging secret.",
      "cause": "Move transfers original document.",
      "falseBelief": "Original is kept safe.",
      "truth": "Original was already lost.",
      "action": "forward",
      "rival": "conceal",
      "early": "absent",
      "decisive": "original",
      "choices": [
        "publish",
        "hold"
      ]
    },
    {
      "anchor": 1,
      "goal": "Securing inheritance from relative.",
      "cause": "Duplicate makes recipient a copy.",
      "falseBelief": "Recipient has the key.",
      "truth": "Key was never given.",
      "action": "split",
      "rival": "duplicate",
      "early": "arrived",
      "decisive": "piece",
      "choices": [
        "entrust",
        "publish"
      ]
    }
  ]
}
```

## W10 · C-motive-direct · repair

종료 stop · 출력 27토큰

```text
{"action":"forward","rival":"conceal","early":"absent","decisive":"original","choices":["publish","hold"]}
```

## W10 · C-motive-direct · display

종료 stop · 출력 310토큰

```text
{
  "title": "기억의 파편",
  "hook": "오래된 종이 조각과 낡은 승차권이 한 장소에 놓여 있었다.",
  "chapter1": "1981년, 동네 인쇄소에서 낯선 종이 조각을 발견했다.",
  "initialClue": "낡은 종이 조각과 1992년 버스 승차권이 함께 존재한다.",
  "hypothesis": "이 물건들은 한 인물의 삶의 중요한 전환점을 보여주는 증거일 것이다.",
  "chapter2": "1992년, 청소년기는 갑작스레 일터로 향하는 길목에 있었다.",
  "test": "관찰된 물건들의 시점 차이가 어떤 의도를 암시하는지 확인해야 한다.",
  "truth": "기록된 사실들은 누군가의 치명적인 비밀을 덮으려는 시도였으나, 이미 원본은 사라진 상태였다.",
  "choice1": "그 비밀을 세상에 알리는 길을 택한다.",
  "outcome1": "정보는 대중에게 공개되고, 비밀은 기록 보관소로 넘어간다.",
  "choice2": "비밀을 계속 숨기는 쪽을 선택한다.",
  "outcome2": "그 기록은 소유자의 개인적인 영역에 남겨지게 된다."
}
```

## W11 · B-partial-guided · design

종료 stop · 출력 261토큰

```text
{
  "candidates": [
    {
      "anchor": 0,
      "goal": "Steal valuable artifact for debt.",
      "cause": "Split valuable artifact.",
      "falseBelief": "Original is safe now.",
      "truth": "Split part is traceable.",
      "action": "split",
      "rival": "forward",
      "early": "absent",
      "decisive": "original",
      "choices": [
        "publish",
        "hold"
      ]
    },
    {
      "anchor": 0,
      "goal": "Sabotage rival's reputation.",
      "cause": "Duplicate incriminating letter.",
      "falseBelief": "Recipient won't read copy.",
      "truth": "Recipient checks original.",
      "action": "duplicate",
      "rival": "move",
      "early": "arrived",
      "decisive": "original",
      "choices": [
        "entrust",
        "publish"
      ]
    }
  ]
}
```

## W11 · B-partial-guided · repair

종료 stop · 출력 27토큰

```text
{"action":"duplicate","rival":"move","early":"arrived","decisive":"original","choices":["entrust","publish"]}
```

## W11 · B-partial-guided · display

종료 stop · 출력 308토큰

```text
{
  "title": "기억의 그림자",
  "hook": "낡은 손목띠와 반사 조끼, 그 두 물건의 존재가 기묘한 연결고리를 만든다.",
  "chapter1": "체육관의 열기 속, 열다섯 살의 나는 어떤 약속을 지키려 했는가.",
  "initialClue": "어떤 문서의 복사본이 발견되었으나, 원본의 행방은 불분명하다.",
  "hypothesis": "상대방이 복사본만 볼 것이라 믿고 행동을 취했다.",
  "chapter2": "창고의 차가움 속, 스물한 살의 나는 과거의 흔적을 지우려 했다.",
  "test": "수신자가 복사본을 읽었는지, 아니면 원본을 확인했는지 관찰해야 한다.",
  "truth": "수신자는 원본을 확인했고, 이는 의도된 파괴 행위의 반전을 가져왔다.",
  "choice1": "문서를 타인에게 맡긴다.",
  "outcome1": "목격자가 증거를 소지하게 되며, 사건은 사적인 영역에 머문다.",
  "choice2": "문서를 공개한다.",
  "outcome2": "공중에게 기록이 남으며, 사건은 공적인 영역으로 확대된다."
}
```

## W12 · B-motive-guided · design

종료 stop · 출력 264토큰

```text
{
  "candidates": [
    {
      "anchor": 0,
      "goal": "Inherit family business; discredit rival.",
      "cause": "forward transfers original via relay",
      "falseBelief": "Rival possesses vital ledger.",
      "truth": "Original ledger was never moved.",
      "action": "forward",
      "rival": "conceal",
      "early": "absent",
      "decisive": "original",
      "choices": [
        "publish",
        "entrust"
      ]
    },
    {
      "anchor": 0,
      "goal": "Prevent embarrassing secret release.",
      "cause": "duplicate makes recipient a copy",
      "falseBelief": "Copy is useless without source.",
      "truth": "Copy is identical and functional.",
      "action": "duplicate",
      "rival": "move",
      "early": "arrived",
      "decisive": "piece",
      "choices": [
        "hold",
        "hold"
      ]
    }
  ]
}
```

## W12 · B-motive-guided · repair

종료 stop · 출력 38토큰

```text
{"action": "forward", "rival": "conceal", "early": "absent", "decisive": "original", "choices": ["publish", "entrust"]}
```

## W12 · B-motive-guided · display

종료 stop · 출력 290토큰

```text
{
  "title": "기억의 잔상",
  "hook": "낡은 손목띠와 반사 조끼가 다른 시간의 흔적을 남겼다.",
  "chapter1": "열다섯 살, 체육관에서 손목띠를 찬 주인공은 작은 경쟁심을 느꼈다.",
  "initialClue": "창고에서 발견된 반사 조끼는 낯선 무게감을 지니고 있었다.",
  "hypothesis": "상대방이 중요한 장부를 숨겼다고 생각하며 갈등이 시작되었다.",
  "chapter2": "스물한 살, 주인공은 가업을 물려받기 위해 맞서 싸우고 있었다.",
  "test": "주인공은 장부의 실제 위치에 대해 의문을 품기 시작했다.",
  "truth": "진짜 장부는 애초에 옮겨진 적이 없었다는 사실이 드러났다.",
  "choice1": "대중에게 사실을 공개할 것인가?",
  "outcome1": "진실이 공개되자, 경쟁자는 기록 보관소로 이동했다.",
  "choice2": "믿을 만한 이에게 맡길 것인가?",
  "outcome2": "믿는 이에게 맡기자, 증인들이 상황을 목격하게 되었다."
}
```
