/**
 * Live 키보드 단축키 → Companion 명령.
 * Live UI 레이아웃은 바꾸지 않고 키만 연결한다.
 */

import type { CompanionCommand } from './commands';

export interface ShortcutBinding {
  /** 표시용 */
  label: string;
  /** KeyboardEvent.code 또는 key (소문자) */
  code: string;
  /** Ctrl/Meta 필요 여부 */
  mod?: boolean;
  /** Shift 필요 여부 */
  shift?: boolean;
  command: CompanionCommand;
}

/** 기본 단축키 표 */
export const COMPANION_SHORTCUTS: ShortcutBinding[] = [
  {
    label: '모드1 타임라인',
    code: 'Digit1',
    command: { op: 'setMode', mode: 1, source: 'keyboard' },
  },
  {
    label: '모드2 섹션',
    code: 'Digit2',
    command: { op: 'setMode', mode: 2, source: 'keyboard' },
  },
  {
    label: '모드3 반응',
    code: 'Digit3',
    command: { op: 'setMode', mode: 3, source: 'keyboard' },
  },
  {
    label: 'Blackout',
    code: 'KeyB',
    command: { op: 'toggleBlackout', source: 'keyboard' },
  },
  {
    label: 'Safe Look',
    code: 'KeyS',
    command: { op: 'toggleSafeLook', source: 'keyboard' },
  },
  {
    label: 'Hold',
    code: 'KeyH',
    command: { op: 'toggleHold', source: 'keyboard' },
  },
  {
    label: 'Tap Tempo',
    code: 'KeyT',
    command: { op: 'tapTempo', source: 'keyboard' },
  },
  {
    label: '섹션 LOOP 토글',
    code: 'KeyL',
    command: { op: 'sectionLoop', loopEnabled: true, source: 'keyboard' },
  },
  {
    label: '오버라이드 해제',
    code: 'Escape',
    command: { op: 'setOverride', overrideId: null, source: 'keyboard' },
  },
  {
    label: '오버라이드 1',
    code: 'F1',
    command: { op: 'setOverride', overrideId: 'ovr-1', source: 'keyboard' },
  },
  {
    label: '오버라이드 2',
    code: 'F2',
    command: { op: 'setOverride', overrideId: 'ovr-2', source: 'keyboard' },
  },
  {
    label: '오버라이드 3',
    code: 'F3',
    command: { op: 'setOverride', overrideId: 'ovr-3', source: 'keyboard' },
  },
  {
    label: '마스터 디머 −',
    code: 'Minus',
    command: { op: 'setMasterDimmer', value: -0.05, source: 'keyboard-delta' },
  },
  {
    label: '마스터 디머 +',
    code: 'Equal',
    command: { op: 'setMasterDimmer', value: 0.05, source: 'keyboard-delta' },
  },
];

export function matchShortcut(
  event: Pick<KeyboardEvent, 'code' | 'key' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey' | 'target'>,
  bindings: ShortcutBinding[] = COMPANION_SHORTCUTS,
): CompanionCommand | null {
  const target = event.target as HTMLElement | null;
  if (
    target &&
    (target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' ||
      target.tagName === 'SELECT' ||
      target.isContentEditable)
  ) {
    return null;
  }

  const mod = event.ctrlKey || event.metaKey;
  for (const b of bindings) {
    if (b.mod && !mod) continue;
    if (!b.mod && mod) continue;
    if (Boolean(b.shift) !== event.shiftKey) continue;
    if (event.altKey) continue;
    if (b.code === event.code || b.code.toLowerCase() === event.key.toLowerCase()) {
      return { ...b.command, at: Date.now() };
    }
  }
  return null;
}
