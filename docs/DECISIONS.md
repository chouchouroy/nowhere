# DECISIONS

상태: Phase 0 결정 로그. 이후 결정은 날짜와 함께 이 문서에 추가한다. 다른 문서와 충돌하면 이 문서의 최신 항목을 따른다.

상태 용어는 확정, 후보, 미확정, 제외다. 외부 자료의 숫자는 자체 검증이 아니다.

## 2026-12-07 창작 피치

시놉시스 구조화는 유지한다. 그 시놉시스의 작품성은 불합격이다. 다음 확인은 전체 시놉시스가 아니라, 평범한 사물로 미스터리 기획안을 쓰는지다. 실험 표식은 창작 프롬프트에 넣지 않는다. 병원 복도처럼 `allowed`가 거짓인 항목은 사진 사용 금지가 아니라 질병과 사망의 추론 금지로 구분한다. 영어 기획안이 성립하기 전에는 한국어 현지화와 장면 생성을 하지 않는다. Radeon 780M은 `OLLAMA_IGPU_ENABLE=1`로 짧게 측정했고, 그 설정은 사용자 환경 변수로 남기지 않았다.

## 2026-12-07 서사 생성 단위

Qwen3.5 4B의 전체 패키지 한 번 생성은 출력 한도에서 끊겼다. 같은 요청을 다른 모델에 반복하지 않는다. 시놉시스는 미스터리, 요약, 챕터, 복선, 히든으로 나누고, 식별자와 나이 검증은 코드가 맡는다. 영어 구조화 출력은 이번 파이프라인의 우선 후보이고, 채택은 아니다. thinking을 켜면 이 런타임에서 추론 토큰이 출력 한도를 먼저 소모했다. 장면 생성은 사람이 시놉시스를 승인하기 전에 시작하지 않는다.

## 2026-12-07 언어와 이미지 처리

내부 작업 언어와 사용자 표시 언어를 분리한다. 초기 표시 언어는 한국어다. 이것은 제품이 한국어 아키텍처에 묶인다는 뜻이 아니다. 영어 내부 처리는 검증할 가설이며, 전략 A·B·C의 실험 전에 채택하지 않는다. 사용자가 쓴 기억과 고유명사는 원문을 유지한다.

사진 처리의 목적은 서사 소재 추출이다. 원본 전량을 고해상도로 넣지 않는 적응형 경로를 이후 사진 PoC의 기준으로 둔다. 해상도 구간과 흑백 전처리는 후보이며, 파일 축소나 흑백 입력이 추론량을 줄인다고 확정하지 않는다. 모델이 주지 않는 신뢰도는 만들지 않는다. 이 결정으로 사진 분석 모델을 받지 않고, 진행 중인 서사 생성도 중단하지 않는다.

## 2026-12-07 검토로 바뀐 결정

초기 Foundation Plan은 타임라인 엔진이 사건 그래프를 먼저 만들고 LLM이 승인된 슬롯의 문장을 쓰는 쪽을 기본안으로 적었다. 그 기본안은 철회한다.

초기 계획은 모바일 생성이 실패하면 PC에서 생성하고 모바일에서 재생하는 방식을 공식 제품 경로로 둘 여지를 적었다. 그 확정도 하지 않는다. 해당 방식은 비교 대안 중 하나다.

## 확정

- 제품은 사진과 생애 정보로 만드는 개인화 시간 미스터리다. 앨범, 슬라이드쇼, AI 영상, 인생 시뮬레이션이 아니다.
- 초기 플랫폼은 웹, 장기 플랫폼은 웹과 Android와 iOS다. 초기 표시 언어는 한국어다. 내부 작업 언어는 미확정이다.
- 일반 사용자가 AI 지식, MCP, PC 환경 구성 없이 쓸 수 있는 독립 서비스가 목표다.
- 재미와 미스터리가 플레이를 이끈다. 삶의 감정은 결말의 목적이며 초반에 설명하지 않는다.
- 제목의 이중 의미는 최종 연출 전의 사용자 대면 문구에 넣지 않는다.
- 조작, 이동, 전투, 일반 맵, 챗봇형 장문 UI는 만들지 않는다.
- 생애 선택 단위는 만 나이 10년이다. 이야기 안의 시간 이동은 그 단위에 묶이지 않는다. 어떤 순서로 플레이해도 성립해야 한다.
- 선택과 다른 삶의 방식을 오답으로 처벌하지 않는다. 한국인의 일반적 생애 과정을 전원에게 가정하지 않는다.
- LLM은 감독이자 작가다. 미스터리, Master Story, 사건, 인물, 장르와 구조, 복선과 반전, 시간선 제안, 선택과 결과, 히든, 엔딩, 대사를 창작 범위에 둔다.
- 엔진은 사실과 허구의 구분, 구조화, 인과 검증, 복선 관리, 중복 방지, 세계관 일관성, 플레이한 챕터의 불변성을 맡는다.
- 검증 실패 시 LLM이 수정하는 흐름을 우선 검토한다. 최종 절차는 PoC 비교 전이다.
- 패키지가 통과한 뒤의 플레이는 LLM 호출 없이 재생하는 구조를 우선한다. 사용자별 실행 코드를 넣지 않는다.
- 생성 이미지 없이 공통 상징 리소스와 엔딩의 실제 사진으로 초기 작품을 완결할 수 있어야 한다.
- 얼굴 식별과 동일 인물 자동 그룹화는 초기 범위에서 제외한다.
- 사진 원본의 서버 업로드와 외부 LLM 전송은 기본 금지다. 개인 사진과 민감 기억 원본은 Git에 커밋하지 않는다.
- 사망, 질병, 이별, 가족관계 변화는 일괄 금지하지 않는다. 사용자가 제공하거나 명시적으로 허용한 경우에만 신중히 다룬다. 사진 공백이나 사진 한 장으로 그 사실을 확정하지 않는다. 상처를 반전의 도구로 강제하지 않는다. 제외와 건너뛰기를 제공한다.
- 초기 PoC 입력은 합성 Memory Data 3종이다. 풍부, 희소, 특정 구간 공백. 실제 사진 검증은 그 다음이며 결과를 구분한다.
- 스토리 품질의 첫 측정은 개발 PC 로컬 런타임이다.
- 플레이 시간은 분량 보조 지표다. 작품성 합격 조건이 아니다.
- 작품성 사람 평가는 10개 항목 5점 척도다. 초기 권장 평균은 4.0 이상이며 실제 합격선은 평가 과정에서 확정한다.
- 평가자 점수 차가 2점 이상이면 원인을 기록한다.
- 스키마 통과와 모델 자기 평가만으로 작품성 성공이라 하지 않는다.
- 의도한 타임루프와 출구 없는 순환 분기를 검증기가 구분해야 한다.
- 유료 API, 개인정보 외부 전송, 외부 인프라, MCP 구현은 별도 승인 없이 하지 않는다.
- 계정, 결제, 커뮤니티, 관리자, 클라우드 세이브, 서버 GPU, 대량 생성 영상, Google Photos 정식 연동, 스토어 출시는 초기 제외다.
- 기본 개발 에이전트는 Cursor Grok이다. Codex Astra, Codex Sol, Claude Opus는 고난도 기술과 높은 디자인과 작품성 작업에만 제한한다. ChatGPT는 기획, 지시서, 결과 QA를 맡는다.
- 초기 앱 방향은 TypeScript와 Vite, React의 로컬 우선 웹이다. Next.js와 전통 게임 엔진은 초기 방향이 아니다. 패키지 설치는 Phase 0에서 하지 않는다.

## 후보

접근 방식. PoC에서 같은 데이터로 비교한다.

- A: LLM 주도 생성, 엔진 검증과 수정 요청
- B: 엔진이 구조를 먼저 제약하고 LLM이 제한적으로 창작. 단계별 생성과 슬롯 생성을 포함

모바일 생성이 약할 때의 대안. 순위를 확정하지 않았다.

- 경량 로컬 모델
- 단계별 생성
- 네이티브 추론 런타임
- 엔진과 LLM의 혼합
- 무료 또는 저비용 클라우드 모델. 실행은 별도 승인과 합성 데이터 조건이 필요
- PC 생성 후 모바일 재생
- MCP와 외부 LLM. 후순위 확장. 초기 구현 제외

창작 모델. 채택 아님. 라이선스와 스펙은 2026-12-07에 확인한 모델 카드 기준이다.

- `Qwen/Qwen3.5-4B`, `Qwen/Qwen3.5-9B`. Apache 2.0. 이미지-텍스트 입력. 네이티브 컨텍스트 262,144. 한국어 창작 품질은 미측정
- Gemma 4 E2B, E4B. Apache 2.0. 모델 카드 컨텍스트 128K. LiteRT 변환본의 벤치마크 문맥은 2048이고 지원 컨텍스트는 32K로 별도 기재. 벤더 속도는 플래그십의 짧은 생성 측정
- 천장 확인용 Gemma 4 12B 또는 31B. 개발 PC에서 실행할 수 있을 때만. 폰 기본 후보 아님

사진 이해.

- 1–4단계: EXIF와 지각 해시. 모델 없음. `exifr`는 라이브러리 후보
- SigLIP 2 base patch16 224. Apache 2.0. 분류와 임베딩
- Florence-2-base. MIT. 약 0.23B. 캡션과 OCR
- SmolVLM-256M. Apache 2.0. 영어. 브라우저 실험용

실행 런타임.

- 품질 측정: 개발 PC의 llama.cpp 또는 Ollama 등 로컬 런타임
- 이후 기기 측정: LiteRT-LM. MediaPipe LLM API는 유지보수 모드라 신규 경로로 두지 않음
- 브라우저 WebGPU. 제외하지 않았고 채택하지도 않음. 제3자 측정은 불리한 참고치

저장.

- IndexedDB와 OPFS. 적합성 미검증
- 스키마 도구로 Zod 또는 JSON Schema

앱 셸.

- Capacitor. Phase 6 후보

사진 권한.

- 웹 파일 선택과 지원 브라우저의 폴더 선택
- Android Photo Picker, iOS PHPicker
- 광범위 라이브러리 권한은 피커로 부족한 것이 확인되고 스토어 심사를 통과할 때만

## 미확정

- 무료 로컬 모델이 목표 작품성의 한국어 미스터리를 쓸 수 있는지
- 그 생성이 일반 스마트폰의 시간과 메모리 안에 들어오는지. 중저가 기기는 미측정
- 접근 A와 B 중 무엇을 기본 생성 절차로 둘지
- 작품성 합격선의 최종 숫자. 평균 4.0은 제안
- 수정 라운드의 제품 상한
- 캡션과 창작을 한 멀티모달 모델로 겸할지
- 공통 상징 이미지만으로 개인화가 충분히 느껴지는지. 방향은 승인, 체감은 미검증
- IndexedDB와 OPFS가 사진 보관과 복구에 충분한지
- Google Photos Picker의 사진과 파생 데이터를 게임 제작에 쓰는 일이 정책상 허용되는지. 법률 검토 전
- 브라우저 WebGPU를 생성 경로에서 뺄지
- 색, 공간 세계관, 서체, 음악 곡목
- 히든 스테이지 UI 비공개의 최종 인터랙션
- 평가자 2명의 모집과 합성 데이터의 구체 문장. Phase 1에서 작성

## 제외

- EXAONE 4.0 32B의 제품 포함. 라이선스 1.2 NC. 카드의 KMMLU 수치는 지식 벤치마크이며 우리 창작 점수가 아니다
- MobileCLIP 가중치. Apple 연구 모델 이용 조건. 기본 후보 아님
- 초기 범위의 얼굴 인식
- 초기 범위의 MCP 서버와 외부 LLM 연동
- 초기 범위의 유료 API와 서버 GPU
- 측정 없이 벤더 속도를 NOWHERE 성능으로 발표하는 일

## 출처

확인 일자 2026-12-07. 원문이 바뀌면 구현 시점에 다시 연다.

- Qwen3.5-4B 모델 카드: https://huggingface.co/Qwen/Qwen3.5-4B
- Qwen3.5-9B 모델 카드: https://huggingface.co/Qwen/Qwen3.5-9B
- Qwen3.5 저장소: https://github.com/QwenLM/Qwen3.5
- Gemma 4 모델 카드: https://gemma.ai/models/gemma-4/model-card/
- Gemma 4 발표, 2026-04-02: https://blog.google/innovation-and-ai/technology/developers-tools/gemma-4/
- LiteRT-LM Gemma 4 성능 요약: https://developers.google.com/edge/litert-lm/models/gemma-4
- Gemma 4 E2B LiteRT 카드: https://huggingface.co/litert-community/gemma-4-E2B-it-litert-lm
- MediaPipe LLM Inference 유지보수 안내: https://developers.google.com/edge/mediapipe/solutions/genai/llm_inference
- EXAONE 4.0 32B 카드와 NC 라이선스: https://huggingface.co/LGAI-EXAONE/EXAONE-4.0-32B
- Florence-2-base: https://huggingface.co/microsoft/Florence-2-base
- SigLIP 2 base: https://huggingface.co/google/siglip2-base-patch16-224
- SmolVLM-256M-Instruct: https://huggingface.co/HuggingFaceTB/SmolVLM-256M-Instruct
- MobileCLIP 라이선스: https://github.com/apple/ml-mobileclip
- Google Photos API 변경, 2025-03-31: https://developers.google.com/photos/support/updates
- Google Photos API 사용자 데이터 정책: https://developers.google.com/photos/support/api-policy
- Play 사진 및 동영상 권한: https://support.google.com/googleplay/android-developer/answer/14115180
- Android Photo Picker: https://developer.android.com/training/data-storage/shared/photo-picker
- 브라우저 런타임 제3자 측정, Nearform: https://nearform.com/digital-community/web-ai-runtimes-five-ways-to-run-a-language-model-in-the-browser/
- 모바일 브라우저 제3자 측정: https://luismori.dev/article/on-device-ai-phones-mobile-browser-llm-benchmarks

2차 정리 사이트의 EXAONE 4.5 라이선스 표는 근거로 채택하지 않았다. 해당 버전을 쓰게 되면 공식 모델 카드를 따로 확인한다.

## 리스크

- 4B–9B 로컬 모델이 복선 있는 한국어 장편을 평균 4점 제안 목표에 못 미치게 쓸 가능성. 대응은 A/B 비교와 천장 모델이지, 즉시 유료 API가 아니다
- 벤더의 짧은 컨텍스트 속도가 실제 챕터 생성 시간과 크게 다를 가능성
- 브라우저 탭 메모리와 모바일 GPU 드라이버가 생성 경로를 불안정하게 만들 가능성. 아직 미측정
- 전체 사진첩 자동 스캔이 스토어 정책과 Google Photos Library API 제약에 막힐 가능성. 제품은 피커와 파일 선택으로 성립해야 한다
- 순서 자유 플레이와 히든 복선을 자동 창작이 공정하게 유지하지 못할 가능성. 엔진 검증은 모순을 잡을 수 있어도 문학적 공정성을 보장하지 않는다
- 합성 데이터에서 높은 점수가 실제 사진에서도 유지되지 않을 가능성. 결과를 구분하는 이유다
