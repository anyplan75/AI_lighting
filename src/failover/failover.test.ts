import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FAILOVER_POLICY,
  evaluateFailover,
  canClearFailover,
} from './policy';
import { IDLE_FAILOVER, tickFailoverWatchdog } from './watchdog';

const baseSensors = {
  now: 10_000,
  playing: true,
  reactiveLevel: 0,
  lastAudioEnergyAt: 1_000,
  abletonEnabled: false,
  lastAbletonAt: 0,
  resolumeEnabled: false,
  lastResolumeAt: 0,
  artnetLastError: null as string | null,
  artnetErrorSince: null as number | null,
  alreadyActive: false,
  blackout: false,
};

describe('페일오버 정책', () => {
  it('Blackout 중에는 자동 조치를 하지 않는다', () => {
    const d = evaluateFailover({ ...baseSensors, blackout: true });
    expect(d.trigger).toBe(false);
  });

  it('오디오 침묵 → Hold (돌발 암전 아님)', () => {
    const d = evaluateFailover({
      ...baseSensors,
      reactiveLevel: 0,
      lastAudioEnergyAt: 10_000 - DEFAULT_FAILOVER_POLICY.audioSilenceMs - 1,
    });
    expect(d.trigger).toBe(true);
    expect(d.reason).toBe('audio_silence');
    expect(d.action).toBe('hold');
    expect(d.action).not.toBe('safeLook');
  });

  it('Art-Net 오류 → Safe Look', () => {
    const d = evaluateFailover({
      ...baseSensors,
      playing: false,
      artnetLastError: 'ENETUNREACH',
      artnetErrorSince:
        10_000 - DEFAULT_FAILOVER_POLICY.networkErrorMs - 10,
    });
    expect(d.trigger).toBe(true);
    expect(d.reason).toBe('artnet_error');
    expect(d.action).toBe('safeLook');
  });

  it('Ableton 싱크 중단 → Hold', () => {
    const d = evaluateFailover({
      ...baseSensors,
      playing: false,
      abletonEnabled: true,
      lastAbletonAt: 10_000 - DEFAULT_FAILOVER_POLICY.syncLostMs - 1,
    });
    expect(d.trigger).toBe(true);
    expect(d.reason).toBe('ableton_sync_lost');
    expect(d.action).toBe('hold');
  });

  it('Resolume 싱크 중단 → Hold', () => {
    const d = evaluateFailover({
      ...baseSensors,
      playing: false,
      resolumeEnabled: true,
      lastResolumeAt: 10_000 - DEFAULT_FAILOVER_POLICY.syncLostMs - 1,
    });
    expect(d.trigger).toBe(true);
    expect(d.reason).toBe('resolume_sync_lost');
  });

  it('신호가 돌아오면 clear 가능', () => {
    expect(
      canClearFailover(
        { ...baseSensors, reactiveLevel: 0.5 },
        'audio_silence',
      ),
    ).toBe(true);
    expect(
      canClearFailover(
        { ...baseSensors, artnetLastError: null },
        'artnet_error',
      ),
    ).toBe(true);
  });
});

describe('워치독', () => {
  it('한 번만 트리거하고 재진입하지 않는다', () => {
    const first = tickFailoverWatchdog(IDLE_FAILOVER, {
      now: 20_000,
      playing: true,
      reactiveLevel: 0,
      lastAudioEnergyAt: 1_000,
      abletonEnabled: false,
      lastAbletonAt: 0,
      resolumeEnabled: false,
      lastResolumeAt: 0,
      artnetLastError: null,
      artnetErrorSince: null,
      blackout: false,
      hold: false,
      safeLook: false,
    });
    expect(first.apply).toBe('hold');
    expect(first.state.active).toBe(true);

    const second = tickFailoverWatchdog(first.state, {
      now: 21_000,
      playing: true,
      reactiveLevel: 0,
      lastAudioEnergyAt: 1_000,
      abletonEnabled: false,
      lastAbletonAt: 0,
      resolumeEnabled: false,
      lastResolumeAt: 0,
      artnetLastError: null,
      artnetErrorSince: null,
      blackout: false,
      hold: true,
      safeLook: false,
    });
    expect(second.apply).toBeNull();
    expect(second.state.active).toBe(true);
  });

  it('이미 Hold면 apply는 null이지만 상태는 기록', () => {
    const r = tickFailoverWatchdog(IDLE_FAILOVER, {
      now: 20_000,
      playing: true,
      reactiveLevel: 0,
      lastAudioEnergyAt: 1_000,
      abletonEnabled: false,
      lastAbletonAt: 0,
      resolumeEnabled: false,
      lastResolumeAt: 0,
      artnetLastError: null,
      artnetErrorSince: null,
      blackout: false,
      hold: true,
      safeLook: false,
    });
    expect(r.state.active).toBe(true);
    expect(r.apply).toBeNull();
  });
});
