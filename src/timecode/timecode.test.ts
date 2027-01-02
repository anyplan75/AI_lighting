import { describe, expect, it } from 'vitest';
import { formatTimecode, parseTimecode, snapToFrame } from './timecode';
import { addTcCue, createEmptyTcShow, makeCue, normalizeTcShow, parseTcShow, serializeTcShow, updateTcCue } from './show';
import {
  clearExternal,
  createTcClock,
  feedExternal,
  locateClock,
  parseOscTimecodeArgs,
  playClock,
  readClock,
  stopClock,
} from './clock';
import { MtcDecoder, encodeQuarterFrames } from './mtc';
import { applyPattern, orderPatternFixtures, patternGain } from './patterns';
import { importMarkers, markersToCues, parseDawTime, parseMarkerCsv, parseMidiMarkers } from './markerImport';
import {
  audioWeightAt,
  createTcPlayback,
  goTcPlayback,
  sampleTcPlayback,
  stepTcPlayback,
  type TcPlayback,
} from './engine';
import { DEFAULT_TC_PATTERN, DEFAULT_TC_SETTINGS, type TcCue, type TcShowState } from './types';
import type { ChannelValue, FixtureDef } from '../engine/types';
import type { PatchFixture } from '../patch/types';

describe('HH:MM:SS.FF 변환', () => {
  it('초를 타임코드로, 타임코드를 초로 바꾼다', () => {
    expect(formatTimecode(3723.5, 30)).toBe('01:02:03.15');
    expect(formatTimecode(0, 25)).toBe('00:00:00.00');
    expect(parseTimecode('01:02:03.15', 30)).toBeCloseTo(3723.5, 6);
    expect(parseTimecode('00:00:10:12', 24)).toBeCloseTo(10.5, 6);
    expect(parseTimecode('02:05.10', 25)).toBeCloseTo(125.4, 6);
  });

  it('범위를 넘는 프레임·틀린 글자는 null', () => {
    expect(parseTimecode('00:00:01.30', 30)).toBeNull();
    expect(parseTimecode('abc', 30)).toBeNull();
    expect(parseTimecode('00:61:00.00', 30)).toBeNull();
  });

  it('프레임 경계에 맞춘다', () => {
    expect(snapToFrame(1.01, 25)).toBeCloseTo(1.0, 6);
    expect(snapToFrame(1.03, 25)).toBeCloseTo(1.04, 6);
  });
});

describe('쇼 자료 구조', () => {
  it('큐 이름으로 기본 룩·패턴을 정하고 시각 순으로 정렬한다', () => {
    let show = createEmptyTcShow();
    show = addTcCue(show, makeCue('DRUM', 20));
    show = addTcCue(show, makeCue('INTRO', 0));
    expect(show.cues.map((c) => c.name)).toEqual(['INTRO', 'DRUM']);
    expect(show.cues[1]!.pattern.kind).toBe('oddEven');
    show = updateTcCue(show, show.cues[0]!.id, { timeSec: 30, fadeSec: -2 });
    expect(show.cues.map((c) => c.name)).toEqual(['DRUM', 'INTRO']);
    expect(show.cues[1]!.fadeSec).toBe(0);
  });

  it('JSON 저장·읽기와 잘못된 값 보정', () => {
    const show = addTcCue(createEmptyTcShow(), makeCue('HIT', 5, { trigger: 'go' }));
    const back = parseTcShow(serializeTcShow(show));
    expect(back.cues[0]!.trigger).toBe('go');
    const fixed = normalizeTcShow({ version: 1, cues: [{ name: 'X', lookId: 'nope', trigger: 'bad' } as never] } as never);
    expect(fixed.cues[0]!.lookId).toBe('house');
    expect(fixed.cues[0]!.trigger).toBe('time');
    expect(() => parseTcShow('{"version":2}')).toThrow();
  });
});

describe('타임코드 시계와 끊김 대비', () => {
  const base = { ...DEFAULT_TC_SETTINGS };

  it('INTERNAL 시계는 재생·정지·위치 이동을 한다', () => {
    let c = createTcClock();
    c = playClock(c, 1000);
    expect(readClock(c, base, 3000)).toMatchObject({ sec: 2, status: 'internal' });
    c = stopClock(c, 3000);
    expect(readClock(c, base, 9000)).toMatchObject({ sec: 2, status: 'stopped' });
    c = locateClock(c, 60, 9000);
    expect(readClock(c, base, 9000).sec).toBe(60);
  });

  it('외부 신호가 끊기면 Hold는 멈추고 새 큐를 막는다', () => {
    const s = { ...base, source: 'mtc' as const, lossAction: 'hold' as const, lossTimeoutMs: 500 };
    let c = feedExternal(createTcClock(), 10, 1000);
    expect(readClock(c, s, 1020)).toMatchObject({ status: 'locked', freeze: false });
    expect(readClock(c, s, 1020).sec).toBeCloseTo(10.02, 3);
    // 2프레임(30fps≈66ms)보다 멀리 짐작하지 않는다
    expect(readClock(c, s, 1400).sec).toBeCloseTo(10 + 2 / 30, 3);
    expect(readClock(c, s, 1600)).toMatchObject({ sec: 10, status: 'lostHold', freeze: true });
    c = feedExternal(c, 11, 2000);
    expect(readClock(c, s, 2000)).toMatchObject({ sec: 11, status: 'locked' });
    expect(readClock(clearExternal(c), s, 2000).status).toBe('stopped');
  });

  it('외부 신호가 끊기면 INTERNAL 인계는 마지막 시각부터 이어 센다', () => {
    const s = { ...base, source: 'osc' as const, lossAction: 'internal' as const, lossTimeoutMs: 500 };
    const c = feedExternal(createTcClock(), 10, 1000);
    expect(readClock(c, s, 3000)).toMatchObject({ sec: 12, status: 'lostInternal', freeze: false });
  });

  it('OSC 타임코드 인자를 읽는다', () => {
    expect(parseOscTimecodeArgs(['00:00:02.15'], 30)).toBeCloseTo(2.5, 6);
    expect(parseOscTimecodeArgs([12.25], 30)).toBe(12.25);
    expect(parseOscTimecodeArgs([0, 1, 0, 12], 24)).toBeCloseTo(60.5, 6);
    expect(parseOscTimecodeArgs(['x'], 30)).toBeNull();
  });
});

describe('MTC 해석', () => {
  it('쿼터 프레임 8개가 모이면 2프레임을 더한 시각을 낸다', () => {
    const dec = new MtcDecoder();
    const msgs = encodeQuarterFrames(1, 2, 3, 4, 25);
    let out = null;
    for (const m of msgs) out = dec.feed(m) ?? out;
    expect(out?.fps).toBe(25);
    expect(out!.sec).toBeCloseTo(3723 + 6 / 25, 6);
  });

  it('조각 순서가 끊기면 버리고, 풀 프레임은 바로 읽는다', () => {
    const dec = new MtcDecoder();
    const msgs = encodeQuarterFrames(0, 0, 10, 0, 30);
    expect([msgs[0]!, msgs[1]!, msgs[5]!, msgs[6]!, msgs[7]!].map((m) => dec.feed(m)).some(Boolean)).toBe(false);
    const full = dec.feed([0xf0, 0x7f, 0x7f, 0x01, 0x01, (3 << 5) | 0, 1, 0, 15, 0xf7]);
    expect(full).toEqual({ sec: 60.5, fps: 30 });
  });
});

const FX: FixtureDef[] = [0, 1, 2, 3].map((i) => ({
  id: `f${i}`,
  name: `F${i}`,
  universe: 1,
  address: 1 + i * 4,
  channels: [
    { offset: 0, kind: 'dimmer', label: 'Dim' },
    { offset: 1, kind: 'color', label: 'R' },
  ],
}));
const PATCH = [3, 0, 2, 1].map((x, i) => ({
  id: `f${i}`,
  name: `F${i}`,
  universe: 1,
  address: 1,
  channels: [],
  position: { x, y: 0 },
  group: i < 2 ? 'front' : 'back',
})) as unknown as PatchFixture[];

describe('패턴·오프셋 엔진', () => {
  it('무대 왼쪽→오른쪽 순서로 세우고 그룹을 거른다', () => {
    expect(orderPatternFixtures(FX, PATCH, 'all')).toEqual(['f1', 'f3', 'f2', 'f0']);
    expect(orderPatternFixtures(FX, PATCH, 'front')).toEqual(['f1', 'f0']);
  });

  it('홀짝은 번갈아, 대칭은 좌우가 같게, 웨이브는 위상만큼 늦게', () => {
    const p = { ...DEFAULT_TC_PATTERN, depth: 1, rateHz: 1, phaseDeg: 90 };
    expect([0, 1, 2, 3].map((i) => patternGain({ ...p, kind: 'oddEven' }, i, 4, 0))).toEqual([1, 0, 1, 0]);
    expect([0, 1, 2, 3].map((i) => patternGain({ ...p, kind: 'oddEven' }, i, 4, 0.5))).toEqual([0, 1, 0, 1]);
    const sym = [0, 1, 2, 3, 4].map((i) => patternGain({ ...p, kind: 'symmetry' }, i, 5, 0.3));
    expect(sym[0]).toBeCloseTo(sym[4]!, 9);
    expect(sym[1]).toBeCloseTo(sym[3]!, 9);
    expect(patternGain({ ...p, kind: 'wave' }, 1, 4, 0.25)).toBeCloseTo(1, 9);
    expect(patternGain({ ...p, kind: 'chase' }, 2, 4, 0.5)).toBe(1);
    expect(patternGain({ ...p, kind: 'chase' }, 1, 4, 0.5)).toBe(0);
  });

  it('Dimmer에만 곱하고 색은 그대로 둔다', () => {
    const vals: ChannelValue[] = [
      { fixtureId: 'f0', channel: 0, kind: 'dimmer', value: 200 },
      { fixtureId: 'f0', channel: 1, kind: 'color', value: 200 },
    ];
    const out = applyPattern(vals, { ...DEFAULT_TC_PATTERN, kind: 'oddEven', depth: 1 }, ['x', 'f0'], 0);
    expect(out[0]!.value).toBe(0);
    expect(out[1]!.value).toBe(200);
  });
});

describe('DAW 마커 가져오기', () => {
  const opts = { fps: 30 as const, bpm: 120, beatsPerBar: 4 };

  it('시각 글자 여러 형식을 읽는다', () => {
    expect(parseDawTime('12.5', opts)).toBe(12.5);
    expect(parseDawTime('0:12.500', opts)).toBeCloseTo(12.5, 6);
    expect(parseDawTime('1:00:02.250', opts)).toBeCloseTo(3602.25, 6);
    expect(parseDawTime('00:00:02.15', opts)).toBeCloseTo(2.5, 6);
    expect(parseDawTime('00:00:02:15', opts)).toBeCloseTo(2.5, 6);
    expect(parseDawTime('5.1.00', opts)).toBeCloseTo(8, 6);
  });

  it('REAPER 마커 CSV로 큐 뼈대를 만든다', () => {
    const csv = '#,Name,Start,End,Length\nM1,INTRO,0:00.000,,\nR1,DRUM,0:16.000,0:32.000,0:16.000\nM2,"HIT, big",0:31.500,,\n';
    const r = parseMarkerCsv(csv, opts);
    expect(r.ok && r.format).toBe('reaper-csv');
    if (!r.ok) return;
    expect(r.markers.map((m) => m.name)).toEqual(['INTRO', 'DRUM', 'HIT, big']);
    const cues = markersToCues(r.markers, 30);
    expect(cues.map((c) => c.trigger)).toEqual(['time', 'time', 'time']);
    expect(cues[1]!.pattern.kind).toBe('oddEven');
    expect(cues[2]!.lookId).toBe('house');
  });

  it('머리줄 없는 CSV(시각,이름)도 읽는다', () => {
    const r = parseMarkerCsv('00:00:10.00;BREAKDOWN\n00:00:05.00;FILL', opts);
    expect(r.ok && r.markers.map((m) => m.name)).toEqual(['FILL', 'BREAKDOWN']);
  });

  it('MIDI 마커(FF 06)를 템포 맵으로 초로 바꾼다', () => {
    const vlq = (n: number) => (n < 128 ? [n] : [0x80 | (n >> 7), n & 0x7f]);
    const text = (s: string) => Array.from(new TextEncoder().encode(s));
    const ev = [
      ...[0, 0xff, 0x51, 3, 0x07, 0xa1, 0x20], // 120BPM
      ...[0, 0xff, 0x06, 5, ...text('INTRO')],
      ...vlq(960), 0x90, 60, 100, // 노트(무시)
      ...[0, 0xff, 0x51, 3, 0x0f, 0x42, 0x40], // 60BPM
      ...vlq(480), 0xff, 0x06, 4, ...text('DRUM'),
      ...[0, 0xff, 0x2f, 0],
    ];
    const header = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0x01, 0xe0];
    const trk = [0x4d, 0x54, 0x72, 0x6b, 0, 0, (ev.length >> 8) & 0xff, ev.length & 0xff, ...ev];
    const file = new Uint8Array([...header, ...trk]);
    const r = parseMidiMarkers(file);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.markers).toEqual([
      { name: 'INTRO', timeSec: 0 },
      { name: 'DRUM', timeSec: 2 },
    ]);
    expect(importMarkers('song.mid', file, opts).ok).toBe(true);
    expect(parseMidiMarkers(new Uint8Array([1, 2, 3])).ok).toBe(false);
  });
});

function showWith(cues: Array<Partial<TcCue> & { name: string; timeSec: number }>): TcShowState {
  return {
    ...createEmptyTcShow(),
    cues: cues.map((c, i) => ({
      ...makeCue(c.name, c.timeSec),
      fadeSec: 0,
      delaySec: 0,
      durationSec: 0,
      ...c,
      id: `c${i}`,
    })),
  };
}

const NOTHING = { values: [] as ChannelValue[], audioWeight: 1 };
function dimOf(cue: TcCue): ChannelValue[] {
  return [{ fixtureId: 'f', channel: 0, kind: 'dimmer', value: Math.round(cue.level * 200) }];
}
function step(show: TcShowState, pb: TcPlayback, tcSec: number, nowMs: number, freeze = false) {
  return stepTcPlayback(show, pb, { tcSec, nowMs, freeze, current: NOTHING });
}

describe('타임코드 진행 엔진', () => {
  it('Time 큐는 타임코드가 그 시각을 지날 때 발동한다', () => {
    const show = showWith([
      { name: 'INTRO', timeSec: 0 },
      { name: 'DRUM', timeSec: 10 },
      { name: 'HIT', timeSec: 10.5 },
    ]);
    let r = step(show, createTcPlayback(), 0, 0);
    expect(r.fired).toEqual([0]);
    r = step(show, r.pb, 9.9, 100);
    expect(r.fired).toEqual([]);
    r = step(show, r.pb, 10.6, 200);
    expect(r.fired).toEqual([2]); // 한 번에 둘을 지나면 마지막 큐만
  });

  it('되감기·건너뛰기는 그 시각의 큐로 바로 맞춘다(페이드 없음)', () => {
    const show = showWith([
      { name: 'INTRO', timeSec: 0, fadeSec: 5 },
      { name: 'DRUM', timeSec: 30, fadeSec: 5 },
    ]);
    let r = step(show, createTcPlayback(), 0, 0);
    r = step(show, r.pb, 40, 100);
    expect(r.pb.activeIndex).toBe(1);
    expect(r.pb.snap).toBe(true);
    r = step(show, r.pb, 2, 200);
    expect(r.pb.activeIndex).toBe(0);
  });

  it('Delay 뒤에 Fade가 시작되고 Fade가 끝나면 큐 값이 된다', () => {
    const show = showWith([
      { name: 'A', timeSec: 0, level: 0 },
      { name: 'B', timeSec: 1, level: 1, delaySec: 1, fadeSec: 2 },
    ]);
    let r = step(show, createTcPlayback(), 0, 0);
    r = step(show, r.pb, 0.9, 900);
    const from = sampleTcPlayback(show, r.pb, 0, dimOf)!;
    r = stepTcPlayback(show, r.pb, { tcSec: 1.01, nowMs: 1000, freeze: false, current: { values: from, audioWeight: 0 } });
    expect(r.fired).toEqual([1]);
    expect(sampleTcPlayback(show, r.pb, 1500, dimOf)![0]!.value).toBe(0); // Delay 중
    expect(sampleTcPlayback(show, r.pb, 3000, dimOf)![0]!.value).toBe(100); // Fade 절반
    expect(sampleTcPlayback(show, r.pb, 4000, dimOf)![0]!.value).toBe(200);
  });

  it('Follow는 앞 큐의 Delay+Fade+Duration이 끝나면 이어서 발동한다', () => {
    const show = showWith([
      { name: 'HIT', timeSec: 0, fadeSec: 0.5, durationSec: 1 },
      { name: 'BREAKDOWN', timeSec: 0, trigger: 'follow' },
      { name: 'OUTRO', timeSec: 0, trigger: 'follow', delaySec: 1 },
    ]);
    let r = step(show, createTcPlayback(), 0, 0);
    expect(r.pb.activeIndex).toBe(0);
    // 처음 발동은 위치 맞춤(snap)이라 Duration만 센다
    r = step(show, r.pb, 0, 999);
    expect(r.fired).toEqual([]);
    r = step(show, r.pb, 0, 1000);
    expect(r.fired).toEqual([1, 2]);
    expect(r.pb.firedAtMs).toBe(1000);
  });

  it('GO는 트리거와 상관없이 다음 큐를 바로 낸다', () => {
    const show = showWith([
      { name: 'INTRO', timeSec: 0 },
      { name: 'FILL', timeSec: 50, trigger: 'go' },
    ]);
    const r0 = step(show, createTcPlayback(), 0, 0);
    expect(step(show, r0.pb, 60, 10).fired).toEqual([]); // Go 큐는 시각이 지나도 나가지 않는다
    const go = goTcPlayback(show, r0.pb, 20, NOTHING);
    expect(go.fired).toEqual([1]);
    expect(goTcPlayback(show, go.pb, 30, NOTHING).fired).toEqual([]);
  });

  it('끊김 Hold(freeze)면 새 큐를 내지 않는다', () => {
    const show = showWith([
      { name: 'INTRO', timeSec: 0 },
      { name: 'DRUM', timeSec: 0.5 },
    ]);
    const r0 = step(show, createTcPlayback(), 0, 0);
    const held = step(show, r0.pb, 0.6, 100, true);
    expect(held.fired).toEqual([]);
    expect(held.pb.activeIndex).toBe(0);
  });

  it('큐 모드 전환(timecode↔audio)은 페이드에 맞춰 음향 비율을 바꾼다', () => {
    const show = showWith([
      { name: 'DRUM', timeSec: 0, mode: 'audio' },
      { name: 'HIT', timeSec: 0.5, mode: 'timecode', fadeSec: 1 },
    ]);
    let r = step(show, createTcPlayback(), 0, 0);
    expect(audioWeightAt(show, r.pb, 0)).toBe(1);
    r = stepTcPlayback(show, r.pb, { tcSec: 0.6, nowMs: 1000, freeze: false, current: { values: [], audioWeight: 1 } });
    expect(audioWeightAt(show, r.pb, 1500)).toBeCloseTo(0.5, 6);
    expect(audioWeightAt(show, r.pb, 2500)).toBe(0);
  });
});
