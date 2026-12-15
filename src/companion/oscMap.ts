/**
 * Companion OSC 주소 → 명령 (렌더러·메인·테스트 공용, Node http 비의존).
 */

import type { CompanionCommand } from './commands';

export function oscAddressToCommand(
  address: string,
  args: Array<number | string>,
): CompanionCommand | null {
  const a = args[0];
  switch (address) {
    case '/ailighting/mode':
      return { op: 'setMode', mode: Number(a) as 1 | 2 | 3, source: 'osc' };
    case '/ailighting/blackout':
      return {
        op: 'setBlackout',
        value: Number(a) !== 0,
        source: 'osc',
      };
    case '/ailighting/safe':
      return {
        op: 'setSafeLook',
        value: Number(a) !== 0,
        source: 'osc',
      };
    case '/ailighting/hold':
      return {
        op: 'setHold',
        value: Number(a) !== 0,
        source: 'osc',
      };
    case '/ailighting/override':
      return {
        op: 'setOverride',
        overrideId:
          a === 0 || a === 'off' || a === ''
            ? null
            : typeof a === 'string'
              ? a
              : `ovr-${a}`,
        source: 'osc',
      };
    case '/ailighting/master':
      return {
        op: 'setMasterDimmer',
        value: typeof a === 'number' ? a : Number(a),
        source: 'osc',
      };
    case '/ailighting/section/jump':
      return {
        op: 'sectionJump',
        sectionId: String(a ?? ''),
        source: 'osc',
      };
    case '/ailighting/section/loop':
      return {
        op: 'sectionLoop',
        loopEnabled: Number(a) !== 0,
        source: 'osc',
      };
    case '/ailighting/tap':
      return { op: 'tapTempo', source: 'osc' };
    case '/ailighting/preset':
      return {
        op: 'setPreset',
        presetId: String(a ?? ''),
        source: 'osc',
      };
    default:
      return null;
  }
}
