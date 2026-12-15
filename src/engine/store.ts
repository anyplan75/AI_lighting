/**
 * Stage 1 호환 진입점 — 실제 상태는 sessionStore.
 * 기존 테스트의 computeOutput 시그니처를 유지한다.
 */
export {
  useSessionStore as useLightingStore,
  useSessionStore,
  computeOutput,
} from './sessionStore';
