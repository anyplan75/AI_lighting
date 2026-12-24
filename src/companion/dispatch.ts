/**
 * Companion 명령을 세션 스토어에 적용.
 * 키보드·REST·WS·OSC·페일오버가 같은 경로를 탄다.
 */

import type { CompanionCommand } from './commands';
import { modeFromCompanion } from './commands';
import { useSessionStore } from '../engine/sessionStore';

const tapTimes: number[] = [];

export interface DispatchResult {
  ok: boolean;
  detail: string;
}

function asBool(value: boolean | number | undefined, fallback: boolean): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  return fallback;
}

/**
 * 활성 스토어에 Companion 명령을 적용한다.
 */
export function dispatchCompanionCommand(
  cmd: CompanionCommand,
): DispatchResult {
  const store = useSessionStore.getState();
  const source = cmd.source ?? 'companion';

  switch (cmd.op) {
    case 'setMode': {
      const mode = modeFromCompanion(cmd.mode);
      if (!mode) return { ok: false, detail: 'invalid mode' };
      store.setMode(mode);
      return { ok: true, detail: `mode=${mode} (${source})` };
    }
    case 'sectionJump': {
      if (!cmd.sectionId) return { ok: false, detail: 'sectionId required' };
      store.jumpToSection(cmd.sectionId);
      return { ok: true, detail: `jump=${cmd.sectionId}` };
    }
    case 'sectionLoop': {
      const enabled =
        typeof cmd.loopEnabled === 'boolean'
          ? cmd.loopEnabled
          : !store.loopEnabled;
      const sectionId =
        cmd.sectionId ?? store.activeSectionId ?? store.loopSectionId;
      if (enabled && !sectionId) {
        return { ok: false, detail: 'no section for loop' };
      }
      // 단축키 L: 같은 구간이면 토글, 아니면 현재 구간 루프
      if (cmd.source === 'keyboard' && store.loopEnabled) {
        store.setLoop(false, null);
        return { ok: true, detail: 'loop=off' };
      }
      store.setLoop(enabled, enabled ? sectionId : null);
      return { ok: true, detail: `loop=${enabled ? sectionId : 'off'}` };
    }
    case 'tapTempo': {
      const now =
        typeof performance !== 'undefined' ? performance.now() : Date.now();
      tapTimes.push(now);
      while (tapTimes.length && now - tapTimes[0]! > 3000) tapTimes.shift();
      if (tapTimes.length < 2) {
        return { ok: true, detail: 'tap-armed' };
      }
      const intervals: number[] = [];
      for (let i = 1; i < tapTimes.length; i++) {
        intervals.push(tapTimes[i]! - tapTimes[i - 1]!);
      }
      const avg = intervals.reduce((a, b) => a + b, 0) / intervals.length;
      const bpm = Math.round(60000 / avg);
      if (bpm >= 40 && bpm <= 240) {
        store.setBpm(bpm);
        return { ok: true, detail: `bpm=${bpm}` };
      }
      return { ok: false, detail: 'bpm out of range' };
    }
    case 'setPreset': {
      if (!cmd.presetId) return { ok: false, detail: 'presetId required' };
      store.setReactivePreset(cmd.presetId);
      return { ok: true, detail: `preset=${cmd.presetId}` };
    }
    case 'setOverride': {
      const id = cmd.overrideId === undefined ? null : cmd.overrideId;
      // 없는 패드 id면 무시
      if (id && !store.overridePads.some((p) => p.id === id)) {
        // F1–F3 기본 id가 더미와 다를 수 있어 인덱스로 폴백
        const idx = Number(String(id).replace(/\D/g, '')) - 1;
        const pad = store.overridePads[idx];
        store.setOverride(pad?.id ?? null);
        return { ok: true, detail: `override=${pad?.id ?? 'off'}` };
      }
      store.setOverride(id);
      return { ok: true, detail: `override=${id ?? 'off'}` };
    }
    case 'setSafeLook': {
      const next = asBool(cmd.value, true);
      if (store.safeLook !== next) store.toggleSafeLook();
      return { ok: true, detail: `safeLook=${next}` };
    }
    case 'setBlackout': {
      const next = asBool(cmd.value, true);
      if (store.blackout !== next) store.toggleBlackout();
      return { ok: true, detail: `blackout=${next}` };
    }
    case 'setHold': {
      const next = asBool(cmd.value, true);
      if (store.hold !== next) store.toggleHold();
      return { ok: true, detail: `hold=${next}` };
    }
    case 'toggleSafeLook': {
      store.toggleSafeLook();
      return { ok: true, detail: `safeLook=${!store.safeLook}` };
    }
    case 'toggleBlackout': {
      store.toggleBlackout();
      return { ok: true, detail: `blackout=${!store.blackout}` };
    }
    case 'toggleHold': {
      store.toggleHold();
      return { ok: true, detail: `hold=${!store.hold}` };
    }
    case 'setMasterDimmer': {
      if (typeof cmd.value !== 'number') {
        return { ok: false, detail: 'value required' };
      }
      if (cmd.source === 'keyboard-delta') {
        store.setMasterDimmer(store.masterDimmer + cmd.value);
      } else {
        store.setMasterDimmer(cmd.value);
      }
      return {
        ok: true,
        detail: `master=${useSessionStore.getState().masterDimmer.toFixed(3)}`,
      };
    }
    case 'cueSheetGo': {
      store.cueSheetGo();
      const sheet = useSessionStore.getState().showCueSheet;
      return { ok: true, detail: `go=${sheet.currentIndex}` };
    }
    case 'cueSheetNext': {
      store.cueSheetNext();
      return {
        ok: true,
        detail: `standby=${useSessionStore.getState().showCueSheet.standbyIndex}`,
      };
    }
    case 'cueSheetPrev': {
      store.cueSheetPrev();
      return {
        ok: true,
        detail: `prev=${useSessionStore.getState().showCueSheet.currentIndex}`,
      };
    }
    case 'setManualLive': {
      const on = asBool(cmd.value, true);
      store.setManualLive(on);
      return { ok: true, detail: `manual=${on}` };
    }
    case 'setManualAdjust': {
      store.setManualAdjust({
        r: cmd.r,
        g: cmd.g,
        b: cmd.b,
        pan: cmd.pan,
        tilt: cmd.tilt,
      });
      return { ok: true, detail: 'manual-adjust' };
    }
    case 'liveTouchFirePreset': {
      if (!cmd.presetId) return { ok: false, detail: 'presetId required' };
      store.liveTouchFirePreset(cmd.presetId);
      return { ok: true, detail: `live-preset=${cmd.presetId}` };
    }
    case 'liveTouchSetBank': {
      if (cmd.bank !== 'A' && cmd.bank !== 'B') {
        return { ok: false, detail: 'bank required' };
      }
      store.liveTouchSetBank(cmd.bank);
      return { ok: true, detail: `bank=${cmd.bank}` };
    }
    case 'liveTouchSetLock': {
      store.liveTouchSetLock(asBool(cmd.value, true));
      return { ok: true, detail: `lock=${asBool(cmd.value, true)}` };
    }
    case 'liveTouchBeginEdit': {
      if (!cmd.presetId) return { ok: false, detail: 'presetId required' };
      store.liveTouchBeginEdit(cmd.presetId);
      return { ok: true, detail: `edit=${cmd.presetId}` };
    }
    case 'liveTouchSetEditMode': {
      const live = asBool(cmd.value, true);
      store.liveTouchSetEditMode(live ? 'live' : 'blind');
      return { ok: true, detail: `editMode=${live ? 'live' : 'blind'}` };
    }
    case 'liveTouchPatchDraft': {
      if (!cmd.fixtureId) return { ok: false, detail: 'fixtureId required' };
      store.liveTouchPatchDraft(cmd.fixtureId, {
        r: cmd.r,
        g: cmd.g,
        b: cmd.b,
        pan: cmd.pan,
        tilt: cmd.tilt,
        beam: cmd.beam,
      });
      return { ok: true, detail: 'draft' };
    }
    case 'liveTouchSaveEdit': {
      store.liveTouchSaveEdit();
      return { ok: true, detail: 'edit-saved' };
    }
    case 'liveTouchCancelEdit': {
      store.liveTouchCancelEdit();
      return { ok: true, detail: 'edit-cancel' };
    }
    case 'liveTouchResetPreset': {
      if (!cmd.presetId) return { ok: false, detail: 'presetId required' };
      store.liveTouchResetPreset(cmd.presetId);
      return { ok: true, detail: `reset=${cmd.presetId}` };
    }
    case 'liveTouchSetTracking': {
      store.liveTouchSetTracking(asBool(cmd.value, true));
      return { ok: true, detail: `tracking=${asBool(cmd.value, true)}` };
    }
    case 'liveTouchTogglePresetTracking': {
      if (!cmd.presetId) return { ok: false, detail: 'presetId required' };
      store.liveTouchTogglePresetTracking(cmd.presetId);
      return { ok: true, detail: `preset-tracking=${cmd.presetId}` };
    }
    case 'liveTouchSelectFixture': {
      if (!cmd.fixtureId) return { ok: false, detail: 'fixtureId required' };
      store.liveTouchSelectFixture(cmd.fixtureId);
      return { ok: true, detail: `select=${cmd.fixtureId}` };
    }
    case 'liveTouchAddTracker': {
      store.liveTouchAddTracker();
      return { ok: true, detail: 'add-tracker' };
    }
    case 'liveTouchPlaceTracker': {
      if (!cmd.fixtureId || cmd.x == null || cmd.y == null) {
        return { ok: false, detail: 'fixture and point required' };
      }
      store.liveTouchPlaceTracker(cmd.fixtureId, cmd.x, cmd.y);
      return { ok: true, detail: 'tracker-placed' };
    }
    case 'liveTouchAim': {
      if (cmd.x == null || cmd.y == null) {
        return { ok: false, detail: 'aim required' };
      }
      store.liveTouchAim(cmd.x, cmd.y);
      return { ok: true, detail: 'aim' };
    }
    case 'liveTouchFlash': {
      if (!cmd.flashId) return { ok: false, detail: 'flashId required' };
      store.liveTouchFlash(cmd.flashId, Boolean(cmd.held));
      return { ok: true, detail: `flash=${cmd.flashId}:${Boolean(cmd.held)}` };
    }
    case 'liveTouchSceneMix': {
      if (!cmd.sceneId || cmd.mix == null) {
        return { ok: false, detail: 'scene mix required' };
      }
      store.liveTouchSceneMix(cmd.sceneId, cmd.mix);
      return { ok: true, detail: `mix=${cmd.sceneId}` };
    }
    case 'liveTouchToggleScene': {
      if (!cmd.sceneId) return { ok: false, detail: 'sceneId required' };
      store.liveTouchToggleScene(cmd.sceneId);
      return { ok: true, detail: `scene=${cmd.sceneId}` };
    }
    case 'liveTouchFullWhite': {
      store.liveTouchFullWhite(asBool(cmd.value, true));
      return { ok: true, detail: `white=${asBool(cmd.value, true)}` };
    }
    case 'liveTouchAuto': {
      store.liveTouchAuto(asBool(cmd.value, true));
      return { ok: true, detail: `auto=${asBool(cmd.value, true)}` };
    }
    case 'liveTouchTempoMul': {
      const mul = cmd.tempoMul === 0.5 || cmd.tempoMul === 2 ? cmd.tempoMul : 1;
      store.liveTouchTempoMul(mul);
      return { ok: true, detail: `tempo=${mul}` };
    }
    case 'liveTouchBeatSync': {
      store.liveTouchBeatSync(asBool(cmd.value, true));
      return { ok: true, detail: `beat=${asBool(cmd.value, true)}` };
    }
    case 'liveTouchClear': {
      store.liveTouchClear();
      return { ok: true, detail: 'clear' };
    }
    case 'liveTouchSetXf': {
      if (typeof cmd.value !== 'number') {
        return { ok: false, detail: 'xf required' };
      }
      store.liveTouchSetXf(cmd.value);
      return { ok: true, detail: `xf=${cmd.value}` };
    }
    case 'setAudioSyncEnabled': {
      const on = asBool(cmd.value, true);
      store.setAudioSyncSettings({ enabled: on });
      return { ok: true, detail: `audio-sync=${on}` };
    }
    case 'resumeAudioSync': {
      store.resumeAudioSync();
      return { ok: true, detail: 'audio-resume' };
    }
    default:
      return { ok: false, detail: 'unknown op' };
  }
}

/** 테스트용 — 탭 템포 버퍼 초기화 */
export function resetTapTempoBuffer(): void {
  tapTimes.length = 0;
}
