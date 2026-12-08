# 장면 연출 저작 규격

NOWHERE-007 기준이며 작품의 장면을 저작하는 Opus와 편집자가 사용한다. Story Package의 `variant`가 연출 주소다. `web/src/direction-data.json`에 작품 ID를 만들고 각 변형 ID를 정확히 적는다. `.scene` 원고와 연출표는 같은 변경으로 제출한다. 현재 네 패키지의 본문, 해시, 플레이 큐는 연출 설정의 영향을 받지 않는다.

## 구조

```json
{
  "MSxx": {
    "default": {
      "asset": "yard",
      "tone": "bright",
      "sound": "air"
    },
    "scenes": {
      "day.open.park": {
        "place": "학교 운동장",
        "time": "오후",
        "season": "spring",
        "weather": "clear",
        "light": "window",
        "camera": "wide"
      },
      "day.wait": {
        "camera": "close",
        "sound": "silence",
        "cast": "off",
        "scope": "beat",
        "cut": "black"
      }
    },
    "cast": {
      "미정": "witness"
    }
  }
}
```

| 필드 | 값과 동작 |
| --- | --- |
| `asset` | `title`, `library`, `yard`, `gym`, `alley`, `warehouse`, `booth`, `print`, `office`. 자산을 추가할 때는 `direction.ts`의 카탈로그, 로컬 WebP, 아트 출처 표를 갱신한다. |
| `place`, `time` | 장면의 촬영 장소·시간을 위한 짧은 한국어 표기. 둘 다 생략하면 작품 제목만 표시된다. 실제 사진 기록의 날짜와 장소는 기록 카드에 원문으로 표시한다. |
| `tone` | `still` 청회색의 고요, `rain` 잿빛 청색, `night` 깊은 남색, `plum` 적자색, `warm` 따뜻한 갈색, `bright` 햇빛. 감정의 용도는 작품이 정한다. |
| `season`, `weather` | `spring/summer/autumn/winter`, `clear/rain/snow`. 계절은 색 보정에, 날씨는 절차적 움직임에 쓰인다. |
| `light` | `window` 창빛, `fluorescent` 형광등, `practical` 실내 조명. |
| `camera` | `wide`와 `close`. 같은 원판에서 크롭과 중심점을 바꾼다. |
| `effect` | `dust` 또는 `haze`. 적은 수의 합성 레이어로 깊이를 더한다. |
| `sound` | `title/room/rain/air/machinery/radio/silence/final`. 대사는 합성하지 않는다. `silence`는 환경음과 베드를 빠르게 감쇠한다. |
| `cast` | 작품 표의 `cast`는 원고의 발화자 이름을 `clerk/guest/witness/porter`에 매핑한다. 장면별로 최대 두 윤곽을 배열로 고정하거나 `"off"`로 끈다. 평소에는 발화자에 맞춘다. |
| `cut` | `dissolve/black/hard`. 배경·톤·카메라 등의 시각 설정이 바뀌는 지점에 적용한다. 동일 설정의 대사 사이에는 배경 컷이 없다. |
| `scope` | 기본 `hold`는 다음 명시 설정으로 덮을 때까지 같은 프롤로그·챕터·히든·엔딩 안에서 지속한다. `beat`는 현재 변형의 모든 블록에만 적용한다. 이어하기도 같은 범위를 복원한다. |

작품 기본값에서 시작해 현재 변형까지 값별로 덮는다. 각 섹션이 새로 시작하면 이전 섹션의 연출을 물려받지 않는다. 명시 자산이 없는 섹션은 첫 변형의 첫 연출 문구에 한 번만 장소 단어 검사 호환 규칙을 적용한다. 대사와 선택 문장은 장소를 바꾸지 않는다. 타이틀과 최종 제목 큐는 플레이어의 공통 연출이다.

## 제출 전 확인

1. 각 변형에서 배경, 인물 등장, 시점과 조명의 변화가 필요한 순간을 원고와 대조한다. 같은 공간에서 대사만 바뀌는 구간에는 새 설정을 추가하지 않는다.
2. 특정 대사 직전에 컷이나 침묵이 필요하면 해당 구간을 별도 변형 경계에 배치한다. 분기 안의 문장마다 카메라를 재해석하지 않는다.
3. 장소와 날씨가 실제 기억에 대한 새 사실처럼 읽히지 않는지 검토한다. 인물 표현에는 허구 인물의 일관된 윤곽을 지정한다.
4. 단서나 히든을 사용하는 작품은 발견 경로와 본편 경로를 모두 플레이한다. 한 장짜리 선택극은 모든 선택의 후속 장면과 엔딩을 비교한다.
5. 데스크톱과 세로 화면에서 첫 장면, 가장 긴 대사와 선택, 기록, 침묵, 엔딩을 플레이한다. 효과가 꺼진 상태에서도 감정 변화와 진행 상태가 읽혀야 한다.
