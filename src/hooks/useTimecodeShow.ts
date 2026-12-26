/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
import { useEffect, useRef } from 'react';
import { useSessionStore } from '../engine/sessionStore';
import { syncBridge } from '../shared/syncBridge';
import { parseOscTimecodeArgs } from '../timecode/clock';
import {
  getTcRole,
  setTcRole,
  tcFeedExternal,
  tcMirror,
  type TcRole,
} from '../timecode/liveRuntime';
import { MtcDecoder } from '../timecode/mtc';

/** OSC 메시지 하나를 타임코드로 받는다 (useExternalInputs의 OSC 드레인에서 부른다) */
export function feedTcOsc(address: string, args: Array<number | string>): void {
  if (getTcRole() !== 'live') return;
  const { settings } = useSessionStore.getState().tcShow;
  if (!settings.enabled || settings.source !== 'osc') return;
  if (address !== settings.oscAddress) return;
  const sec = parseOscTimecodeArgs(args, settings.fps);
  if (sec !== null) tcFeedExternal(sec);
}

/** Web MIDI 입력 이름 목록 (Setup 선택 상자용). 지원하지 않으면 빈 배열 */
export async function listMidiInputs(): Promise<string[]> {
  if (typeof navigator === 'undefined' || !navigator.requestMIDIAccess) return [];
  try {
    const access = await navigator.requestMIDIAccess({ sysex: false });
    return [...access.inputs.values()].map((i) => i.name ?? i.id);
  } catch {
    return [];
  }
}

async function openMidi(): Promise<MIDIAccess | null> {
  if (typeof navigator === 'undefined' || !navigator.requestMIDIAccess) return null;
  try {
    // 풀 프레임(SysEx)까지 받으려면 sysex 권한이 필요하다. 거절되면 쿼터 프레임만 받는다.
    return await navigator.requestMIDIAccess({ sysex: true });
  } catch {
    try {
      return await navigator.requestMIDIAccess({ sysex: false });
    } catch {
      return null;
    }
  }
}

/**
 * 타임코드 쇼 창 연결.
 * - live: 25ms마다 진행·상태 공유, Setup 운전 명령 실행, MTC 수신
 * - mirror(Setup): Live가 알려 준 지금 큐를 따라 미리보기만 그린다
 */
export function useTimecodeShow(role: TcRole) {
  const enabled = useSessionStore((s) => s.tcShow.settings.enabled);
  const source = useSessionStore((s) => s.tcShow.settings.source);
  const mtcInputName = useSessionStore((s) => s.tcShow.settings.mtcInputName);
  const tcStatus = useSessionStore((s) => s.tcStatus);
  const lastSeq = useRef(0);

  useEffect(() => {
    setTcRole(role);
  }, [role]);

  useEffect(() => {
    if (role !== 'mirror') return;
    tcMirror(tcStatus);
  }, [role, tcStatus]);

  useEffect(() => {
    if (role !== 'live' || !enabled) return;
    const id = setInterval(() => {
      const s = useSessionStore.getState();
      // Art-Net 송출이 멈춰 있어도 큐 진행·Follow가 늦지 않게 한 번씩 읽는다
      s.getModeLayerValues();
      s.publishTcStatus();
    }, 25);
    return () => clearInterval(id);
  }, [role, enabled]);

  useEffect(() => {
    if (role !== 'live') return;
    let unsub = () => {};
    let cancelled = false;
    void syncBridge.whenReady().then(() => {
      if (cancelled) return;
      // 창을 다시 열었을 때 이미 끝난 명령을 다시 실행하지 않는다
      lastSeq.current = syncBridge.getState().tcTransport?.seq ?? 0;
      unsub = syncBridge.subscribe((shared) => {
        const cmd = shared.tcTransport;
        if (!cmd || cmd.seq <= lastSeq.current) return;
        lastSeq.current = cmd.seq;
        useSessionStore.getState().applyTcCommand(cmd);
      });
    });
    return () => {
      cancelled = true;
      unsub();
    };
  }, [role]);

  useEffect(() => {
    if (role !== 'live' || !enabled || source !== 'mtc') return;
    let access: MIDIAccess | null = null;
    let stopped = false;
    const decoder = new MtcDecoder();
    const onMessage = (ev: MIDIMessageEvent) => {
      if (!ev.data) return;
      const frame = decoder.feed(ev.data);
      if (frame) tcFeedExternal(frame.sec);
    };
    const attach = () => {
      if (!access) return;
      for (const input of access.inputs.values()) {
        const name = input.name ?? input.id;
        input.onmidimessage = !mtcInputName || name === mtcInputName ? onMessage : null;
      }
    };
    void openMidi().then((a) => {
      if (stopped || !a) return;
      access = a;
      attach();
      access.onstatechange = attach;
    });
    return () => {
      stopped = true;
      if (access) {
        access.onstatechange = null;
        for (const input of access.inputs.values()) input.onmidimessage = null;
      }
    };
  }, [role, enabled, source, mtcInputName]);
}
