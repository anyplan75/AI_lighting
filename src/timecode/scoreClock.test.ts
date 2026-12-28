/**
 * 스코어 시계: 멈춤·이동·반복·끊김에서 큐와 패턴이 약속대로 움직이는지 봅니다.
 * 허브 시각은 변수 하나로 대신하고, 스토어를 통해 실제 화면 값까지 확인합니다.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildFixedLookValues } from '../cues/fixedLooks';
import { useSessionStore } from '../engine/sessionStore';
import type { SongMap, SongState } from '../smartCue/messages';
import { SongSync } from '../smartCue/songSync';
import { resetTcRuntime, setTcRole, tcAttachScore, tcPatternSec } from './liveRuntime';
import { ScoreClock, beatPatternSec } from './scoreClock';
import { createEmptyTcShow, makeCue, normalizeTcShow } from './show';
import type { TcCue } from './types';

const T0 = new Date('2026-12-28T12:00:00+09:00').getTime();
const FRAME_MS = 25;

function map(over: Partial<SongMap> = {}): SongMap {
  return {
    type: 'SONG_MAP',
    songId: 'song-a',
    mapVersion: 1,
    title: '시험 곡',
    durationSec: 20,
    bpm: 120,
    beats: Array.from({ length: 40 }, (_, i) => ({ timeSec: i / 2, position: (i % 4) + 1 })),
    meters: [],
    sections: [],
    ...over,
  };
}

function cue(id: string, timeSec: number, over: Partial<TcCue> = {}): TcCue {
  const made = makeCue(id, timeSec);
  return {
    ...made,
    id,
    lookId: 'warm',
    level: 1,
    delaySec: 0,
    fadeSec: 0,
    durationSec: 0,
    pattern: { ...made.pattern, kind: 'none' },
    ...over,
  };
}

let song: SongSync;
let clock: ScoreClock;

function state(playing: boolean, positionSec: number, over: Partial<SongState> = {}): void {
  song.receive({
    type: 'SONG_STATE',
    songId: 'song-a',
    mapVersion: 1,
    playing,
    hubTimeMs: Date.now(),
    positionSec,
    rate: 1,
    loop: null,
    bpm: 120,
    meter: { numerator: 4, denominator: 4 },
    bar: 1,
    beat: 1,
    ...over,
  });
}

function start(cues: TcCue[], scoreDelayMs = 0): void {
  const base = createEmptyTcShow();
  useSessionStore.getState().setTcShow({
    ...base,
    settings: { ...base.settings, enabled: true, source: 'score', scoreDelayMs },
    cues,
  });
}

const store = () => useSessionStore.getState();
function frame() {
  store().getOutput();
  store().publishTcStatus(true);
  return store().tcStatus;
}
/** 25ms마다 한 프레임씩 진행합니다 */
function run(ms: number) {
  for (let left = ms; left > 0; left -= FRAME_MS) {
    vi.advanceTimersByTime(FRAME_MS);
    frame();
  }
  return store().tcStatus;
}
const dimmer = () => {
  const id = store().fixtures[0]!.id;
  return store().getOutput().find((v) => v.fixtureId === id && v.kind === 'dimmer')!.value;
};
const lookDimmer = (look: 'warm' | 'cold') => {
  const { fixtures } = store();
  return buildFixedLookValues(look, fixtures).find(
    (v) => v.fixtureId === fixtures[0]!.id && v.kind === 'dimmer',
  )!.value;
};

describe('스코어 시계', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    vi.setSystemTime(T0);
    resetTcRuntime();
    setTcRole('live');
    song = new SongSync(() => Date.now());
    clock = new ScoreClock(song, () => Date.now());
    clock.connected = true;
    song.onNews = (news) => {
      if (news === 'moved') clock.noteMove();
    };
    tcAttachScore(clock);
  });

  afterEach(() => {
    store().setTcSettings({ enabled: false, source: 'internal' });
    song.clear();
    resetTcRuntime();
    vi.useRealTimers();
  });

  it('곡 소식이 오기 전에는 큐를 내지 않는다', () => {
    start([cue('a', 0)]);
    expect(run(200)).toMatchObject({ currentCueId: null, clockStatus: 'stopped' });
    expect(store().tcStatus.score).toEqual({ connected: true, title: null, halted: false });
  });

  it('곡의 시각에 큐를 내고, 다른 시계로 바꾸면 스코어 상태를 지운다', () => {
    start([cue('a', 0), cue('b', 1)]);
    song.receive(map());
    state(true, 0);
    expect(run(975)).toMatchObject({ currentCueId: 'a', clockStatus: 'locked' });
    expect(run(25).currentCueId).toBe('b');
    store().setTcSettings({ source: 'internal' });
    expect(frame()).toMatchObject({ score: null, clockStatus: 'stopped' });
  });

  it('장비 지연만큼 먼저 낸다', () => {
    start([cue('a', 0), cue('b', 1)], 100);
    song.receive(map());
    state(true, 0);
    expect(run(875).currentCueId).toBe('a');
    expect(run(25).currentCueId).toBe('b');
  });

  it('멈춘 동안 Follow를 미루고, 이어서 재생하면 남은 만큼 뒤에 낸다', () => {
    start([cue('a', 0, { durationSec: 1 }), cue('b', 0.1, { trigger: 'follow' })]);
    song.receive(map());
    state(true, 0);
    run(500);
    state(false, 0.5);
    expect(run(3000)).toMatchObject({ currentCueId: 'a', clockStatus: 'stopped' });
    state(true, 0.5);
    expect(run(400).currentCueId).toBe('a');
    expect(run(150).currentCueId).toBe('b');
  });

  it('멈춘 동안 GO로 낸 큐는 이어서 재생해도 그대로다', () => {
    start([cue('a', 0), cue('b', 10)]);
    song.receive(map());
    state(false, 0.5);
    run(100);
    store().tcCommand('go');
    expect(run(100).currentCueId).toBe('b');
    state(true, 0.5);
    expect(run(500).currentCueId).toBe('b');
  });

  it('옮기면 새 자리의 소리가 날 때 페이드 없이 바꾼다', () => {
    start([cue('a', 0), cue('b', 5, { lookId: 'cold', fadeSec: 2 })]);
    song.receive(map());
    state(true, 0);
    run(500);
    state(true, 6, { hubTimeMs: Date.now() + 80 });
    expect(run(75).currentCueId).toBe('a');
    expect(run(25).currentCueId).toBe('b');
    expect(dimmer()).toBe(lookDimmer('cold'));
    state(true, 1);
    expect(run(25).currentCueId).toBe('a');
  });

  it('옮긴 자리까지 끝났어야 할 Follow도 이어서 맞춘다', () => {
    start([cue('a', 0, { durationSec: 2 }), cue('b', 1, { trigger: 'follow' }), cue('c', 15)]);
    song.receive(map());
    state(false, 0);
    run(50);
    state(true, 6);
    expect(run(25).currentCueId).toBe('b');
  });

  it('첫 큐보다 앞으로 옮기면 원래 Mode 값으로 돌아간다', () => {
    start([cue('a', 5)]);
    song.receive(map());
    state(true, 6);
    expect(run(25).currentCueId).toBe('a');
    state(true, 1);
    expect(run(25).currentCueId).toBeNull();
  });

  it('반복하면 처음 큐를 페이드대로 다시 낸다', () => {
    start([cue('a', 2, { fadeSec: 1 }), cue('b', 3, { lookId: 'cold' })]);
    song.receive(map());
    state(true, 2, { loop: { startSec: 2, endSec: 4 } });
    expect(run(1500).currentCueId).toBe('b');
    expect(run(525).currentCueId).toBe('a');
    const [low, high] = [lookDimmer('warm'), lookDimmer('cold')].sort((x, y) => x - y);
    run(475);
    expect(dimmer()).toBeGreaterThanOrEqual(low!);
    expect(dimmer()).toBeLessThanOrEqual(high!);
    expect(run(525).currentCueId).toBe('b');
  });

  it('새 기준점이 몇 ms 뒤로 가도 큐를 두 번 내지 않는다', () => {
    start([cue('a', 0), cue('b', 1), cue('c', 1.05, { trigger: 'go' })]);
    song.receive(map());
    state(true, 0);
    run(1000);
    store().tcCommand('go');
    state(true, 0.99);
    expect(run(100).currentCueId).toBe('c');
  });

  it('박을 고치면 재생은 그대로 두고 패턴만 새 박을 따른다', () => {
    start([cue('a', 0)]);
    song.receive(map());
    state(true, 0);
    run(1000);
    const before = tcPatternSec(store().tcShow, 1, Date.now());
    song.receive(
      map({
        mapVersion: 2,
        bpm: 60,
        beats: Array.from({ length: 20 }, (_, i) => ({ timeSec: i, position: (i % 4) + 1 })),
      }),
    );
    state(true, 1, { mapVersion: 2, bpm: 60 });
    expect(frame()).toMatchObject({ currentCueId: 'a', clockStatus: 'locked' });
    expect(before).toBeCloseTo(1, 3);
    expect(tcPatternSec(store().tcShow, 1, Date.now())).toBeCloseTo(1, 3);
    run(500);
    expect(tcPatternSec(store().tcShow, 1, Date.now())).toBeCloseTo(1.5, 3);
  });

  it('소식이 끊겨도 곡 끝까지 이어 가고, 끝에서 멈춘다', () => {
    start([cue('a', 0), cue('b', 10), cue('c', 19)]);
    song.receive(map());
    state(true, 0);
    clock.connected = false;
    expect(run(5975).clockStatus).toBe('locked');
    expect(run(50).clockStatus).toBe('lostInternal');
    expect(run(4000).currentCueId).toBe('b');
    expect(run(11_000)).toMatchObject({ currentCueId: 'c', clockStatus: 'lostHold', tcSec: 20 });
  });

  it('손으로 멈추면 그 자리에 서고, 다시 따라가면 지금 자리의 큐로 맞춘다', () => {
    start([cue('a', 0), cue('b', 1)]);
    song.receive(map());
    state(true, 0);
    run(500);
    store().tcCommand('stop');
    const halted = run(2000);
    expect(halted).toMatchObject({ currentCueId: 'a', clockStatus: 'stopped' });
    expect(halted.tcSec).toBeCloseTo(0.5, 2);
    expect(halted.score?.halted).toBe(true);
    store().tcCommand('play');
    expect(run(25)).toMatchObject({ currentCueId: 'b', clockStatus: 'locked' });
  });

  it('다른 곡으로 바뀌면 그 곡의 자리로 맞춘다', () => {
    start([cue('a', 0), cue('b', 5)]);
    song.receive(map());
    state(true, 6);
    run(25);
    song.receive(map({ songId: 'song-b', title: '다음 곡' }));
    expect(frame().currentCueId).toBe('b');
    state(false, 0, { songId: 'song-b' });
    expect(run(25)).toMatchObject({ currentCueId: 'a', score: { title: '다음 곡' } });
  });
});

describe('박에 맞춘 패턴 시간', () => {
  it('가장 가까운 박 길이로 돌고, 바퀴의 처음이 박에 온다', () => {
    expect(beatPatternSec(1, 0, 120) * 1).toBeCloseTo(0, 4);
    expect(beatPatternSec(1, 2, 120) * 1).toBeCloseTo(1, 4);
    expect(beatPatternSec(1.1, 2, 120) * 1.1).toBeCloseTo(1, 4);
    expect(beatPatternSec(4, 1, 120) * 4).toBeCloseTo(2, 4);
  });

  it('첫 박 앞에서도 음수가 되지 않는다', () => {
    expect(beatPatternSec(1, -0.5, 120)).toBeCloseTo(0.75, 4);
  });
});

describe('스코어 설정', () => {
  it('기본 시계는 INTERNAL이고, 틀린 값은 기본값으로 되돌린다', () => {
    const { settings } = createEmptyTcShow();
    expect(settings).toMatchObject({ source: 'internal', hubAddress: '127.0.0.1:8080', scoreDelayMs: 0 });
    const read = (over: object) =>
      normalizeTcShow({ ...createEmptyTcShow(), settings: { ...settings, ...over } })!.settings;
    expect(read({ source: 'score', hubAddress: ' 192.168.0.10 ', scoreDelayMs: 80 })).toMatchObject({
      source: 'score',
      hubAddress: '192.168.0.10',
      scoreDelayMs: 80,
    });
    expect(read({ source: 'x', hubAddress: 'http://a/b', scoreDelayMs: 'x' })).toMatchObject({
      source: 'internal',
      hubAddress: '127.0.0.1:8080',
      scoreDelayMs: 0,
    });
  });
});
