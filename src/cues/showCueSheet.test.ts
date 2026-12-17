/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
import { describe, expect, it } from 'vitest';
import { analyzePcm } from '../audio/analyze';
import { DUMMY_FIXTURES, SAFE_LOOK_VALUES } from '../engine/dummyData';
import { computeOutput, useSessionStore } from '../engine/sessionStore';
import { applyManualAdjust } from './manualOverride';
import { generateCueTimeline } from './generate';
import { buildFixedLookValues } from './fixedLooks';
import {
  addFixedCue,
  addSongCue,
  createEmptyShowCueSheet,
  cueSheetGo,
  cueSheetNext,
  cueSheetPrev,
  describeShowCues,
  markSongEnded,
  upsertShowSong,
} from './showCueSheet';
import { gatherCueValuesAt } from './timeline';

function synth(durationSec: number, sr = 22050): Float32Array {
  const n = Math.floor(durationSec * sr);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    out[i] = Math.sin((i / sr) * 440 * Math.PI * 2) * 0.2;
  }
  return out;
}

describe('행사 큐시트 진행', () => {
  it('고정 큐와 곡 큐를 넣고 진행·다음·이전을 한다', () => {
    let sheet = createEmptyShowCueSheet();
    const analysis = analyzePcm({
      mono: synth(12),
      sampleRate: 22050,
      fileName: 'open.wav',
      byteLength: 80,
    });
    const timeline = generateCueTimeline(analysis, DUMMY_FIXTURES);
    sheet = upsertShowSong(sheet, {
      id: 'song-open',
      fileName: 'open.wav',
      audioStorageKey: 'song-open',
      analysis,
      cueTimeline: timeline,
    });
    sheet = addFixedCue(sheet, '입장', 'warm');
    sheet = addSongCue(sheet, 'song-open', '오프닝 곡');
    expect(sheet.items).toHaveLength(2);
    expect(describeShowCues(sheet).currentLabel).toBe('시작 전');
    expect(describeShowCues(sheet).nextLabel).toBe('입장');

    sheet = cueSheetNext(sheet);
    expect(sheet.currentIndex).toBe(-1);
    expect(sheet.standbyIndex).toBe(1);
    expect(describeShowCues(sheet).nextLabel).toBe('오프닝 곡');

    sheet = cueSheetGo(sheet);
    expect(sheet.currentIndex).toBe(1);
    expect(sheet.items[sheet.currentIndex]?.kind).toBe('song');
    expect(sheet.songEnded).toBe(false);

    sheet = markSongEnded(sheet);
    expect(sheet.songEnded).toBe(true);
    expect(sheet.currentIndex).toBe(1);

    sheet = cueSheetPrev(sheet);
    expect(sheet.currentIndex).toBe(0);
    expect(sheet.items[0]?.kind).toBe('fixed');
    expect(sheet.songEnded).toBe(false);
  });

  it('곡이 끝나도 자동으로 다음 큐에 가지 않는다', () => {
    let sheet = addFixedCue(createEmptyShowCueSheet(), '하우스', 'house');
    const analysis = analyzePcm({
      mono: synth(8),
      sampleRate: 22050,
      fileName: 'end.wav',
      byteLength: 40,
    });
    sheet = upsertShowSong(sheet, {
      id: 'song-end',
      fileName: 'end.wav',
      audioStorageKey: 'song-end',
      analysis,
      cueTimeline: generateCueTimeline(analysis, DUMMY_FIXTURES),
    });
    sheet = addSongCue(sheet, 'song-end');
    sheet = cueSheetGo(sheet);
    sheet = cueSheetGo(sheet);
    sheet = markSongEnded(sheet);
    expect(sheet.currentIndex).toBe(1);
    expect(sheet.standbyIndex).toBe(2);
    expect(sheet.songEnded).toBe(true);
  });
});

describe('고정 룩과 곡 타임라인', () => {
  it('고정 룩은 픽스처 채널을 채운다', () => {
    const warm = buildFixedLookValues('warm', DUMMY_FIXTURES, 10);
    const cold = buildFixedLookValues('cold', DUMMY_FIXTURES, 11);
    expect(warm.length).toBeGreaterThan(0);
    const warmR = warm.find((v) => v.kind === 'color' && v.channel === 1);
    const coldB = cold.find((v) => v.kind === 'color' && v.channel === 3);
    expect(warmR?.value).toBeGreaterThan(200);
    expect(coldB?.value).toBeGreaterThan(200);
  });

  it('곡 큐 값은 해당 곡 타임라인에서 온다', () => {
    const analysis = analyzePcm({
      mono: synth(20),
      sampleRate: 22050,
      fileName: 'play.wav',
      byteLength: 90,
    });
    const timeline = generateCueTimeline(analysis, DUMMY_FIXTURES);
    const values = gatherCueValuesAt(timeline, 0.2);
    expect(values.length).toBeGreaterThan(0);
  });
});

describe('큐시트 모드 레이어와 우선순위', () => {
  it('진행하면 고정 룩이 모드 출력이 되고 Blackout이 이긴다', () => {
    const store = useSessionStore.getState();
    store.setShowCueSheet(createEmptyShowCueSheet());
    store.addShowFixedCue('입장', 'warm');
    store.cueSheetGo();
    useSessionStore.setState({ crossfade: null });
    const mode = useSessionStore.getState().getModeLayerValues();
    const warm = buildFixedLookValues(
      'warm',
      useSessionStore.getState().fixtures,
    );
    expect(mode.length).toBe(warm.length);
    const dim = mode.find((v) => v.kind === 'dimmer');
    const warmDim = warm.find(
      (v) => v.fixtureId === dim?.fixtureId && v.channel === dim?.channel,
    );
    expect(dim?.value).toBe(warmDim?.value);

    const blacked = computeOutput({
      blackout: true,
      safeLook: false,
      hold: false,
      heldValues: null,
      activeOverrideId: null,
      activeMode: 'timeline',
      masterDimmer: 1,
      modeValues: mode,
      safeLookValues: SAFE_LOOK_VALUES,
    });
    expect(blacked.every((v) => v.value === 0)).toBe(true);
  });

  it('곡 큐로 진행하면 그 곡 분석·타임라인을 불러 재생한다', () => {
    const analysis = analyzePcm({
      mono: synth(16),
      sampleRate: 22050,
      fileName: 'live.wav',
      byteLength: 70,
    });
    const timeline = generateCueTimeline(analysis, DUMMY_FIXTURES);
    const store = useSessionStore.getState();
    store.setShowCueSheet(createEmptyShowCueSheet());
    store.upsertShowSong({
      id: 'song-live',
      fileName: 'live.wav',
      audioStorageKey: 'song-live',
      analysis,
      cueTimeline: timeline,
    });
    store.addShowSongCue('song-live', '라이브 곡');
    store.cueSheetGo();
    const s = useSessionStore.getState();
    expect(s.playing).toBe(true);
    expect(s.audioStorageKey).toBe('song-live');
    expect(s.analysis?.fileName).toBe('live.wav');
    expect(s.cueTimeline?.cues.length).toBe(timeline.cues.length);
    expect(s.getModeLayerValues().length).toBeGreaterThan(0);
  });
});

describe('수동 Override', () => {
  it('수동 색이 큐 룩보다 위에 있고 Blackout이 수동을 이긴다', () => {
    const store = useSessionStore.getState();
    store.setShowCueSheet(createEmptyShowCueSheet());
    store.setManualLive(false);
    store.addShowFixedCue('입장', 'warm');
    store.cueSheetGo();
    store.setManualLive(true);
    store.setManualAdjust({ r: 10, g: 20, b: 240 });
    const out = useSessionStore.getState().getOutput();
    const blue = out.find((v) => v.kind === 'color' && v.channel === 3);
    expect(blue?.value).toBe(240);

    useSessionStore.setState({ blackout: true });
    const blacked = useSessionStore.getState().getOutput();
    expect(blacked.every((v) => v.value === 0)).toBe(true);
    useSessionStore.setState({ blackout: false });
    store.setManualLive(false);
  });

  it('수동 보정은 Color·Pan·Tilt만 바꾼다', () => {
    const base = buildFixedLookValues('house', DUMMY_FIXTURES, 1);
    const next = applyManualAdjust(
      base,
      { r: 12, pan: 40 },
      DUMMY_FIXTURES,
      2,
    );
    const dim = next.find((v) => v.kind === 'dimmer');
    const baseDim = base.find(
      (v) => v.fixtureId === dim?.fixtureId && v.channel === dim?.channel,
    );
    expect(dim?.value).toBe(baseDim?.value);
    const red = next.find(
      (v) =>
        v.kind === 'color' &&
        DUMMY_FIXTURES.find((f) => f.id === v.fixtureId)?.channels.find(
          (ch) => ch.offset === v.channel,
        )?.label === 'R',
    );
    expect(red?.value).toBe(12);
  });
});
