import { describe, expect, it } from 'vitest';
import { parseCompanionCommand } from '../src/companion/commands';

describe('Companion 명령 허용목록 (서버 sanitize와 동일)', () => {
  it('허용 op만 통과', () => {
    expect(parseCompanionCommand({ op: 'setMode', mode: 1 })?.op).toBe('setMode');
    expect(parseCompanionCommand({ op: 'toggleBlackout' })?.op).toBe(
      'toggleBlackout',
    );
    expect(parseCompanionCommand({ op: 'setMasterDimmer', value: 0.5 })?.op).toBe(
      'setMasterDimmer',
    );
  });

  it('임의 op·프로토타입 오염 거부', () => {
    expect(parseCompanionCommand({ op: 'eval' })).toBeNull();
    expect(parseCompanionCommand({ op: '__proto__' })).toBeNull();
    expect(parseCompanionCommand({ op: 'rm -rf' })).toBeNull();
    expect(parseCompanionCommand({})).toBeNull();
  });
});
