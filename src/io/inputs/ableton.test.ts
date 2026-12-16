import { describe, expect, it, vi } from 'vitest';
import { AbletonInputAdapter } from './ableton';
import { DEFAULT_ABLETON_PROFILES } from '../defaults';

describe('AbletonInputAdapter', () => {
  it('OSC tempo·beat 이벤트를 파싱한다', () => {
    const profile = {
      ...DEFAULT_ABLETON_PROFILES[1]!,
      enabled: true,
      transport: 'osc' as const,
    };
    const adapter = new AbletonInputAdapter(profile);
    const events: string[] = [];
    adapter.setHandler((e) => events.push(e.type));
    adapter.start();
    adapter.handleOsc('/live/tempo', [128]);
    adapter.handleOsc('/live/beat', [4]);
    expect(adapter.getBpm()).toBe(128);
    expect(events).toContain('tempo');
    expect(events).toContain('beat');
    adapter.stop();
  });

  it('MIDI clock 바이트를 처리한다', () => {
    const profile = {
      ...DEFAULT_ABLETON_PROFILES[2]!,
      enabled: true,
      transport: 'midi' as const,
    };
    const adapter = new AbletonInputAdapter(profile);
    const handler = vi.fn();
    adapter.setHandler(handler);
    adapter.start();
    adapter.handleMidiBytes(Uint8Array.of(0xf8, 0xf8, 0xfa));
    expect(handler).toHaveBeenCalled();
    const types = handler.mock.calls.map((c) => c[0].type);
    expect(types).toContain('clock');
    expect(types).toContain('play');
    adapter.stop();
  });

  it('stop()은 이미 정지 상태면 stop 이벤트를 다시 내지 않는다', () => {
    const profile = {
      ...DEFAULT_ABLETON_PROFILES[1]!,
      enabled: true,
      transport: 'osc' as const,
    };
    const adapter = new AbletonInputAdapter(profile);
    const events: string[] = [];
    adapter.setHandler((e) => events.push(e.type));
    adapter.start();
    adapter.stop();
    adapter.stop();
    adapter.stop();
    expect(events.filter((t) => t === 'stop')).toHaveLength(1);
  });

  it('Link 클럭을 시작하고 상태를 보고한다', () => {
    const profile = { ...DEFAULT_ABLETON_PROFILES[0]!, enabled: true };
    const adapter = new AbletonInputAdapter(profile);
    adapter.start();
    const status = adapter.getStatus();
    expect(status.connected).toBe(true);
    expect(status.detail).toMatch(/Link/);
    adapter.stop();
    expect(adapter.getStatus().connected).toBe(false);
  });
});
