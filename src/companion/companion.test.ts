import { describe, expect, it, beforeEach } from 'vitest';
import { matchShortcut, COMPANION_SHORTCUTS } from './shortcuts';
import {
  modeFromCompanion,
  parseCompanionCommand,
} from './commands';
import { buildTally } from './tally';
import {
  dispatchCompanionCommand,
  resetTapTempoBuffer,
} from './dispatch';
import { useSessionStore } from '../engine/sessionStore';

describe('Companion 명령 파싱', () => {
  it('모드 숫자·문자열을 LiveMode로 변환한다', () => {
    expect(modeFromCompanion(1)).toBe('timeline');
    expect(modeFromCompanion(2)).toBe('section');
    expect(modeFromCompanion(3)).toBe('reactive');
    expect(modeFromCompanion('timeline')).toBe('timeline');
    expect(modeFromCompanion(9 as 1)).toBeNull();
  });

  it('알 수 없는 op는 null', () => {
    expect(parseCompanionCommand({ op: 'explode' })).toBeNull();
    expect(parseCompanionCommand(null)).toBeNull();
  });

  it('유효한 명령을 파싱한다', () => {
    const cmd = parseCompanionCommand({
      op: 'setMode',
      mode: 2,
      source: 'rest',
    });
    expect(cmd?.op).toBe('setMode');
    expect(cmd?.mode).toBe(2);
    expect(parseCompanionCommand({ op: 'cueSheetGo' })?.op).toBe('cueSheetGo');
    expect(parseCompanionCommand({ op: 'setManualLive', value: true })?.op).toBe(
      'setManualLive',
    );
  });
});

describe('단축키 매칭', () => {
  it('Digit1 → 모드1', () => {
    const cmd = matchShortcut({
      code: 'Digit1',
      key: '1',
      ctrlKey: false,
      metaKey: false,
      shiftKey: false,
      altKey: false,
      target: { tagName: 'DIV', isContentEditable: false } as HTMLElement,
    });
    expect(cmd?.op).toBe('setMode');
    expect(cmd?.mode).toBe(1);
  });

  it('입력 필드에서는 무시', () => {
    const input = {
      tagName: 'INPUT',
      isContentEditable: false,
    } as HTMLElement;
    const cmd = matchShortcut({
      code: 'KeyB',
      key: 'b',
      ctrlKey: false,
      metaKey: false,
      shiftKey: false,
      altKey: false,
      target: input,
    });
    expect(cmd).toBeNull();
  });

  it('단축키 표에 Blackout·Safe·Hold·Tap이 있다', () => {
    const ops = new Set(COMPANION_SHORTCUTS.map((s) => s.command.op));
    expect(ops.has('toggleBlackout')).toBe(true);
    expect(ops.has('toggleSafeLook')).toBe(true);
    expect(ops.has('toggleHold')).toBe(true);
    expect(ops.has('tapTempo')).toBe(true);
  });
});

describe('dispatchCompanionCommand', () => {
  beforeEach(() => {
    resetTapTempoBuffer();
    useSessionStore.setState({
      blackout: false,
      safeLook: false,
      hold: false,
      heldValues: null,
      activeMode: 'timeline',
      activeOverrideId: null,
      masterDimmer: 1,
      bpm: 120,
    });
  });

  it('모드 전환', () => {
    const r = dispatchCompanionCommand({ op: 'setMode', mode: 3 });
    expect(r.ok).toBe(true);
    expect(useSessionStore.getState().activeMode).toBe('reactive');
  });

  it('Blackout / Safe / Hold 토글', () => {
    dispatchCompanionCommand({ op: 'toggleBlackout' });
    expect(useSessionStore.getState().blackout).toBe(true);
    dispatchCompanionCommand({ op: 'toggleSafeLook' });
    expect(useSessionStore.getState().safeLook).toBe(true);
    dispatchCompanionCommand({ op: 'toggleHold' });
    expect(useSessionStore.getState().hold).toBe(true);
    expect(useSessionStore.getState().heldValues).not.toBeNull();
  });

  it('큐시트 진행과 수동 Override', () => {
    useSessionStore.getState().setShowCueSheet({
      version: 1,
      items: [],
      songs: [],
      currentIndex: -1,
      standbyIndex: 0,
      songEnded: false,
    });
    useSessionStore.getState().setManualLive(false);
    useSessionStore.getState().addShowFixedCue('입장', 'cold');
    const go = dispatchCompanionCommand({ op: 'cueSheetGo' });
    expect(go.ok).toBe(true);
    expect(useSessionStore.getState().showCueSheet.currentIndex).toBe(0);
    dispatchCompanionCommand({ op: 'setManualLive', value: true });
    expect(useSessionStore.getState().manualLive).toBe(true);
    dispatchCompanionCommand({ op: 'setManualLive', value: false });
    expect(useSessionStore.getState().manualLive).toBe(false);
  });

  it('마스터 디머 절대·상대', () => {
    dispatchCompanionCommand({ op: 'setMasterDimmer', value: 0.5 });
    expect(useSessionStore.getState().masterDimmer).toBe(0.5);
    dispatchCompanionCommand({
      op: 'setMasterDimmer',
      value: 0.1,
      source: 'keyboard-delta',
    });
    expect(useSessionStore.getState().masterDimmer).toBeCloseTo(0.6);
  });
});

describe('Tally', () => {
  it('스냅샷 필드를 채운다', () => {
    const t = buildTally({
      blackout: true,
      safeLook: false,
      hold: false,
      activeMode: 'section',
      activeOverrideId: null,
      masterDimmer: 0.8,
      bpm: 128,
      syncSource: 'Audio File',
      playing: true,
      loopEnabled: false,
      loopSectionId: null,
      activeSectionId: 'sec-1',
      reactivePresetId: 'band-rock',
      failoverActive: true,
      failoverReason: 'audio_silence',
      failoverAction: 'hold',
      companionPort: 3920,
    });
    expect(t.blackout).toBe(true);
    expect(t.activeMode).toBe('section');
    expect(t.failoverAction).toBe('hold');
    expect(t.companionPort).toBe(3920);
  });
});
