# 엔진 IP 경계 (P2)

목표: **렌더러 = 표현·조작**, **main = 비밀·차별화 알고리즘**.

## 이미 main 전용 (P0)

| 모듈 | 위치 |
| --- | --- |
| LLM 프롬프트·HTTP | `electron/ai/llmClient.ts` |
| 규칙 폴백 추천 | `electron/ai/ruleFallback.ts` |
| 추천 오케스트레이션 | `electron/ai/recommend.ts` |
| API 키·Companion 토큰 | `electron/secrets.ts` |

렌더러 `src/ai/recommend.ts`는 IPC 스텁만 둔다.

## 단기 유지(렌더러) · 중기 main 이전 대상

| 모듈 | 이유 | 이전 시 영향 |
| --- | --- | --- |
| `src/engine/merge.ts` | HTP/LTP 핵심 | 프레임 루프를 main 틱으로 옮기고 렌더러는 유니버스 요약만 구독 |
| `src/engine/masterDimmer.ts` | 마스터 디머 규칙 | Art-Net 송출 직전 main에서 적용 가능 |
| `src/engine/crossfade.ts` | 모드 전환 보간 | 모드 전환 IPC와 함께 이전 |
| `src/audio/presets.ts` | 반응 프리셋 튜닝값 | IPC로 프리셋 DTO만 전달 |
| `src/failover/policy.ts` | 페일오버 정책 | main 워치독과 통합 가능 |

## 렌더러에 남겨도 되는 것

- Live/Setup UI, 단축키 바인딩, 2D 미리보기
- Companion **dispatch**(로컬 스토어 반영) — 원격 명령 인증은 main Companion 서버
- 패치/인벤토리 **편집 UI** (영구 저장은 이미 main IPC)

## 원칙

1. 새 차별화 알고리즘은 **처음부터** `electron/`에 둔다.
2. 렌더러 테스트는 픽스처·모킹으로 분리한다.
3. 배포 번들에서 `npm run scan:leak`로 프롬프트·키 패턴 재검증.
