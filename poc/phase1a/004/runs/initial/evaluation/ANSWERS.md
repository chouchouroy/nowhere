# 관리자용 정답지

가상 세계의 전제·관찰과 로컬 모델이 쓴 의미를 따로 확인한다. 기술 통과 작품도 독립 독자가 평가한다.

## W01 · A-motive-direct

목적　Secure specific academic records.

행동 원인　Duplicate makes recipient a copy.

초기 가설　Original is safe in archive.

진실　Original is transferred via relay.

모델 기호　conceal → forward

기억 관계　{"key":"credential/mem-a-02.objects[1]+mem-a-03.objects[0]","kind":"credential","factIds":["mem-a-02.objects[1]","mem-a-03.objects[0]"]}

발췌된 원본 필드　[{"id":"mem-a-02.objects[1]","value":"이름 스티커","source":"visual_observation","place":"초등학교 교실","date":"1996-03-02","age":7,"policy":{}},{"id":"mem-a-03.objects[0]","value":"종이 손목띠","source":"visual_observation","place":"학교 운동장","date":"2003-05-17","age":15,"policy":{}}]

초기·결정적 관찰　absent / original

두 세계의 전개　{"truth":{"performed":true,"state":{"origin":false,"recipient":true,"visible":false,"relay":true,"fragment":false},"observations":{"absent":false,"arrived":true,"original":false,"via":true,"received":true,"piece":false}},"rival":{"performed":true,"state":{"origin":true,"recipient":false,"visible":false,"relay":false,"fragment":false},"observations":{"absent":false,"arrived":false,"original":true,"via":false,"received":false,"piece":false}},"shared":["absent"],"distinguishes":["original","via","received"]}

선택 상태　[{"audience":"public","custody":"archive"},{"audience":"private","custody":"player"}]

기억 제거·값만 중화한 결과　[{"id":"mem-a-02.objects[1]","mode":"remove","referenceIntact":false,"relationIntact":false,"truthActionPossible":false,"rivalActionPossible":false,"decisiveAvailable":false,"revealSupported":false},{"id":"mem-a-02.objects[1]","mode":"neutralize","referenceIntact":true,"relationIntact":false,"truthActionPossible":false,"rivalActionPossible":true,"decisiveAvailable":false,"revealSupported":false},{"id":"mem-a-03.objects[0]","mode":"remove","referenceIntact":false,"relationIntact":false,"truthActionPossible":false,"rivalActionPossible":true,"decisiveAvailable":false,"revealSupported":false},{"id":"mem-a-03.objects[0]","mode":"neutralize","referenceIntact":true,"relationIntact":false,"truthActionPossible":false,"rivalActionPossible":true,"decisiveAvailable":false,"revealSupported":false}]

기술 오류　[]

## W02 · C-partial-direct

목적　Steal family recipe book.

행동 원인　Conceal hides original in place.

초기 가설　He saw the book move.

진실　She never touched the book.

모델 기호　duplicate → move

기억 관계　{"key":"work/mem-c-03.userStatement+mem-c-04.userStatement","kind":"work","factIds":["mem-c-03.userStatement","mem-c-04.userStatement"]}

발췌된 원본 필드　[{"id":"mem-c-03.userStatement","value":"이듬해 열일곱에 학교를 그만두고 일하기 시작했다.","source":"user_stated","place":"버스","date":"1992-05-19","age":16,"policy":{"kind":"left_school","allowed":true,"note":"진술된 사실만 사용할 것. 가정 파탄으로 확장하지 말 것"}},{"id":"mem-c-04.userStatement","value":"2016년부터 동네 라디오에서 자원봉사를 했다.","source":"user_stated","place":"동네 라디오 부스","date":"2016-03-08","age":40,"policy":{}}]

초기·결정적 관찰　absent / original

두 세계의 전개　{"truth":{"performed":true,"state":{"origin":false,"recipient":true,"visible":false,"relay":false,"fragment":false},"observations":{"absent":false,"arrived":true,"original":false,"via":false,"received":true,"piece":false}},"rival":{"performed":false,"observations":{}},"shared":[],"distinguishes":[]}

선택 상태　[null,null]

기억 제거·값만 중화한 결과　[{"id":"mem-c-03.userStatement","mode":"remove","referenceIntact":false,"relationIntact":false,"truthActionPossible":false,"rivalActionPossible":false,"decisiveAvailable":false,"revealSupported":false},{"id":"mem-c-03.userStatement","mode":"neutralize","referenceIntact":true,"relationIntact":false,"truthActionPossible":false,"rivalActionPossible":false,"decisiveAvailable":false,"revealSupported":false},{"id":"mem-c-04.userStatement","mode":"remove","referenceIntact":false,"relationIntact":false,"truthActionPossible":false,"rivalActionPossible":false,"decisiveAvailable":false,"revealSupported":false},{"id":"mem-c-04.userStatement","mode":"neutralize","referenceIntact":true,"relationIntact":false,"truthActionPossible":false,"rivalActionPossible":false,"decisiveAvailable":false,"revealSupported":false}]

기술 오류　[{"code":"cause","path":[]},{"code":"initial_evidence","path":[]},{"code":"indistinguishable","path":[]},{"code":"non_refuting_evidence","path":[]},{"code":"premature_reveal","path":[0,3]},{"code":"invalid_choice","path":[0,4]},{"code":"incomplete_path","path":[0]},{"code":"premature_reveal","path":[1,3]},{"code":"invalid_choice","path":[1,4]},{"code":"incomplete_path","path":[1]},{"code":"identical_choices","path":[]},{"code":"premature_reveal","path":[0,3]},{"code":"invalid_choice","path":[0,4]},{"code":"incomplete_path","path":[0]},{"code":"premature_reveal","path":[1,3]},{"code":"invalid_choice","path":[1,4]},{"code":"incomplete_path","path":[1]},{"code":"identical_choices","path":[]}]

## W03 · A-motive-guided

목적　Hide valuable loan card.

행동 원인　conceal hides original in place

초기 가설　Card still accessible later.

진실　Card is permanently misplaced.

모델 기호　move → conceal

기억 관계　{"key":"credential/mem-a-02.objects[1]+mem-a-03.objects[0]","kind":"credential","factIds":["mem-a-02.objects[1]","mem-a-03.objects[0]"]}

발췌된 원본 필드　[{"id":"mem-a-02.objects[1]","value":"이름 스티커","source":"visual_observation","place":"초등학교 교실","date":"1996-03-02","age":7,"policy":{}},{"id":"mem-a-03.objects[0]","value":"종이 손목띠","source":"visual_observation","place":"학교 운동장","date":"2003-05-17","age":15,"policy":{}}]

초기·결정적 관찰　absent / original

두 세계의 전개　{"truth":{"performed":true,"state":{"origin":true,"recipient":false,"visible":false,"relay":false,"fragment":false},"observations":{"absent":false,"arrived":false,"original":true,"via":false,"received":false,"piece":false}},"rival":{"performed":true,"state":{"origin":false,"recipient":true,"visible":false,"relay":false,"fragment":false},"observations":{"absent":false,"arrived":true,"original":false,"via":false,"received":true,"piece":false}},"shared":["absent"],"distinguishes":["original","received"]}

선택 상태　[{"audience":"public","custody":"archive"},{"audience":"private","custody":"player"}]

기억 제거·값만 중화한 결과　[{"id":"mem-a-02.objects[1]","mode":"remove","referenceIntact":false,"relationIntact":false,"truthActionPossible":false,"rivalActionPossible":false,"decisiveAvailable":false,"revealSupported":false},{"id":"mem-a-02.objects[1]","mode":"neutralize","referenceIntact":true,"relationIntact":false,"truthActionPossible":true,"rivalActionPossible":false,"decisiveAvailable":false,"revealSupported":false},{"id":"mem-a-03.objects[0]","mode":"remove","referenceIntact":false,"relationIntact":false,"truthActionPossible":true,"rivalActionPossible":false,"decisiveAvailable":false,"revealSupported":false},{"id":"mem-a-03.objects[0]","mode":"neutralize","referenceIntact":true,"relationIntact":false,"truthActionPossible":true,"rivalActionPossible":false,"decisiveAvailable":false,"revealSupported":false}]

기술 오류　[]

## W04 · A-partial-guided

목적　Frame rival for missing documents.

행동 원인　Forward original via relay.

초기 가설　Recipient received true file.

진실　Original remains at source.

모델 기호　duplicate → forward

기억 관계　{"key":"credential/mem-a-02.objects[1]+mem-a-03.objects[0]","kind":"credential","factIds":["mem-a-02.objects[1]","mem-a-03.objects[0]"]}

발췌된 원본 필드　[{"id":"mem-a-02.objects[1]","value":"이름 스티커","source":"visual_observation","place":"초등학교 교실","date":"1996-03-02","age":7,"policy":{}},{"id":"mem-a-03.objects[0]","value":"종이 손목띠","source":"visual_observation","place":"학교 운동장","date":"2003-05-17","age":15,"policy":{}}]

초기·결정적 관찰　arrived / original

두 세계의 전개　{"truth":{"performed":true,"state":{"origin":false,"recipient":true,"visible":false,"relay":true,"fragment":false},"observations":{"absent":false,"arrived":true,"original":false,"via":true,"received":true,"piece":false}},"rival":{"performed":true,"state":{"origin":true,"recipient":true,"visible":true,"relay":false,"fragment":false},"observations":{"absent":true,"arrived":true,"original":true,"via":false,"received":true,"piece":false}},"shared":["arrived"],"distinguishes":["original","via"]}

선택 상태　[{"audience":"public","custody":"archive"},{"audience":"witness","custody":"witness"}]

기억 제거·값만 중화한 결과　[{"id":"mem-a-02.objects[1]","mode":"remove","referenceIntact":false,"relationIntact":false,"truthActionPossible":false,"rivalActionPossible":false,"decisiveAvailable":false,"revealSupported":false},{"id":"mem-a-02.objects[1]","mode":"neutralize","referenceIntact":true,"relationIntact":false,"truthActionPossible":false,"rivalActionPossible":false,"decisiveAvailable":false,"revealSupported":false},{"id":"mem-a-03.objects[0]","mode":"remove","referenceIntact":false,"relationIntact":false,"truthActionPossible":false,"rivalActionPossible":false,"decisiveAvailable":false,"revealSupported":false},{"id":"mem-a-03.objects[0]","mode":"neutralize","referenceIntact":true,"relationIntact":false,"truthActionPossible":false,"rivalActionPossible":false,"decisiveAvailable":false,"revealSupported":false}]

기술 오류　[]

## W05 · B-motive-direct

목적　Steal sensitive company ledger.

행동 원인　Duplicating ledger for profit.

초기 가설　Boss trusts duplicate copy.

진실　Original ledger moved secretly.

모델 기호　conceal → forward

기억 관계　{"key":"credential/mem-b-01.objects[0]+mem-b-02.objects[0]","kind":"credential","factIds":["mem-b-01.objects[0]","mem-b-02.objects[0]"]}

발췌된 원본 필드　[{"id":"mem-b-01.objects[0]","value":"손목띠","source":"visual_observation","place":"학교 체육관","date":"2017-10-21","age":15,"policy":{}},{"id":"mem-b-02.objects[0]","value":"반사 조끼","source":"visual_observation","place":"물류창고","date":"2023-08-14","age":21,"policy":{}}]

초기·결정적 관찰　absent / original

두 세계의 전개　{"truth":{"performed":true,"state":{"origin":false,"recipient":true,"visible":false,"relay":true,"fragment":false},"observations":{"absent":false,"arrived":true,"original":false,"via":true,"received":true,"piece":false}},"rival":{"performed":true,"state":{"origin":true,"recipient":false,"visible":false,"relay":false,"fragment":false},"observations":{"absent":false,"arrived":false,"original":true,"via":false,"received":false,"piece":false}},"shared":["absent"],"distinguishes":["original","via","received"]}

선택 상태　[{"audience":"public","custody":"archive"},{"audience":"witness","custody":"witness"}]

기억 제거·값만 중화한 결과　[{"id":"mem-b-01.objects[0]","mode":"remove","referenceIntact":false,"relationIntact":false,"truthActionPossible":false,"rivalActionPossible":false,"decisiveAvailable":false,"revealSupported":false},{"id":"mem-b-01.objects[0]","mode":"neutralize","referenceIntact":true,"relationIntact":false,"truthActionPossible":false,"rivalActionPossible":true,"decisiveAvailable":false,"revealSupported":false},{"id":"mem-b-02.objects[0]","mode":"remove","referenceIntact":false,"relationIntact":false,"truthActionPossible":false,"rivalActionPossible":true,"decisiveAvailable":false,"revealSupported":false},{"id":"mem-b-02.objects[0]","mode":"neutralize","referenceIntact":true,"relationIntact":false,"truthActionPossible":false,"rivalActionPossible":true,"decisiveAvailable":false,"revealSupported":false}]

기술 오류　[]

## W06 · C-motive-guided

목적　Ensure proof of timely transit survives.

행동 원인　Forward original bus ticket copy.

초기 가설　Relay agent lost the original.

진실　Relay agent kept the original.

모델 기호　move → forward

기억 관계　{"key":"medium/mem-c-01.objects[0]+mem-c-03.objects[0]","kind":"medium","factIds":["mem-c-01.objects[0]","mem-c-03.objects[0]"]}

발췌된 원본 필드　[{"id":"mem-c-01.objects[0]","value":"종이 조각","source":"visual_observation","place":"동네 인쇄소","date":"1981-09-12","age":6,"policy":{}},{"id":"mem-c-03.objects[0]","value":"승차권","source":"visual_observation","place":"버스","date":"1992-05-19","age":16,"policy":{"kind":"left_school","allowed":true,"note":"진술된 사실만 사용할 것. 가정 파탄으로 확장하지 말 것"}}]

초기·결정적 관찰　absent / via

두 세계의 전개　{"truth":{"performed":true,"state":{"origin":false,"recipient":true,"visible":false,"relay":true,"fragment":false},"observations":{"absent":false,"arrived":true,"original":false,"via":true,"received":true,"piece":false}},"rival":{"performed":true,"state":{"origin":false,"recipient":true,"visible":false,"relay":false,"fragment":false},"observations":{"absent":false,"arrived":true,"original":false,"via":false,"received":true,"piece":false}},"shared":["absent","arrived"],"distinguishes":["via"]}

선택 상태　[{"audience":"witness","custody":"witness"},{"audience":"public","custody":"archive"}]

기억 제거·값만 중화한 결과　[{"id":"mem-c-01.objects[0]","mode":"remove","referenceIntact":false,"relationIntact":false,"truthActionPossible":false,"rivalActionPossible":false,"decisiveAvailable":false,"revealSupported":false},{"id":"mem-c-01.objects[0]","mode":"neutralize","referenceIntact":true,"relationIntact":false,"truthActionPossible":false,"rivalActionPossible":false,"decisiveAvailable":false,"revealSupported":false},{"id":"mem-c-03.objects[0]","mode":"remove","referenceIntact":false,"relationIntact":false,"truthActionPossible":false,"rivalActionPossible":false,"decisiveAvailable":false,"revealSupported":false},{"id":"mem-c-03.objects[0]","mode":"neutralize","referenceIntact":true,"relationIntact":false,"truthActionPossible":false,"rivalActionPossible":false,"decisiveAvailable":false,"revealSupported":false}]

기술 오류　[]

## W07 · B-partial-direct

목적　Reclaim ancestral family heirloom.

행동 원인　Unauthorized sale of artifact.

초기 가설　Original is secretly held.

진실　Original was sold legally.

모델 기호　conceal → forward

기억 관계　{"key":"credential/mem-b-01.objects[0]+mem-b-02.objects[0]","kind":"credential","factIds":["mem-b-01.objects[0]","mem-b-02.objects[0]"]}

발췌된 원본 필드　[{"id":"mem-b-01.objects[0]","value":"손목띠","source":"visual_observation","place":"학교 체육관","date":"2017-10-21","age":15,"policy":{}},{"id":"mem-b-02.objects[0]","value":"반사 조끼","source":"visual_observation","place":"물류창고","date":"2023-08-14","age":21,"policy":{}}]

초기·결정적 관찰　absent / original

두 세계의 전개　{"truth":{"performed":true,"state":{"origin":false,"recipient":true,"visible":false,"relay":true,"fragment":false},"observations":{"absent":false,"arrived":true,"original":false,"via":true,"received":true,"piece":false}},"rival":{"performed":true,"state":{"origin":true,"recipient":false,"visible":false,"relay":false,"fragment":false},"observations":{"absent":false,"arrived":false,"original":true,"via":false,"received":false,"piece":false}},"shared":["absent"],"distinguishes":["original","via","received"]}

선택 상태　[{"audience":"public","custody":"archive"},{"audience":"private","custody":"player"}]

기억 제거·값만 중화한 결과　[{"id":"mem-b-01.objects[0]","mode":"remove","referenceIntact":false,"relationIntact":false,"truthActionPossible":false,"rivalActionPossible":false,"decisiveAvailable":false,"revealSupported":false},{"id":"mem-b-01.objects[0]","mode":"neutralize","referenceIntact":true,"relationIntact":false,"truthActionPossible":false,"rivalActionPossible":true,"decisiveAvailable":false,"revealSupported":false},{"id":"mem-b-02.objects[0]","mode":"remove","referenceIntact":false,"relationIntact":false,"truthActionPossible":false,"rivalActionPossible":true,"decisiveAvailable":false,"revealSupported":false},{"id":"mem-b-02.objects[0]","mode":"neutralize","referenceIntact":true,"relationIntact":false,"truthActionPossible":false,"rivalActionPossible":true,"decisiveAvailable":false,"revealSupported":false}]

기술 오류　[]

## W08 · A-partial-direct

목적　Reclaim lost family archive.

행동 원인　Original transfers via relay.

초기 가설　Archive vanished permanently.

진실　Archive is misplaced locally.

모델 기호　conceal → forward

기억 관계　{"key":"revisit/mem-a-06.placeType+mem-a-10.placeType","kind":"revisit","factIds":["mem-a-06.placeType","mem-a-10.placeType"]}

발췌된 원본 필드　[{"id":"mem-a-06.placeType","value":"library","source":"record_category","place":"실습 도서관","date":"2010-04-03","age":21,"policy":{}},{"id":"mem-a-10.placeType","value":"library","source":"record_category","place":"구립도서관 반납 데스크","date":"2022-06-05","age":34,"policy":{}}]

초기·결정적 관찰　absent / original

두 세계의 전개　{"truth":{"performed":true,"state":{"origin":false,"recipient":true,"visible":false,"relay":true,"fragment":false},"observations":{"absent":false,"arrived":true,"original":false,"via":true,"received":true,"piece":false}},"rival":{"performed":true,"state":{"origin":true,"recipient":false,"visible":false,"relay":false,"fragment":false},"observations":{"absent":false,"arrived":false,"original":true,"via":false,"received":false,"piece":false}},"shared":["absent"],"distinguishes":["original","via","received"]}

선택 상태　[{"audience":"public","custody":"archive"},{"audience":"private","custody":"player"}]

기억 제거·값만 중화한 결과　[{"id":"mem-a-06.placeType","mode":"remove","referenceIntact":false,"relationIntact":false,"truthActionPossible":false,"rivalActionPossible":false,"decisiveAvailable":false,"revealSupported":false},{"id":"mem-a-06.placeType","mode":"neutralize","referenceIntact":true,"relationIntact":false,"truthActionPossible":false,"rivalActionPossible":true,"decisiveAvailable":false,"revealSupported":false},{"id":"mem-a-10.placeType","mode":"remove","referenceIntact":false,"relationIntact":false,"truthActionPossible":false,"rivalActionPossible":true,"decisiveAvailable":false,"revealSupported":false},{"id":"mem-a-10.placeType","mode":"neutralize","referenceIntact":true,"relationIntact":false,"truthActionPossible":false,"rivalActionPossible":true,"decisiveAvailable":false,"revealSupported":false}]

기술 오류　[]

## W09 · C-partial-guided

목적　Ensure vital schedule change remains secret.

행동 원인　Split official travel itinerary.

초기 가설　Split pieces cannot be reassembled.

진실　Rival possesses one key piece.

모델 기호　move → split

기억 관계　{"key":"medium/mem-c-01.objects[0]+mem-c-03.objects[0]","kind":"medium","factIds":["mem-c-01.objects[0]","mem-c-03.objects[0]"]}

발췌된 원본 필드　[{"id":"mem-c-01.objects[0]","value":"종이 조각","source":"visual_observation","place":"동네 인쇄소","date":"1981-09-12","age":6,"policy":{}},{"id":"mem-c-03.objects[0]","value":"승차권","source":"visual_observation","place":"버스","date":"1992-05-19","age":16,"policy":{"kind":"left_school","allowed":true,"note":"진술된 사실만 사용할 것. 가정 파탄으로 확장하지 말 것"}}]

초기·결정적 관찰　absent / piece

두 세계의 전개　{"truth":{"performed":true,"state":{"origin":false,"recipient":true,"visible":false,"relay":false,"fragment":true},"observations":{"absent":false,"arrived":true,"original":false,"via":false,"received":true,"piece":true}},"rival":{"performed":true,"state":{"origin":false,"recipient":true,"visible":false,"relay":false,"fragment":false},"observations":{"absent":false,"arrived":true,"original":false,"via":false,"received":true,"piece":false}},"shared":["absent","arrived"],"distinguishes":["piece"]}

선택 상태　[{"audience":"private","custody":"player"},{"audience":"public","custody":"archive"}]

기억 제거·값만 중화한 결과　[{"id":"mem-c-01.objects[0]","mode":"remove","referenceIntact":false,"relationIntact":false,"truthActionPossible":false,"rivalActionPossible":false,"decisiveAvailable":false,"revealSupported":false},{"id":"mem-c-01.objects[0]","mode":"neutralize","referenceIntact":true,"relationIntact":false,"truthActionPossible":false,"rivalActionPossible":false,"decisiveAvailable":false,"revealSupported":false},{"id":"mem-c-03.objects[0]","mode":"remove","referenceIntact":false,"relationIntact":false,"truthActionPossible":false,"rivalActionPossible":false,"decisiveAvailable":false,"revealSupported":false},{"id":"mem-c-03.objects[0]","mode":"neutralize","referenceIntact":true,"relationIntact":false,"truthActionPossible":false,"rivalActionPossible":false,"decisiveAvailable":false,"revealSupported":false}]

기술 오류　[]

## W10 · C-motive-direct

목적　Silencing rival's damaging secret.

행동 원인　Move transfers original document.

초기 가설　Original is kept safe.

진실　Original was already lost.

모델 기호　conceal → forward

기억 관계　{"key":"medium/mem-c-01.objects[0]+mem-c-03.objects[0]","kind":"medium","factIds":["mem-c-01.objects[0]","mem-c-03.objects[0]"]}

발췌된 원본 필드　[{"id":"mem-c-01.objects[0]","value":"종이 조각","source":"visual_observation","place":"동네 인쇄소","date":"1981-09-12","age":6,"policy":{}},{"id":"mem-c-03.objects[0]","value":"승차권","source":"visual_observation","place":"버스","date":"1992-05-19","age":16,"policy":{"kind":"left_school","allowed":true,"note":"진술된 사실만 사용할 것. 가정 파탄으로 확장하지 말 것"}}]

초기·결정적 관찰　absent / original

두 세계의 전개　{"truth":{"performed":true,"state":{"origin":false,"recipient":true,"visible":false,"relay":true,"fragment":false},"observations":{"absent":false,"arrived":true,"original":false,"via":true,"received":true,"piece":false}},"rival":{"performed":true,"state":{"origin":true,"recipient":false,"visible":false,"relay":false,"fragment":false},"observations":{"absent":false,"arrived":false,"original":true,"via":false,"received":false,"piece":false}},"shared":["absent"],"distinguishes":["original","via","received"]}

선택 상태　[{"audience":"public","custody":"archive"},{"audience":"private","custody":"player"}]

기억 제거·값만 중화한 결과　[{"id":"mem-c-01.objects[0]","mode":"remove","referenceIntact":false,"relationIntact":false,"truthActionPossible":false,"rivalActionPossible":false,"decisiveAvailable":false,"revealSupported":false},{"id":"mem-c-01.objects[0]","mode":"neutralize","referenceIntact":true,"relationIntact":false,"truthActionPossible":false,"rivalActionPossible":true,"decisiveAvailable":false,"revealSupported":false},{"id":"mem-c-03.objects[0]","mode":"remove","referenceIntact":false,"relationIntact":false,"truthActionPossible":false,"rivalActionPossible":true,"decisiveAvailable":false,"revealSupported":false},{"id":"mem-c-03.objects[0]","mode":"neutralize","referenceIntact":true,"relationIntact":false,"truthActionPossible":false,"rivalActionPossible":true,"decisiveAvailable":false,"revealSupported":false}]

기술 오류　[]

## W11 · B-partial-guided

목적　Sabotage rival's reputation.

행동 원인　Duplicate incriminating letter.

초기 가설　Recipient won't read copy.

진실　Recipient checks original.

모델 기호　move → duplicate

기억 관계　{"key":"credential/mem-b-01.objects[0]+mem-b-02.objects[0]","kind":"credential","factIds":["mem-b-01.objects[0]","mem-b-02.objects[0]"]}

발췌된 원본 필드　[{"id":"mem-b-01.objects[0]","value":"손목띠","source":"visual_observation","place":"학교 체육관","date":"2017-10-21","age":15,"policy":{}},{"id":"mem-b-02.objects[0]","value":"반사 조끼","source":"visual_observation","place":"물류창고","date":"2023-08-14","age":21,"policy":{}}]

초기·결정적 관찰　arrived / original

두 세계의 전개　{"truth":{"performed":true,"state":{"origin":true,"recipient":true,"visible":true,"relay":false,"fragment":false},"observations":{"absent":true,"arrived":true,"original":true,"via":false,"received":true,"piece":false}},"rival":{"performed":true,"state":{"origin":false,"recipient":true,"visible":false,"relay":false,"fragment":false},"observations":{"absent":false,"arrived":true,"original":false,"via":false,"received":true,"piece":false}},"shared":["arrived"],"distinguishes":["original"]}

선택 상태　[{"audience":"witness","custody":"witness"},{"audience":"public","custody":"archive"}]

기억 제거·값만 중화한 결과　[{"id":"mem-b-01.objects[0]","mode":"remove","referenceIntact":false,"relationIntact":false,"truthActionPossible":false,"rivalActionPossible":false,"decisiveAvailable":false,"revealSupported":false},{"id":"mem-b-01.objects[0]","mode":"neutralize","referenceIntact":true,"relationIntact":false,"truthActionPossible":false,"rivalActionPossible":false,"decisiveAvailable":false,"revealSupported":false},{"id":"mem-b-02.objects[0]","mode":"remove","referenceIntact":false,"relationIntact":false,"truthActionPossible":false,"rivalActionPossible":false,"decisiveAvailable":false,"revealSupported":false},{"id":"mem-b-02.objects[0]","mode":"neutralize","referenceIntact":true,"relationIntact":false,"truthActionPossible":false,"rivalActionPossible":false,"decisiveAvailable":false,"revealSupported":false}]

기술 오류　[]

## W12 · B-motive-guided

목적　Inherit family business; discredit rival.

행동 원인　forward transfers original via relay

초기 가설　Rival possesses vital ledger.

진실　Original ledger was never moved.

모델 기호　conceal → forward

기억 관계　{"key":"credential/mem-b-01.objects[0]+mem-b-02.objects[0]","kind":"credential","factIds":["mem-b-01.objects[0]","mem-b-02.objects[0]"]}

발췌된 원본 필드　[{"id":"mem-b-01.objects[0]","value":"손목띠","source":"visual_observation","place":"학교 체육관","date":"2017-10-21","age":15,"policy":{}},{"id":"mem-b-02.objects[0]","value":"반사 조끼","source":"visual_observation","place":"물류창고","date":"2023-08-14","age":21,"policy":{}}]

초기·결정적 관찰　absent / original

두 세계의 전개　{"truth":{"performed":true,"state":{"origin":false,"recipient":true,"visible":false,"relay":true,"fragment":false},"observations":{"absent":false,"arrived":true,"original":false,"via":true,"received":true,"piece":false}},"rival":{"performed":true,"state":{"origin":true,"recipient":false,"visible":false,"relay":false,"fragment":false},"observations":{"absent":false,"arrived":false,"original":true,"via":false,"received":false,"piece":false}},"shared":["absent"],"distinguishes":["original","via","received"]}

선택 상태　[{"audience":"public","custody":"archive"},{"audience":"witness","custody":"witness"}]

기억 제거·값만 중화한 결과　[{"id":"mem-b-01.objects[0]","mode":"remove","referenceIntact":false,"relationIntact":false,"truthActionPossible":false,"rivalActionPossible":false,"decisiveAvailable":false,"revealSupported":false},{"id":"mem-b-01.objects[0]","mode":"neutralize","referenceIntact":true,"relationIntact":false,"truthActionPossible":false,"rivalActionPossible":true,"decisiveAvailable":false,"revealSupported":false},{"id":"mem-b-02.objects[0]","mode":"remove","referenceIntact":false,"relationIntact":false,"truthActionPossible":false,"rivalActionPossible":true,"decisiveAvailable":false,"revealSupported":false},{"id":"mem-b-02.objects[0]","mode":"neutralize","referenceIntact":true,"relationIntact":false,"truthActionPossible":false,"rivalActionPossible":true,"decisiveAvailable":false,"revealSupported":false}]

기술 오류　[]
