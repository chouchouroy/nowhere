# NOWHERE-009-A 웹 재생 검증

Windows의 Edge에서 Vite 프로덕션 빌드를 1280×900으로 재생했다. 개발용 카탈로그에서 네 작품을 각각 열고 장을 모두 거쳐 엔딩에 도달했다. 같은 네 조립본을 로컬 저장으로 열어 사진 공개를 검증했다. 로컬 저장에는 테스트가 저장소의 배경 이미지 파일을 사진 데이터로 주입한다. 브라우저가 읽고 표시한 이미지의 SHA-256을 원본 파일과 비교했다. 실제 사용자 사진, 분석 모델, 사진 업로드 단계는 이 검증에 사용하지 않았다.

| 작품 · 저작용 사용자 | 선택 | 피날레 사진 | 크레디트 사진 | 최종 제목 |
|---|---:|---|---|---|
| MS23 청중 한 명 · FA2 | 9 | [첫 사진](MS23-record-1.jpg) · [두 번째 사진](MS23-record-2.jpg) | [2장](MS23-credits.jpg) | [제목](MS23-title.jpg) |
| MS24 말버릇 · FB1 | 6 | [날짜 없는 사진](MS24-record-1.jpg) | [1장](MS24-credits.jpg) | [제목](MS24-title.jpg) |
| MS25 키 재기 · FC1 | 5 | [자녀가 해당 나이였던 해](MS25-record-1.jpg) · [본인 유년 기록](MS25-record-2.jpg) | [2장](MS25-credits.jpg) | [제목](MS25-title.jpg) |
| MS26 같은 해, 다른 곳 · FD1 | 5 | [그해 사진](MS26-record-1.jpg) | [1장](MS26-credits.jpg) | [제목](MS26-title.jpg) |

재생 중 `@title` 전에는 `/NOW ?HERE|지금 여기|어디에도 없는/`이 화면에 나오지 않았다. 네 작품 모두 사진 공개, 크레디트, 제목 연출 순서로 끝났다. 브라우저 실행 오류와 외부 요청은 0건이다. 카탈로그 패키지에는 합성 사진 메타데이터만 있어 사진 카드에 대체 표시가 나온다. [검증 로그](verify-009a.json)

작품 전용 배경과 음향은 제작 후보이며, 화면은 기존 배경과 플레이어의 연출 기능을 사용한다. 작품성과 개인화 체감은 REVIEW REQUIRED다.

```powershell
cd web
npx tsc --noEmit
npm run build
npm run preview -- --host 127.0.0.1 --port 4173 --strictPort
# 다른 터미널의 web/에서 실행
node scripts/verify-009a.mjs
```
