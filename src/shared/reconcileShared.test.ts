import { describe, expect, it } from 'vitest';
import { createDefaultSharedState } from './defaultState';
import { reconcileSharedState } from './reconcileShared';

describe('reconcileSharedState', () => {
  it('늦게 온 이전 요청은 더 새로운 클릭을 되돌리지 않는다', () => {
    const local = { ...createDefaultSharedState(), blackout: true };
    const incoming = { ...createDefaultSharedState(), blackout: false };
    const localWriteRev = new Map([['blackout', 2]]);
    const ackedRev = new Map<string, number>();
    const next = reconcileSharedState(
      local,
      incoming,
      localWriteRev,
      ackedRev,
      1,
    );
    expect(next.blackout).toBe(true);
  });

  it('확인되지 않은 클릭은 방송이 덮지 않는다', () => {
    const local = { ...createDefaultSharedState(), hold: true };
    const incoming = { ...createDefaultSharedState(), hold: false };
    const next = reconcileSharedState(
      local,
      incoming,
      new Map([['hold', 4]]),
      new Map([['hold', 3]]),
      null,
    );
    expect(next.hold).toBe(true);
  });

  it('확인된 뒤에는 다른 창의 방송을 받는다', () => {
    const local = { ...createDefaultSharedState(), blackout: true };
    const incoming = { ...createDefaultSharedState(), blackout: false };
    const next = reconcileSharedState(
      local,
      incoming,
      new Map([['blackout', 2]]),
      new Map([['blackout', 2]]),
      null,
    );
    expect(next.blackout).toBe(false);
  });

  it('요청에 없던 키는 돌려받은 전체 상태로 덮지 않는다', () => {
    const local = { ...createDefaultSharedState(), playheadSec: 12 };
    const incoming = {
      ...createDefaultSharedState(),
      blackout: true,
      playheadSec: 0,
    };
    const next = reconcileSharedState(
      local,
      incoming,
      new Map([['blackout', 1]]),
      new Map(),
      1,
      ['blackout'],
    );
    expect(next.blackout).toBe(true);
    expect(next.playheadSec).toBe(12);
  });
});
