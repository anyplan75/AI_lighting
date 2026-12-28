/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 *
 * 네 번째 시계 「스코어」. 스마트 스코어에서 지금 들리는 곡의 위치를 타임코드로 씁니다.
 * 장비 지연만큼 앞선 위치를 읽으므로, 명령이 그만큼 먼저 나갑니다.
 *
 * 소식이 끊겨도 곡 끝까지 스스로 셉니다. 운영자가 멈추면 다시 따라가기 전까지 그 자리에 섭니다.
 */
import type { SongSync } from '../smartCue/songSync';
import type { TcClockReading } from './clock';
import type { TcScoreStatus } from './types';

/** 멈춤 소식이 오는 동안 더 나아간 거리. 이보다 멀면 다른 자리로 옮긴 것입니다. */
const MOVE_SEC = 0.25;
/** 스코어는 소리가 나기 조금 전에 새 자리를 알립니다. 이보다 먼 앞날은 믿지 않습니다. */
const LONGEST_WAIT_MS = 500;

export interface ScoreStep extends TcClockReading {
  /** 새 자리의 모습으로 바꿀 때. move는 바로, loop는 큐의 페이드대로 */
  cut: 'move' | 'loop' | null;
  /** 아직 계산할 수 없거나 새 자리의 소리가 나기 전. 하던 대로 둡니다 */
  hold: boolean;
}

export class ScoreClock {
  connected = false;
  halted = false;

  private songId: string | null = null;
  private sec = 0;
  private running = false;
  private moved = true;

  constructor(
    private readonly song: SongSync,
    private readonly hubNow: () => number,
  ) {}

  /** 재생, 멈춤, 이동 소식이 왔을 때 */
  noteMove(): void {
    this.moved = true;
  }

  halt(): void {
    this.halted = true;
  }

  follow(): void {
    this.halted = false;
    this.moved = true;
  }

  /** 다른 시계를 쓰다 돌아왔을 때, 지금 자리의 모습부터 다시 시작합니다. */
  reset(): void {
    this.songId = null;
  }

  /** 새 자리의 소리가 날 때까지 남은 시간(ms) */
  waitMs(delayMs: number): number {
    const { state } = this.song.follower;
    if (!state?.playing) return 0;
    const wait = state.hubTimeMs - delayMs - this.hubNow();
    return wait > 0 && wait < LONGEST_WAIT_MS ? wait : 0;
  }

  /** 보여 줄 값. 여러 번 불러도 됩니다. */
  read(delayMs: number): TcClockReading {
    const live = this.live(delayMs);
    const running = !this.halted && (live?.running ?? this.running);
    const lost = this.song.lost && !this.halted;
    return {
      sec: live?.sec ?? this.sec,
      status: running ? (lost ? 'lostInternal' : 'locked') : lost ? 'lostHold' : 'stopped',
      freeze: !running,
    };
  }

  /** 큐를 진행하는 쪽에서 프레임마다 한 번 부릅니다. */
  advance(delayMs: number): ScoreStep {
    const live = this.live(delayMs);
    let cut: ScoreStep['cut'] = null;
    if (live) {
      const far = Math.abs(live.sec - this.sec) > MOVE_SEC + delayMs / 1000;
      if (live.songId !== this.songId || (this.moved && far)) cut = 'move';
      else if (far && live.looping && live.sec < this.sec) cut = 'loop';
      this.moved = false;
      this.songId = live.songId;
      this.sec = live.sec;
      this.running = live.running;
    }
    return { ...this.read(delayMs), cut, hold: !live && !this.halted };
  }

  /** 지금 박의 순서. 첫 마디의 첫 박이 0입니다. 곡 소식이 없으면 null */
  beat(): number | null {
    const { follower } = this.song;
    if (!follower.ready) return null;
    const downbeat = follower.map!.beats.findIndex((beat) => beat.position === 1);
    return follower.beatAt(this.sec) - Math.max(0, downbeat);
  }

  get bpm(): number {
    return this.song.follower.map?.bpm ?? 0;
  }

  status(): TcScoreStatus {
    return {
      connected: this.connected,
      title: this.song.follower.map?.title ?? null,
      halted: this.halted,
    };
  }

  private live(delayMs: number) {
    const { follower } = this.song;
    if (this.halted || !follower.ready || this.waitMs(delayMs) > 0) return null;
    const { playing, songId, loop } = follower.state!;
    const end = follower.map!.durationSec;
    const sec = Math.min(Math.max(0, follower.positionAt(this.hubNow() + delayMs)), end);
    return { sec, songId, running: playing && sec < end, looping: loop !== null };
  }
}

/**
 * 패턴에 넣을 시간(초). 1초에 도는 횟수를 곡의 빠르기에 가장 가까운 박 길이로 맞춥니다.
 * 120BPM에서 1Hz면 2박에 한 바퀴이고, 바퀴의 처음이 박에 옵니다.
 */
export function beatPatternSec(rateHz: number, beat: number, bpm: number): number {
  const perBeat = 2 ** Math.round(Math.log2((rateHz * 60) / bpm));
  const cycles = beat * perBeat;
  // 첫 박 앞은 음수라 바퀴를 더합니다. 아주 작은 값은 박에 딱 맞은 순간의 계산 오차를 막습니다.
  return (cycles - Math.min(0, Math.floor(cycles)) + 1e-6) / rateHz;
}
