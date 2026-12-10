# NOWHERE-010-C-A — Image Understanding Recovery

2026-12-10 PM 지시. 담당 Cursor Grok Agent Mode. 개발 기준 633131d10edb82f293e7f3559d5ccaf2ef0f464f 이후 PM 문서만 바뀌었다면 최신 main에서 진행. [010-C 보고](../../poc/phase1b/010/REPORT-010C.md), [STATUS](STATUS.md), [REVIEW_LOG](REVIEW_LOG.md), 기존 010-C 평가 세트와 GATES.json을 읽는다. 010-C의 철회/병합/Takeout 회귀는 승인, 이미지 이해 품질은 실패. 010-D 착수 전 한 차례 범위를 제한한 추가 실험을 수행한다. 이전 지시/실험 결과는 Git 이력으로 보존한다.

## 1. 필수 비교 — 분류 모델에서 캡션/시각 이해로
CLIP q8은 최종 제품 후보에서 제외. 기존 제품 구현은 이번 실험 동안 유지하되 출시 승인이나 신뢰 가능한 기본 경로로 간주하지 않는다. SigLIP2의 0장 실행은 인식 품질 실패가 아니라 실행 호환성 실패다. Florence-2/SmolVLM은 미실행이지 품질 실패가 아니다.
- **Florence-2 Base 또는 Base-ft**: 공식 ONNX 모델 카드의 AutoProcessor, AutoTokenizer, Florence2ForConditionalGeneration.from_pretrained, generate/post_process_generation 예제 사용. CAPTION/DETAILED_CAPTION 및 필요한 경우 OD 태스크를 실제 실행한다. https://huggingface.co/onnx-community/Florence-2-base-ft
- **SmolVLM-256M-Instruct**: AutoProcessor/AutoModelForVision2Seq 또는 현재 버전의 지원 클래스, 공식 웹 벤치마크의 모델 revision/런타임/입력 경로를 확인하여 실제 실행. 256M이 품질 부족이면 500M 등 한 가지 합리적 상위 후보 검토. https://huggingface.co/spaces/HuggingFaceTB/smolvlm-web-benchmarking-all/blob/main/index.html
- 위 둘을 기존 zero-shot pipeline에 강제로 연결하지 않는다. 먼저 모델별 공식 예제로 1장→5~10장 smoke test. 격리한 dev 경로에서 WASM/WebGPU와 호환 런타임 버전을 확인하고, 필요시 공식 예제와 같은 검증된 버전/리비전을 고정한다. 제품 dependency 전체를 무조건 낮추지 않는다. 브라우저 실패 시 로컬 Python/ONNX 등 reference 추론으로 품질과 브라우저 호환 실패를 구분하되 모바일 가능으로 보고하지 않는다. 다운로드/실행 여부와 실제 결과를 각각 기록.
- SigLIP2는 보조 후보. tokenizer max_length/padding/truncation과 모델 config 불일치가 원인인지 제한적으로 조사(예: 공식 가이드의 64 토큰, 실제 모델 설정 우선). https://github.com/huggingface/transformers/blob/main/docs/source/en/model_doc/siglip2.md . 단순 재시도나 dtype 변경 반복 금지. 해결되지 않으면 중단. 주된 작업은 캡션형 2종이다.
- 모델 카드, 실제 가중치/토크나이저 크기/라이선스/배포 경고 확인. 실험 모델 다운로드 허용, 외부 API/원본 전송 금지. 모델별 설치/실행 장애는 제한된 재현과 근거로 보고하고 무한 디버깅하지 않는다.

## 2. 캡션 실험과 사실 분리
캡션을 제품 사실로 저장하는 경로가 없다는 이유로 비교를 생략하지 않는다. 실험 전용 결과 스키마: imageId, model/version, rawCaption, placeCandidates, visibleObjects, visibleActions, eventCandidates, weather/time, unknown, invalidAssertions, timings. 원시 캡션은 개발용 공개 평가 사진에만 로그. 한국어로 보여주는 표준 id와 내부 영어 출력을 분리한다. Florence-2는 캡션/객체 결과를 결정론적 매핑으로, 지시형 VLM은 제한된 출력 형식/후보/unknown을 사용. 파싱 실패/무효 필드는 미분류. 명시적 근거 없는 관계/신원/직업/질병/사망/이혼/감정/촬영일 확정 금지. 실제 가족 여부를 사진만으로 결정하지 않는다. 제품 경로에 rawCaption을 넣거나 런타임 서사 LLM을 추가하지 않는다. 모델 관찰은 model_estimate만; 사용자 확인/EXIF/Takeout과 분리.
사진의 인물 수/보이는 행동/생일 케이크 같은 사물/행사 후보 등 의미를 얼마나 정확하게 얻는지 기존 장소 분류와 함께 평가. 캡션 기반 장면 후보가 실제 이야기 선택을 개선하는지도 별도 측정한다.

## 3. 고정 평가 및 게이트
010-C의 141장(개발92/홀드아웃49), 출처/정답/기존 점수를 변경하지 않는다. 새 모델의 어댑터/임계값은 개발92에서만 조정한다. 기존 홀드아웃은 이미 기준선 결과를 공개했으므로 신규 모델 튜닝에 사용하지 말고, 가능하면 독립 신규 실제 일상/한국 생활/가족 행사·인물/스크린샷/모호한 사진 30~50장을 사전 정답 및 출처와 함께 별도 동결해 최종 확인한다. 새 라벨이나 사건/행동 평가가 필요하면 기존 라벨은 보존하고 별도 버전으로 사전 정의. 정답이 모호한 경우 unknown/복수 허용, 검색 제목만으로 정답 단정 금지.
장소 precision 0.90 유지, 인접 별도, coverage 및 전체 정확률 별도. 민감 자동 단정 0, hallucination 원시/필터 후 각각, 객체/행사/행동 precision·recall, 사용자 수정 예상량, 잘못된 확신·미분류, 매칭 적합성/작품 분포/사진 활용을 보고. 높은 정밀도를 위해 모두 미분류하는 모델은 불합격. 개발 세트에서 최소 coverage 기준을 사전에 명시하고 근거 제시(기존 0.633 참고). 캡션 평가와 장소 매핑 결과를 분리. 날짜/가족 정보 합성은 명시하고 실제 사람 경험으로 주장 금지. CLIP은 전체 정밀도 0.522/홀드아웃 0.452, 사물 0.065 기준선. 동일 사진과 렌디션으로 비교하고 제품 1600px JPEG 경로도 소수 실제 사진으로 확인. 기존 게이트를 사후 완화하지 않는다.

## 4. 성능과 제품 선택
모델별 파일 합/로드/첫 추론/warm p50,p95/출력 토큰/12,24,48장 처리 실측 또는 명시적 외삽/메모리(가능한 JS 및 네이티브/GPU 구분)/실패·취소·캐시/재방문. PC WASM 및 가능한 WebGPU 측정, Android/iOS 실기기는 가능한 환경만 측정. 모바일 미확보면 사용자 실행 가능한 비공개 또는 로컬 진단 화면/절차 제공(개인 사진 전송 없이 모델별 출력/시간 확인), 미검증을 명시. 제품 경로 변경 없이 실험 종료. 캡션형도 부적합하다면 CLIP을 그대로 출시하거나 외부 AI를 몰래 도입하지 말고, 메타데이터/선별/최소 선택적 사용자 확인 중심의 모델 비의존 대안과 향후 로컬 모델/네이티브 또는 별도 승인 필요한 클라우드 비용·개인정보 선택지를 비교해 PM에 반환. 이 추가 실험 후 다시 판단하며 무한 모델 탐색하지 않는다. 기준 미달이나 모바일 미검증이면 모델 최종 채택 불가.

## 5. 보존 및 완료
105 엔진 테스트, 010-A 12/12, 010-B 10/10, 010-C 4/4 경로 및 타입 검사 회귀. 기존 사진 제외·필드별 병합·Takeout·사진 필수·세대/철회 보존. 실제 개인 사진/모델 가중치 커밋 금지. 신규 저작, 스타일 변환, 배경/연출, Google Photos 활성화, 서버/유료 API/정식 배포 금지. 라이브러리/동결 코호트/MS20 held 유지. 런타임 서사 LLM 0회.
REPORT-010CA.md에 모델별 실제 성공/실패 및 재현 방법, 비교 표/원자료, 대표 오답, 선택지/권고/한계, 모바일 진단 절차, 010-D 인수인계 작성. origin/main 푸시 및 SHA 보고. ChatGPT 독립 검토 전 010-D 및 제품 모델 전환 금지.

## 이후 010-D — Personal Photo Art Stylization (예정)
사용자 제안: 사진 이해와 별개로 실제 사진을 적절한 게임 배경으로 애니메이션풍 변환해 감동 강화. Grok PoC. AnimeGANv2/White-box Cartoonization/anisotropic Kuwahara/NPR 등 후보; 상업 이용·코드/가중치 라이선스 확인, diffusion은 무거운 후순위. 동일 권리 확보 사진 20~30장(풍경/실내/사물/인물) 전후 비교, 원본 구도/장소/사물/얼굴 보존, 게임 화풍·일관성·가독성, 해상도·모바일 성능·메모리·용량, 실패 대체, 로컬 캐시·원본 불변·철회 시 파생 삭제. 3~10장은 예시, 전체 사진 변환하지 않는다. Google Photos 파생 사용은 정책 확인 전 금지. 자체 검증 전 특정 모델/화풍 채택하지 않는다.
## 이후 011–014
011 Sol: 기존 [연출 인수인계](../../poc/phase1b/010/HANDOVER-011.md)와 010-D 검증 결과로 개인화 배경/공통 배경, 원본 사진 전환, 전용 음악, 카메라/분할/효과/접근성 구현. 012 실제 자기 사진 플레이 평가; 013 Opus 새 철학 기반 콘텐츠 확장(수량 미정, MS20 별도 승인), [사진의 반대편 감정 축 및 저작 후보](STORY_CONCEPTS.md) 우선 검토; 014 모바일/출시 준비. 각 단계 별도 PM 지시 및 리뷰.
