/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 *
 * DAW 구간 마커 가져오기 → 타임코드 큐시트 뼈대.
 *
 * 받을 수 있는 파일
 * - REAPER 「Region/Marker Manager → Export」 CSV (#, Name, Start, End, Length …)
 * - 일반 CSV: "이름,시각" 또는 "시각,이름" (머리줄 있어도 되고 없어도 됨)
 * - 표준 MIDI 파일(.mid): 마커(FF 06)·큐 포인트(FF 07). 없으면 텍스트(FF 01).
 *   Ableton은 로케이터를 바로 내보내지 못하므로 MIDI(마커 트랙)나 CSV로 옮겨 온다.
 *
 * 시각 글자 형식
 * - 초 숫자: 12.5
 * - 분:초.밀리초: 0:12.500 / 시:분:초.밀리초: 1:02:03.250 (소수 3자리 = 밀리초)
 * - 타임코드: 00:01:02.15 또는 00:01:02:15 (소수 2자리·네 칸 = 프레임)
 * - 마디.박.백분율: 5.1.00 (BPM·박자 필요, 기본 120BPM 4/4)
 */
import { makeCue } from './show';
import { frameBase, snapToFrame } from './timecode';
import type { TcCue, TcFps } from './types';

export interface DawMarker {
  name: string;
  timeSec: number;
}

export interface MarkerImportOptions {
  fps: TcFps;
  bpm?: number;
  beatsPerBar?: number;
}

export type MarkerImportResult =
  | { ok: true; markers: DawMarker[]; format: 'reaper-csv' | 'csv' | 'midi' }
  | { ok: false; error: string };

/** DAW 시각 글자 하나 → 초. 못 읽으면 null */
export function parseDawTime(text: string, opts: MarkerImportOptions): number | null {
  const raw = text.trim().replace(/^"|"$/g, '');
  if (!raw) return null;

  const bbt = /^(\d+)\.(\d+)\.(\d+)$/.exec(raw);
  if (bbt) {
    const bpm = opts.bpm && opts.bpm > 0 ? opts.bpm : 120;
    const bpb = opts.beatsPerBar && opts.beatsPerBar > 0 ? opts.beatsPerBar : 4;
    const beats = (Number(bbt[1]) - 1) * bpb + (Number(bbt[2]) - 1) + Number(bbt[3]) / 100;
    return Math.max(0, (beats * 60) / bpm);
  }

  if (/^\d+(\.\d+)?$/.test(raw)) return Number(raw);

  const parts = raw.split(':');
  if (parts.length < 2 || parts.length > 4) return null;
  if (parts.length === 4) {
    const [h, m, s, f] = parts.map(Number);
    if ([h, m, s, f].some((n) => !Number.isFinite(n))) return null;
    return h! * 3600 + m! * 60 + s! + f! / frameBase(opts.fps);
  }
  const lastRaw = parts[parts.length - 1]!;
  const frac = /^(\d+)[.;](\d+)$/.exec(lastRaw);
  const head = parts.slice(0, -1).map(Number);
  if (head.some((n) => !Number.isFinite(n))) return null;
  const headSec =
    head.length === 2 ? head[0]! * 3600 + head[1]! * 60 : head[0]! * 60;
  if (!frac) {
    const s = Number(lastRaw);
    return Number.isFinite(s) ? headSec + s : null;
  }
  const whole = Number(frac[1]);
  const fracText = frac[2]!;
  // 시:분:초 뒤 소수 2자리는 프레임(HH:MM:SS.FF), 그 밖은 소수 초
  if (parts.length === 3 && fracText.length === 2) {
    return headSec + whole + Number(fracText) / frameBase(opts.fps);
  }
  return headSec + Number(`${whole}.${fracText}`);
}

function splitCsvLine(line: string, delim: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else quoted = !quoted;
    } else if (ch === delim && !quoted) {
      out.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

export function parseMarkerCsv(text: string, opts: MarkerImportOptions): MarkerImportResult {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim());
  if (lines.length === 0) return { ok: false, error: '빈 파일입니다.' };
  const first = lines[0]!;
  const delim = first.includes('\t') ? '\t' : first.split(';').length > first.split(',').length ? ';' : ',';
  const head = splitCsvLine(first, delim).map((h) => h.toLowerCase());
  const nameCol = head.findIndex((h) => /^(name|이름|marker|label)$/.test(h));
  const timeCol = head.findIndex((h) => /^(start|position|time|pos|시작|시각)$/.test(h));
  const hasHeader = nameCol >= 0 && timeCol >= 0;
  const isReaper = hasHeader && head[0] === '#';

  const markers: DawMarker[] = [];
  const rows = hasHeader ? lines.slice(1) : lines;
  for (const line of rows) {
    const cols = splitCsvLine(line, delim);
    let name: string | undefined;
    let sec: number | null = null;
    if (hasHeader) {
      name = cols[nameCol];
      sec = parseDawTime(cols[timeCol] ?? '', opts);
    } else {
      const a = parseDawTime(cols[0] ?? '', opts);
      if (a !== null) {
        sec = a;
        name = cols[1];
      } else {
        name = cols[0];
        sec = parseDawTime(cols[1] ?? '', opts);
      }
    }
    if (sec === null) continue;
    markers.push({ name: (name ?? '').trim() || `CUE ${markers.length + 1}`, timeSec: sec });
  }
  if (markers.length === 0) {
    return { ok: false, error: '시각을 읽을 수 있는 마커가 없습니다.' };
  }
  markers.sort((a, b) => a.timeSec - b.timeSec);
  return { ok: true, markers, format: isReaper ? 'reaper-csv' : 'csv' };
}

/** 가변 길이 숫자(VLQ) */
function readVlq(d: Uint8Array, pos: number): [number, number] {
  let value = 0;
  for (let i = 0; i < 4; i++) {
    const b = d[pos++];
    if (b === undefined) throw new Error('MIDI 파일이 중간에 끝났습니다.');
    value = (value << 7) | (b & 0x7f);
    if ((b & 0x80) === 0) break;
  }
  return [value, pos];
}

function decodeText(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return Array.from(bytes, (b) => String.fromCharCode(b)).join('');
  }
}

/** 표준 MIDI 파일에서 마커를 읽는다 */
export function parseMidiMarkers(bytes: Uint8Array): MarkerImportResult {
  const d = bytes;
  const tag = (p: number) => String.fromCharCode(d[p]!, d[p + 1]!, d[p + 2]!, d[p + 3]!);
  const u32 = (p: number) => ((d[p]! << 24) | (d[p + 1]! << 16) | (d[p + 2]! << 8) | d[p + 3]!) >>> 0;
  const u16 = (p: number) => (d[p]! << 8) | d[p + 1]!;
  if (d.length < 14 || tag(0) !== 'MThd') return { ok: false, error: 'MIDI 파일이 아닙니다.' };

  const headerLen = u32(4);
  const ntrks = u16(10);
  const division = u16(12);
  let pos = 8 + headerLen;

  const tempos: Array<{ tick: number; usPerQ: number }> = [];
  const marks: Array<{ tick: number; text: string; type: number }> = [];

  try {
    for (let t = 0; t < ntrks && pos + 8 <= d.length; t++) {
      if (tag(pos) !== 'MTrk') break;
      const len = u32(pos + 4);
      let p = pos + 8;
      const end = Math.min(d.length, p + len);
      let tick = 0;
      let running = 0;
      while (p < end) {
        const [delta, np] = readVlq(d, p);
        p = np;
        tick += delta;
        let status = d[p]!;
        if (status === 0xff) {
          const type = d[p + 1]!;
          const [mlen, mp] = readVlq(d, p + 2);
          const data = d.subarray(mp, mp + mlen);
          if (type === 0x51 && mlen === 3) {
            tempos.push({ tick, usPerQ: (data[0]! << 16) | (data[1]! << 8) | data[2]! });
          } else if (type === 0x06 || type === 0x07 || type === 0x01) {
            marks.push({ tick, text: decodeText(data), type });
          }
          p = mp + mlen;
          if (type === 0x2f) break;
        } else if (status === 0xf0 || status === 0xf7) {
          const [slen, sp] = readVlq(d, p + 1);
          p = sp + slen;
        } else {
          if (status < 0x80) {
            status = running;
          } else {
            running = status;
            p++;
          }
          const hi = status & 0xf0;
          p += hi === 0xc0 || hi === 0xd0 ? 1 : 2;
        }
      }
      pos += 8 + len;
    }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'MIDI 파일을 읽지 못했습니다.' };
  }

  const markerMeta = marks.filter((m) => m.type === 0x06 || m.type === 0x07);
  const chosen = markerMeta.length > 0 ? markerMeta : marks;
  if (chosen.length === 0) return { ok: false, error: 'MIDI 파일에 마커가 없습니다.' };

  const tickToSec = makeTickToSec(division, tempos);
  const markers = chosen
    .map((m) => ({ name: m.text.trim() || 'CUE', timeSec: tickToSec(m.tick) }))
    .sort((a, b) => a.timeSec - b.timeSec);
  return { ok: true, markers, format: 'midi' };
}

function makeTickToSec(
  division: number,
  tempos: Array<{ tick: number; usPerQ: number }>,
): (tick: number) => number {
  if (division & 0x8000) {
    const fps = 256 - ((division >> 8) & 0xff);
    const tpf = division & 0xff;
    return (tick) => tick / (fps * tpf);
  }
  const ppq = division || 480;
  const map = [...tempos].sort((a, b) => a.tick - b.tick);
  return (tick) => {
    let sec = 0;
    let lastTick = 0;
    let us = 500_000;
    for (const tm of map) {
      if (tm.tick >= tick) break;
      sec += ((tm.tick - lastTick) / ppq) * (us / 1e6);
      lastTick = tm.tick;
      us = tm.usPerQ;
    }
    return sec + ((tick - lastTick) / ppq) * (us / 1e6);
  };
}

/** 파일 이름·내용을 보고 알맞은 해석기를 고른다 */
export function importMarkers(
  fileName: string,
  data: Uint8Array,
  opts: MarkerImportOptions,
): MarkerImportResult {
  const isMidi = /\.(mid|midi|smf)$/i.test(fileName) || (data[0] === 0x4d && data[1] === 0x54 && data[2] === 0x68 && data[3] === 0x64);
  if (isMidi) return parseMidiMarkers(data);
  return parseMarkerCsv(new TextDecoder('utf-8').decode(data), opts);
}

/**
 * 마커 → 큐 뼈대. 이름 앞머리(INTRO·DRUM·FILL·HIT·BREAKDOWN…)로 룩·패턴·페이드를 정하고,
 * 모두 Time 트리거로 만든다. 시각은 프레임 경계에 맞춘다.
 */
export function markersToCues(markers: DawMarker[], fps: TcFps): TcCue[] {
  return markers.map((m) => makeCue(m.name, snapToFrame(m.timeSec, fps), { trigger: 'time' }));
}
