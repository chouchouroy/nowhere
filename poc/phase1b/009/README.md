# NOWHERE-009 · 감정 서사 라이브러리

개발 단계에 Claude Opus 5.5가 Master Story 열두 편(MS11–MS22)을 썼다. 런타임은 LLM 없이 고르고 조립한다. 작품성과 개인화 체감은 **REVIEW REQUIRED**다. ChatGPT 독립 검토 전 다음 단계로 가지 않는다.

- [보고](REPORT.md): 최종 보고 1–17
- [평가표](review/EVALUATION.md): 작품별, 작품성 칸은 비어 있음
- [Grok 후속 지시서](GROK-HANDOVER.md)
- [스토리 저작 규격](../../../docs/STORY_AUTHORING.md): 콘텐츠 철학과 양산 사양
- [커버리지](runs/v0.3.0/coverage.md) · [코호트](runs/v0.3.0/cohort/README.md) · [비교 묶음](runs/v0.3.0/compare/README.md) · [유사도](runs/v0.3.0/similarity.md) · [v0.2.0 회귀](runs/v0.3.0/regression-005.json)
- [브라우저 화면](../../../web/evidence/009/README.md)

## 실행

Node 24. 의존성 없음.

```
cd poc/phase1b/005
node --test test/*.test.mjs
cd ../009
node check.mjs MS16            # 작품 하나를 저작 페르소나 P1–P14에 조립·검증·렌더링
node check.mjs MS20 --held     # 보류 작품은 --held에서만
node run-009.mjs               # runs/v0.3.0: 커버리지, 비교 묶음, 유사도 (폴더를 다시 씀)
node regress-005.mjs           # v0.2.0 조립본 회귀
node cohort-009.mjs            # 라이브러리 해시가 FREEZE.json과 다르면 실행 거부
```

라이브러리를 고치면 `node run-009.mjs --freeze`로 다시 고정하고, `FREEZE.json`의 `previous`에 이유를 남긴 뒤 코호트를 다시 돌린다.

브라우저 검증은 개발 서버가 떠 있을 때 `cd web && node scripts/verify-009.mjs`다. Edge와 `playwright-core`를 쓰고 로컬 밖 요청은 모두 막는다.

## 파일

| 파일 | 내용 |
|---|---|
| `personas.mjs` | 저작용 사용자 P1–P14. 저작 중 함께 썼으므로 독립 검증이 아니다 |
| `check.mjs` | 작품 하나의 저작 점검 |
| `run-009.mjs` | 005 라이브러리(MS01–MS10)와 009 라이브러리 비교, 개인화 깊이 분류 `depthOf` |
| `FREEZE.json` | 코호트 전에 고정한 라이브러리·장면 해시. 한 번 다시 고정했고 이유가 `previous`에 있다 |
| `cohort-009.mjs` | 고정 뒤 쓴 시드 코호트 G01–G60 |
| `regress-005.mjs` | v0.2.0 조립본 네 개 재조립 비교 |
