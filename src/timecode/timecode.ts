/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 *
 * 타임코드 글자(HH:MM:SS.FF) ↔ 초 변환.
 * FF는 프레임 번호다. 30fps면 00~29.
 */
import type { TcFps } from './types';

/** 프레임을 셀 때 쓰는 정수 fps. 29.97은 30으로 센다. */
export function frameBase(fps: TcFps): number {
  return fps === 29.97 ? 30 : fps;
}

/** 초 → "HH:MM:SS.FF" */
export function formatTimecode(sec: number, fps: TcFps): string {
  const base = frameBase(fps);
  const safe = Number.isFinite(sec) && sec > 0 ? sec : 0;
  const totalFrames = Math.floor(safe * base + 1e-6);
  const ff = totalFrames % base;
  const totalSec = Math.floor(totalFrames / base);
  const ss = totalSec % 60;
  const mm = Math.floor(totalSec / 60) % 60;
  const hh = Math.floor(totalSec / 3600);
  const two = (n: number) => n.toString().padStart(2, '0');
  return `${two(hh)}:${two(mm)}:${two(ss)}.${two(ff)}`;
}

/**
 * "HH:MM:SS.FF" (또는 HH:MM:SS:FF, HH:MM:SS;FF) → 초.
 * "MM:SS.FF"·"SS.FF"처럼 앞자리를 줄여도 된다. 틀린 글자면 null.
 */
export function parseTimecode(text: string, fps: TcFps): number | null {
  const raw = text.trim();
  if (!raw) return null;
  const m = /^(?:(?:(\d{1,2}):)?(\d{1,2}):)?(\d{1,2})[.:;](\d{1,2})$/.exec(raw);
  if (!m) return null;
  const hh = Number(m[1] ?? 0);
  const mm = Number(m[2] ?? 0);
  const ss = Number(m[3]);
  const ff = Number(m[4]);
  const base = frameBase(fps);
  if (mm > 59 || ss > 59 || ff >= base) return null;
  return hh * 3600 + mm * 60 + ss + ff / base;
}

/** 초를 프레임 경계에 맞춘다 (편집기에서 끌어 옮길 때) */
export function snapToFrame(sec: number, fps: TcFps): number {
  const base = frameBase(fps);
  return Math.max(0, Math.round(sec * base) / base);
}

/** 시·분·초·프레임 숫자 → 초 */
export function hmsfToSec(
  hh: number,
  mm: number,
  ss: number,
  ff: number,
  fps: TcFps,
): number {
  return hh * 3600 + mm * 60 + ss + ff / frameBase(fps);
}
