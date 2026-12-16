import { describe, expect, it } from 'vitest';
import { ResolumeInputAdapter } from './resolume';
import { DEFAULT_RESOLUME_PROFILES } from '../defaults';

describe('ResolumeInputAdapter', () => {
  it('OSC 클립·템포를 처리한다', () => {
    const profile = {
      ...DEFAULT_RESOLUME_PROFILES[0]!,
      transport: 'osc' as const,
      enabled: true,
    };
    const adapter = new ResolumeInputAdapter(profile);
    const types: string[] = [];
    adapter.setHandler((e) => types.push(e.type));
    adapter.start();
    adapter.handleOsc('/composition/tempocontroller/tempo', [120]);
    adapter.handleOsc('/composition/layers/1/clips/1/connect', [1]);
    expect(types).toContain('tempo');
    expect(types).toContain('clip');
    adapter.stop();
  });

  it('타임코드 문자열을 초로 변환한다', () => {
    const profile = {
      ...DEFAULT_RESOLUME_PROFILES[1]!,
      transport: 'timecode' as const,
      enabled: true,
    };
    const adapter = new ResolumeInputAdapter(profile);
    adapter.start();
    adapter.handleTimecode('01:02:03:15', 30);
    expect(adapter.getTimecodeSec()).toBeCloseTo(3723.5, 1);
    adapter.stop();
  });

  it('stop()은 이미 정지 상태면 stop 이벤트를 다시 내지 않는다', () => {
    const profile = {
      ...DEFAULT_RESOLUME_PROFILES[0]!,
      transport: 'osc' as const,
      enabled: true,
    };
    const adapter = new ResolumeInputAdapter(profile);
    const types: string[] = [];
    adapter.setHandler((e) => types.push(e.type));
    adapter.start();
    adapter.stop();
    adapter.stop();
    adapter.stop();
    expect(types.filter((t) => t === 'stop')).toHaveLength(1);
  });

  it('DMX ch1 상승 에지로 트리거한다', () => {
    const profile = {
      ...DEFAULT_RESOLUME_PROFILES[2]!,
      transport: 'dmx' as const,
      enabled: true,
    };
    const adapter = new ResolumeInputAdapter(profile);
    const types: string[] = [];
    adapter.setHandler((e) => types.push(e.type));
    adapter.start();
    const buf = new Uint8Array(512);
    buf[0] = 0;
    adapter.handleDmxUniverse(1, buf);
    buf[0] = 200;
    adapter.handleDmxUniverse(1, buf);
    expect(types).toContain('dmx-trigger');
    adapter.stop();
  });
});
