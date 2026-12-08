# AI STRATEGY

상태: Phase 0 기준 문서. 아래 서사 모델은 비교 후보이며 런타임 작가는 없다. 사진 분류로 받은 모델은 NOWHERE-008 항목과 [사진 파이프라인](PHOTO_PIPELINE.md)에 있다. 이 문서 본문의 서사 모델 성능 숫자는 외부 자료이며 NOWHERE 측정값이 아니다.

## 2026-12-08 NOWHERE-005 전환

확정. 서사 언어 모델은 가능하면 런타임에서 제거한다. 사용자별 핵심 플롯을 사용자 기기에서 생성하지 않는다. 고성능 AI는 개발 단계에서 Master Story와 장면 변형을 저작한다. 그 비용은 사용자 수가 아니라 작품 수에 비례하며, 사용자당 외부 LLM 비용은 없다. 이 저작에 쓰는 AI와 비용은 개발 비용이며 별도 승인 범위다.

확정. 사진 분석 모델과 서사 언어 모델을 구분한다. 사진 모델은 이야기를 쓰지 않는다. NOWHERE-008에서 받은 모델은 `Xenova/clip-vit-base-patch32` q8 하나이고, 출력은 닫힌 장소·사물·상황 ID다. 영어 프롬프트와 한국어 표시를 분리하며, 모델 문장을 기존 정규식에 맞추지 않는다. 관찰 문장 생성은 하지 않는다. 카드의 배포 경고와 측정 한계는 [사진 파이프라인](PHOTO_PIPELINE.md)에 있다.

아래의 Qwen3.5, Gemma 4 후보와 로컬 생성 비교는 Phase 1A 기록과, 향후 개발 단계 보조 도구의 후보로 남긴다. 런타임 서사 생성 후보가 아니다. 로컬 LLM 창작 재실험은 승인되지 않았다.

## 운영 원칙

일반 사용자는 별도의 AI 구독과 사용 지식 없이 플레이할 수 있어야 한다. 우선순위는 사용자 기기의 무료 모델, 상업적 사용이 허용된 공개 가중치, API 비용이 없는 구조, 서버 GPU에 의존하지 않는 구조, 사진과 개인정보의 로컬 처리다.

무료라는 이유만으로 낮은 스토리 품질을 수용하지 않는다. 로컬 모델의 품질이 부족하면 그 한계를 결과로 보고한다. 승인 없이 유료 API로 바꾸거나 외부 서비스를 연결하지 않는다.

작품성과 접근성을 함께 본다. 모바일 로컬 생성이 어려울 때 비교할 대안:

- 경량 로컬 모델
- 단계별 스토리 생성
- 네이티브 추론 런타임
- 서사 엔진과 LLM의 혼합. 접근 A와 접근 B
- 무료 또는 저비용 클라우드 모델
- PC에서 생성하고 모바일에서 재생
- MCP와 외부 LLM

PC 생성 후 모바일 재생은 이 목록의 한 항목이다. 실패 시 공식 제품 경로로 확정하지 않는다. MCP는 후순위 확장으로 유지하며 초기 구현에 넣지 않는다.

클라우드 비교, 유료 API, 개인정보의 외부 전송, 외부 인프라 구축은 별도 승인 전에 실행하지 않는다. 승인되더라도 초기 실험의 입력은 합성 데이터여야 하며 실제 사진은 보내지 않는다.

## 창작 품질에 대해 아는 것

공개 벤치마크의 한국어 지식 점수는 미스터리 창작 품질을 증명하지 않는다. Qwen3.5와 Gemma 4의 한국어 대사, 복선, 반전, 장편 일관성은 NOWHERE가 아직 측정하지 않았다. 가능 여부는 [POC_PLAN.md](POC_PLAN.md)의 사람 평가 전 미확정이다.

작은 모델이 구조화 출력과 긴 인과에 실패할 가능성은 리스크다. 그 리스크에 대한 대응으로 접근 B와 단계별 생성을 후보로 남겨 둔다. 측정 전에 창작 범위를 대사 슬롯으로 고정하지 않는다.

## 텍스트와 멀티모달 생성 후보

### Qwen3.5 4B와 9B

- 저장소: `Qwen/Qwen3.5-4B`, `Qwen/Qwen3.5-9B`
- 라이선스: Apache 2.0. 모델 카드 기준
- 입력: 이미지와 텍스트. 출력: 텍스트
- 컨텍스트: 네이티브 262,144토큰. 카드는 더 긴 텍스트에 YaRN을 안내한다
- 카드의 서빙 주석: 사고 품질을 위해 128K 이상을 권하고, 메모리 부족 시 줄이라고 한다
- 언어: 카드는 201개 언어와 방언 지원을 말한다. 한국어 창작 점수는 카드에서 확인하지 않았다
- 상태: 개발 PC 품질 비교의 1차 후보
- 출처: [Qwen3.5-4B](https://huggingface.co/Qwen/Qwen3.5-4B), [Qwen3.5-9B](https://huggingface.co/Qwen/Qwen3.5-9B), [Qwen3.5 GitHub](https://github.com/QwenLM/Qwen3.5)

262K나 128K를 폰과 브라우저에서 쓸 수 있다고 보지 않는다. PoC는 실제로 연 컨텍스트 길이와 그 길이에서의 품질을 함께 기록한다.

### Gemma 4 E2B와 E4B

- 라이선스: Apache 2.0. 공식 모델 카드와 발표문 기준
- 크기: E2B는 유효 2.3B, 임베딩 포함 5.1B. E4B는 유효 4.5B, 임베딩 포함 8B
- 입력: 텍스트, 이미지, 오디오. 출력: 텍스트
- 컨텍스트: 모델 카드상 E2B와 E4B는 128K. 12B, 26B A4B, 31B는 256K
- 온디바이스 형식: LiteRT-LM `.litertlm`. 배포 파일 크기는 E2B 2.58GB, E4B 3.65GB
- LiteRT 벤치마크 조건: 프리필 1024, 디코드 256, 컨텍스트 2048. 카드는 이 변환 모델이 최대 32K 컨텍스트를 지원한다고 적는다. 모델 카드의 128K와 같다 고 보지 않는다
- 벤더 측정, 디코드 tok/s: E2B GPU는 S26 Ultra 52, iPhone 17 Pro 56. E4B GPU는 S26 Ultra 22, iPhone 17 Pro 25. 첫 실행과 발열과 긴 한국어 생성은 포함되지 않는다
- 상태: 경량 로컬과 네이티브 런타임의 비교 후보. 품질 합격 모델이 아니다
- 출처: [Gemma 4 model card](https://gemma.ai/models/gemma-4/model-card/), [Gemma 4 발표](https://blog.google/innovation-and-ai/technology/developers-tools/gemma-4/), [LiteRT-LM Gemma 4](https://developers.google.com/edge/litert-lm/models/gemma-4), [E2B LiteRT 카드](https://huggingface.co/litert-community/gemma-4-E2B-it-litert-lm)

MediaPipe LLM Inference API는 유지보수 모드다. 신규 네이티브 경로는 LiteRT-LM을 검토한다. 출처: [LLM Inference guide](https://developers.google.com/edge/mediapipe/solutions/genai/llm_inference).

Android AI Core의 Gemini Nano는 지원 기기의 시스템 기능이다. 전 기종 보장을 의미하지 않으므로 제품 전제로 두지 않는다. 같은 LiteRT 문서의 주석에 언급된다.

### 품질 천장 확인

개발 PC가 실행할 수 있으면 Gemma 4 12B 또는 31B를 같은 평가셋에 올린다. 목적은 실패가 모델 크기 때문인지 생성 절차 때문인지 가르는 것이다. 폰 기본 배포 후보가 아니다. 실행하지 못한 크기는 미측정으로 남긴다.

### 제품에서 제외하는 가중치

EXAONE 4.0 32B는 모델 카드의 라이선스가 EXAONE AI Model License Agreement 1.2 - NC다. 상업적 사용이 아니다. 카드의 비추론 모드 표에서 KMMLU-Redux는 EXAONE 4.0 32B 64.8, Qwen3 32B 64.4, Gemma 3 27B 53.3이다. 이 표는 해당 모델들의 지식 벤치마크이며 Qwen3.5와 Gemma 4의 창작 능력이 아니다. 제품 경로에 넣지 않는다. 연구 비교가 필요해도 재배포와 서비스 포함은 하지 않는다. 출처: [EXAONE-4.0-32B](https://huggingface.co/LGAI-EXAONE/EXAONE-4.0-32B).

이후 EXAONE 버전의 라이선스는 모델 카드 원문으로 다시 확인한다. 2차 정리 사이트의 라이선스 표만으로 확정하지 않는다.

MobileCLIP 가중치는 Apple ML Research Model 이용 조건이다. 코드 라이선스와 가중치 라이선스가 다르다. 기본 후보에서 제외한다. 출처: [ml-mobileclip](https://github.com/apple/ml-mobileclip).

## 사진 이해 후보

사진 전체를 고비용 모델로 분석하지 않는다.

1. 메타데이터와 만 나이 분류
2. 촬영 간격과 위치가 있는 경우의 사건 군집
3. 중복과 연속 촬영 축소
4. 시기별 대표 사진 선별
5. 경량 분류
6. 대표 사진만 정밀 캡션
7. 출처가 있는 기억 후보
8. 스토리 입력 데이터

1–4는 모델 없이 시작한다. EXIF 후보 라이브러리는 `exifr`다. 지각 해시로 근접 중복을 줄인다. 구현과 사진 모델 다운로드는 서사 PoC가 끝난 뒤의 사진 분석 PoC에서 한다. 지금 하지 않는다.

분석은 적응형이다. 경량 단계의 충분성과 불확실성, 대표성, 사건 중요도, 스토리 활용 가능성을 보고, 필요한 사진만 해상도나 모델을 올린다. 초기 해상도 후보는 64–128px, 224–384px, 512–768px, 768–1024px 이상, 크레딧용 원본이다. 모델 카드의 입력 규격이 이 후보보다 우선한다. 파일 축소와 추론량 감소는 따로 측정한다. 고정 입력 모델과 동적 입력 모델도 따로 적는다. 제공되지 않는 신뢰도 점수는 만들지 않는다.

컬러 RGB가 인식 입력의 기본이다. 흑백은 해시, 중복, 흐림, 경량 전처리 후보이다. RGB 모델의 연산이 흑백에서 줄어든다고 가정하지 않는다.

원본은 보존한다. 크레딧용 이미지와 분석용 파생 이미지를 나누고, 파생본은 지울 수 있게 둔다. EXIF는 변환 전에 읽는다. 캐시 키는 모델 버전, 설정, 사진 식별자다.

스토리 LLM의 기본 입력은 구조화된 Memory Data다. 사진 재분석은 그 기억으로 부족한 장면에 한정한다.

정밀 단계 후보:

- SigLIP 2 `google/siglip2-base-patch16-224`. Apache 2.0. 제로샷 분류와 임베딩. 캡션 모델이 아니다. 출처: [모델 카드](https://huggingface.co/google/siglip2-base-patch16-224)
- Florence-2-base. 약 0.23B. MIT. 프롬프트로 캡션, 검출, OCR. 출처: [microsoft/Florence-2-base](https://huggingface.co/microsoft/Florence-2-base)
- SmolVLM-256M-Instruct. Apache 2.0. 카드는 영어 모델이며 이미지 1장에 GPU 1GB 미만을 말한다. 브라우저 실험 후보며 기본 경로가 아니다. 출처: [SmolVLM-256M-Instruct](https://huggingface.co/HuggingFaceTB/SmolVLM-256M-Instruct)

캡션이 영어여도 된다. 한국어 대사는 창작 모델이 쓴다. 얼굴 식별, 동일 인물 자동 그룹화, 관계 확정은 초기 범위에서 제외한다. 메타데이터가 없거나 틀린 경우를 전제한다.

Qwen3.5와 Gemma 4는 이미지 입력이 있다. 사진 캡션과 스토리 창작을 한 모델로 겸하는 구성은 실험 후보다. 겸용이 메모리와 품질에 유리한지는 미측정이다.

## 실행 위치

품질 PoC는 개발 PC의 로컬 런타임에서 먼저 한다. 이 순서는 확정이다. 런타임 후보는 llama.cpp, Ollama, 또는 이와 동등한 로컬 실행이다. 지금 설치하지 않는다.

브라우저 WebGPU는 모바일 생성의 기본 런타임으로 정하지 않았고, 측정 없이 영구 제외하지도 않는다. 제3자 보고는 불리하다. 한 조사에서 iPhone 15 Pro는 초소형 모델만 WebLLM과 wllama에서 완료되었고 Transformers.js는 응답 후 탭이 종료됐다. 다른 측정에서 iPhone 11 Pro Max는 WebLLM과 wllama 모두 완료가 0이었다. Pixel 8a의 Llama 3.2 1B WebLLM 디코드는 약 9–10 tok/s로 보고됐다. Android WebGPU는 Chrome에서 기본이지만 Adreno의 shader-f16 실패와 인앱 브라우저 정지가 보고된다. 출처: [Nearform, Web AI runtimes](https://nearform.com/digital-community/web-ai-runtimes-five-ways-to-run-a-language-model-in-the-browser/), [On-Device AI on Phones](https://luismori.dev/article/on-device-ai-phones-mobile-browser-llm-benchmarks). 기기, 모델, 런타임이 NOWHERE와 다르므로 우리 성능의 추정치로만 참고한다.

PoC D의 기기 측정은 품질 평가에서 탈락하지 않은 모델에만 적용한다. 직접 실행하지 않은 기기는 추정치로 구분한다.

## 실패 시 보고

모델 다운로드 실패, 메모리 부족, 추론 중단, 발열, 브라우저 비호환은 성공으로 기록하지 않는다. 중단 후 재개할 수 있는지는 구현 단계의 요구사항이며 아직 구현이 없다.

로컬 후보가 작품성 목표에 못 미치면 대안 목록을 측정값과 함께 보고하고 멈춘다. 그 자리에서 유료 API나 클라우드로 전환하지 않는다.
