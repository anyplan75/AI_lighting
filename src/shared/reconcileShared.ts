import type { SharedSyncState } from './types';

/**
 * 늦게 도착한 공유 상태가 방금 누른 값을 되돌리지 않게 합친다.
 * incomingRev가 있으면 그 요청보다 나중에 쓴 키는 그대로 둔다.
 * 방송(incomingRev 없음)은 아직 확인되지 않은 로컬 쓰기를 덮지 않는다.
 */
export function reconcileSharedState(
  local: SharedSyncState,
  incoming: Partial<SharedSyncState>,
  localWriteRev: ReadonlyMap<string, number>,
  ackedRev: ReadonlyMap<string, number>,
  incomingRev: number | null,
  onlyKeys?: readonly string[],
): SharedSyncState {
  const next = { ...local } as SharedSyncState;
  const keys = onlyKeys ?? Object.keys(incoming);
  for (const key of keys) {
    if (!(key in incoming)) continue;
    const written = localWriteRev.get(key) ?? 0;
    if (incomingRev != null) {
      if (written > incomingRev) continue;
    } else if (written > (ackedRev.get(key) ?? 0)) {
      continue;
    }
    (next as unknown as Record<string, unknown>)[key] = (
      incoming as Record<string, unknown>
    )[key];
  }
  return next;
}
