/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
import { useEffect, useRef } from 'react';
import { useSessionStore } from '../engine/sessionStore';
import { syncBridge } from '../shared/syncBridge';
import { HubLink } from '../smartCue/hubLink';
import { ON_BEAT } from '../smartCue/songSync';
import { parseOscTimecodeArgs } from '../timecode/clock';
import {
  getTcRole,
  setTcRole,
  tcAttachScore,
  tcFeedExternal,
  tcMirror,
  type TcRole,
} from '../timecode/liveRuntime';
import { MtcDecoder } from '../timecode/mtc';
import { ScoreClock } from '../timecode/scoreClock';
import { sendArtNetNow } from './useArtNetOutput';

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
 * - live: 25ms마다 진행·상태 공유, Setup 운전 명령 실행, MTC·스코어 수신
 * - mirror(Setup): Live가 알려 준 지금 큐를 따라 미리보기만 그린다
 */
export function useTimecodeShow(role: TcRole) {
  const enabled = useSessionStore((s) => s.tcShow.settings.enabled);
  const source = useSessionStore((s) => s.tcShow.settings.source);
  const mtcInputName = useSessionStore((s) => s.tcShow.settings.mtcInputName);
  const hubAddress = useSessionStore((s) => s.tcShow.settings.hubAddress);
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

  useEffect(() => {
    if (role !== 'live' || !enabled || source !== 'score') return;
    return followScore(hubAddress);
  }, [role, enabled, source, hubAddress]);
}

/**
 * 스마트 큐 허브에서 스코어의 곡 소식을 받아 시계로 씁니다.
 * 25ms마다 보는 것만으로는 그만큼 늦을 수 있어, 큐와 박의 순간에는 바로 내보냅니다.
 */
function followScore(hubAddress: string): () => void {
  const link = new HubLink(hubAddress);
  const { song } = link;
  const clock = new ScoreClock(song, () => link.hubNow());
  let cancelPlan = () => {};
  let planned = '';
  let moveTimer: ReturnType<typeof setTimeout> | undefined;

  // 큐시트는 다른 창의 소식이 올 때마다 새로 만들어집니다. 그때마다 다시 예약하면
  // 마침 그 순간의 박을 놓치므로 내용이 바뀔 때만 예약합니다.
  const plan = () => {
    const { cues, settings } = useSessionStore.getState().tcShow;
    const targets = song.follower.map?.beats.map((beat) => beat.timeSec) ?? [];
    for (const cue of cues) {
      if (cue.trigger === 'time') targets.push(cue.timeSec, cue.timeSec + cue.delaySec);
    }
    const timing = { ...ON_BEAT, delayMs: settings.scoreDelayMs };
    const next = JSON.stringify([targets, timing]);
    if (next === planned) return;
    planned = next;
    cancelPlan();
    cancelPlan = song.schedule(targets, timing, sendArtNetNow);
  };

  song.onNews = (news) => {
    if (news === 'map') plan();
    if (news !== 'moved') return;
    clock.noteMove();
    clearTimeout(moveTimer);
    moveTimer = setTimeout(
      sendArtNetNow,
      clock.waitMs(useSessionStore.getState().tcShow.settings.scoreDelayMs),
    );
  };
  link.onConnection = (connected) => {
    clock.connected = connected;
  };
  const unsubscribe = useSessionStore.subscribe((state, before) => {
    if (state.tcShow !== before.tcShow) plan();
  });

  tcAttachScore(clock);
  link.open();
  return () => {
    unsubscribe();
    clearTimeout(moveTimer);
    cancelPlan();
    link.close();
    tcAttachScore(null);
  };
}
