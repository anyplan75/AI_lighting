/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 *
 * MTC(MIDI 타임코드) 해석기.
 * - 쿼터 프레임(F1 xx): 8조각이 모여야 시각 하나가 된다. 다 모인 순간 시각은 2프레임 늦으므로 2프레임을 더한다.
 * - 풀 프레임(F0 7F <장치> 01 01 hh mm ss ff F7): 위치를 옮길 때 DAW가 한 번에 보낸다.
 * 시(hh) 바이트의 위 2비트가 fps 코드다. 0=24, 1=25, 2=29.97, 3=30.
 */
import { frameBase } from './timecode';
import type { TcFps } from './types';

export interface MtcFrame {
  sec: number;
  fps: TcFps;
}

const RATE: TcFps[] = [24, 25, 29.97, 30];

function toSec(hh: number, mm: number, ss: number, ff: number, fps: TcFps): number {
  return hh * 3600 + mm * 60 + ss + ff / frameBase(fps);
}

export class MtcDecoder {
  private pieces = new Array<number>(8).fill(0);
  private seen = 0;
  private lastPiece = -1;

  /** MIDI 메시지 한 개를 넣는다. 시각이 완성되면 돌려준다. */
  feed(data: ArrayLike<number>): MtcFrame | null {
    const status = data[0];
    if (status === 0xf1 && data.length >= 2) return this.quarter(data[1]!);
    if (status === 0xf0) return this.fullFrame(data);
    return null;
  }

  reset(): void {
    this.pieces.fill(0);
    this.seen = 0;
    this.lastPiece = -1;
  }

  private quarter(byte: number): MtcFrame | null {
    const piece = (byte >> 4) & 0x7;
    const value = byte & 0xf;
    // 조각 순서가 끊기면(0부터 다시가 아니면) 처음부터 모은다
    if (piece !== 0 && piece !== this.lastPiece + 1) {
      this.seen = 0;
    }
    if (piece === 0) this.seen = 0;
    this.pieces[piece] = value;
    this.seen |= 1 << piece;
    this.lastPiece = piece;
    if (piece !== 7 || this.seen !== 0xff) return null;

    const p = this.pieces;
    const ff = p[0]! | ((p[1]! & 0x1) << 4);
    const ss = p[2]! | ((p[3]! & 0x3) << 4);
    const mm = p[4]! | ((p[5]! & 0x3) << 4);
    const hh = p[6]! | ((p[7]! & 0x1) << 4);
    const fps = RATE[(p[7]! >> 1) & 0x3]!;
    const sec = toSec(hh, mm, ss, ff, fps) + 2 / frameBase(fps);
    return { sec, fps };
  }

  private fullFrame(d: ArrayLike<number>): MtcFrame | null {
    if (d.length < 10) return null;
    if (d[1] !== 0x7f || d[3] !== 0x01 || d[4] !== 0x01) return null;
    const hr = d[5]!;
    const fps = RATE[(hr >> 5) & 0x3]!;
    this.reset();
    return { sec: toSec(hr & 0x1f, d[6]!, d[7]!, d[8]!, fps), fps };
  }
}

/** 테스트·시뮬레이터용: 시각 하나를 쿼터 프레임 8개로 만든다 */
export function encodeQuarterFrames(
  hh: number,
  mm: number,
  ss: number,
  ff: number,
  fps: TcFps,
): number[][] {
  const rate = RATE.indexOf(fps);
  const vals = [
    ff & 0xf,
    (ff >> 4) & 0x1,
    ss & 0xf,
    (ss >> 4) & 0x3,
    mm & 0xf,
    (mm >> 4) & 0x3,
    hh & 0xf,
    ((hh >> 4) & 0x1) | (rate << 1),
  ];
  return vals.map((v, i) => [0xf1, (i << 4) | v]);
}
