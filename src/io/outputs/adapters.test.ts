import { describe, expect, it, vi } from 'vitest';
import { TitanOutputAdapter } from './titan';
import { Ma2OutputAdapter } from './ma2';
import { DEFAULT_MA2_PROFILES, DEFAULT_TITAN_PROFILES } from '../defaults';

describe('TitanOutputAdapter', () => {
  it('MIDI 큐를 큐잉한다', async () => {
    const profile = {
      ...DEFAULT_TITAN_PROFILES[1]!,
      transport: 'midi' as const,
      enabled: true,
    };
    const adapter = new TitanOutputAdapter(profile);
    await adapter.connect();
    const ok = await adapter.fireCue({ userNumber: 12, level: 1 });
    expect(ok).toBe(true);
    expect(adapter.drainMidiQueue()).toEqual([{ note: 12, velocity: 127 }]);
    await adapter.disconnect();
  });

  it('WebAPI fire URL을 호출한다', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    vi.stubGlobal('fetch', fetchMock);
    const profile = {
      ...DEFAULT_TITAN_PROFILES[0]!,
      transport: 'webapi' as const,
      enabled: true,
    };
    const adapter = new TitanOutputAdapter(profile);
    await adapter.connect();
    await adapter.fireCue({ userNumber: 5, level: 0.8 });
    expect(fetchMock).toHaveBeenCalled();
    const url = String(fetchMock.mock.calls.at(-1)?.[0]);
    expect(url).toContain('FirePlaybackAtLevel');
    expect(url).toContain('userNumber=5');
    await adapter.disconnect();
    vi.unstubAllGlobals();
  });
});

describe('Ma2OutputAdapter', () => {
  it('Telnet Goto Cue를 큐잉한다', () => {
    const profile = {
      ...DEFAULT_MA2_PROFILES[0]!,
      transport: 'telnet' as const,
      enabled: true,
    };
    const adapter = new Ma2OutputAdapter(profile);
    adapter.connect();
    adapter.enqueueLogin('secret');
    adapter.gotoCue(1, 2.5);
    const cmds = adapter.drainTelnet();
    expect(cmds[0]).toMatch(/^Login administrator /);
    expect(cmds[1]).toBe('Goto Cue 1 2.5');
    // 비밀번호가 detail/status에 노출되지 않음
    expect(adapter.getStatus().detail).not.toContain('secret');
    adapter.disconnect();
  });

  it('OSC 명령을 큐잉한다', () => {
    const profile = {
      ...DEFAULT_MA2_PROFILES[1]!,
      transport: 'osc' as const,
      enabled: true,
    };
    const adapter = new Ma2OutputAdapter(profile);
    adapter.connect();
    adapter.setGrandMaster(75);
    const osc = adapter.drainOsc();
    expect(osc[0]?.address).toBe('/cmd');
    expect(String(osc[0]?.args[0])).toContain('Master 2.1 At 75');
    adapter.disconnect();
  });
});
