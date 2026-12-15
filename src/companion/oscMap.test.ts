import { describe, expect, it } from 'vitest';
import { oscAddressToCommand } from './oscMap';

describe('Companion OSC 매핑', () => {
  it('모드·안전·마스터·탭·프리셋 주소를 명령으로 변환', () => {
    expect(oscAddressToCommand('/ailighting/mode', [2])?.op).toBe('setMode');
    expect(oscAddressToCommand('/ailighting/blackout', [1])?.value).toBe(true);
    expect(oscAddressToCommand('/ailighting/safe', [0])?.value).toBe(false);
    expect(oscAddressToCommand('/ailighting/hold', [1])?.op).toBe('setHold');
    expect(oscAddressToCommand('/ailighting/master', [0.5])?.value).toBe(0.5);
    expect(oscAddressToCommand('/ailighting/tap', [])?.op).toBe('tapTempo');
    expect(
      oscAddressToCommand('/ailighting/preset', ['band-rock'])?.presetId,
    ).toBe('band-rock');
    expect(
      oscAddressToCommand('/ailighting/section/jump', ['intro'])?.sectionId,
    ).toBe('intro');
    expect(
      oscAddressToCommand('/ailighting/section/loop', [1])?.loopEnabled,
    ).toBe(true);
  });

  it('알 수 없는 주소는 null', () => {
    expect(oscAddressToCommand('/other/foo', [1])).toBeNull();
  });
});
