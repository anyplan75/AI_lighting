/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
import { useEffect, useRef } from 'react';
import { liveFrameBus } from '../audio/liveFrameBus';
import { prepareAudioForDecode } from '../audio/aiff';
import { AudioPlaybackEngine, mimeFromFileName } from '../audio/playback';
import { findPreset } from '../audio/presets';
import type { ReactivePreset } from '../audio/types';
import { useSessionStore } from '../engine/sessionStore';

/**
 * Live 반응속도 페이더 → attack/release 배율.
 * Attack은 즉시~수십 ms 쪽으로, Release는 자연스럽게 유지.
 * speed 0=느림, 1=빠름 (기본 0.5).
 */
function applyResponseSpeed(
  preset: ReactivePreset,
  speed: number,
): ReactivePreset {
  const s = Math.min(1, Math.max(0, speed));
  const attackMul = 1.4 - s * 1.25; // 0→1.4, 0.5→0.775, 1→0.15
  const releaseMul = 2 - s * 1.5; // 0→2, 0.5→1.25, 1→0.5
  return {
    ...preset,
    attackSec: Math.max(0.001, preset.attackSec * attackMul),
    releaseSec: Math.max(0.05, preset.releaseSec * releaseMul),
  };
}

/**
 * Live 창 오디오 엔진 — 재생 헤드·루프·FFT를 세션 스토어·프레임 버스에 연결.
 * playhead/fft는 React 구독 없이 liveFrameBus로 UI를 갱신한다.
 */
export function useAudioEngine() {
  const engineRef = useRef<AudioPlaybackEngine | null>(null);

  const playing = useSessionStore((s) => s.playing);
  const playbackRate = useSessionStore((s) => s.playbackRate);
  const loopEnabled = useSessionStore((s) => s.loopEnabled);
  const loopSectionId = useSessionStore((s) => s.loopSectionId);
  const analysis = useSessionStore((s) => s.analysis);
  const activeMode = useSessionStore((s) => s.activeMode);
  const reactivePresetId = useSessionStore((s) => s.reactivePresetId);
  const reactivePresets = useSessionStore((s) => s.reactivePresets);
  const responseSpeed = useSessionStore((s) => s.responseSpeed);
  const audioStorageKey = useSessionStore((s) => s.audioStorageKey);
  const audioFileName = useSessionStore((s) => s.audioFileName);
  const setPlayhead = useSessionStore((s) => s.setPlayhead);
  const setFftBands = useSessionStore((s) => s.setFftBands);
  const setPlaying = useSessionStore((s) => s.setPlaying);
  const tickCrossfade = useSessionStore((s) => s.tickCrossfade);
  const markShowSongEnded = useSessionStore((s) => s.markShowSongEnded);

  useEffect(() => {
    const engine = new AudioPlaybackEngine();
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // 저장소에서 음원 로드
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine || !audioStorageKey) return;
    let cancelled = false;
    void (async () => {
      const loaded = await window.aiLighting?.loadAudioBuffer?.(audioStorageKey);
      if (!loaded || cancelled) return;
      const name = loaded.fileName || audioFileName || 'audio.mp3';
      const prepared = prepareAudioForDecode(loaded.data, name);
      await engine.loadArrayBuffer(
        prepared.data,
        prepared.mime || mimeFromFileName(name),
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [audioStorageKey, audioFileName]);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setPlaybackRate(playbackRate);
  }, [playbackRate]);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const base = findPreset(reactivePresets, reactivePresetId);
    const preset = applyResponseSpeed(base, responseSpeed);
    engine.startClock(
      (info) => {
        tickCrossfade();
        const store = useSessionStore.getState();
        // 루프
        if (store.loopEnabled && store.loopSectionId && store.analysis) {
          const sec = store.analysis.sections.find(
            (s) => s.id === store.loopSectionId,
          );
          if (sec && info.currentTime >= sec.endSec - 0.02) {
            engine.seek(sec.startSec);
            setPlayhead(sec.startSec, { sync: true });
            liveFrameBus.publish({ playheadSec: sec.startSec });
            return;
          }
        }
        // UI는 버스, 조명 엔진(modeTargetValues)은 스토어
        liveFrameBus.publish({
          playheadSec: info.currentTime,
          bands: info.bands,
          level: info.level,
        });
        setPlayhead(info.currentTime, { sync: false });
        if (store.activeMode === 'reactive') {
          setFftBands(info.bands, info.level);
        }
        // 곡 큐가 끝나면 자동으로 다음 큐에 가지 않고 진행을 기다린다.
        const duration = store.analysis?.durationSec ?? engine.duration;
        const item =
          store.showCueSheet.items[store.showCueSheet.currentIndex] ?? null;
        if (
          item?.kind === 'song' &&
          store.playing &&
          !store.showCueSheet.songEnded &&
          duration > 0 &&
          info.currentTime >= duration - 0.08
        ) {
          markShowSongEnded();
        }
      },
      {
        fft: activeMode === 'reactive',
        preset,
      },
    );
    return () => engine.stopClock();
  }, [
    activeMode,
    reactivePresetId,
    reactivePresets,
    responseSpeed,
    setPlayhead,
    setFftBands,
    tickCrossfade,
    loopEnabled,
    loopSectionId,
    analysis,
    markShowSongEnded,
  ]);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const base = findPreset(reactivePresets, reactivePresetId);
    engine.setFftOptions({
      fft: activeMode === 'reactive',
      preset: applyResponseSpeed(base, responseSpeed),
    });
  }, [activeMode, reactivePresetId, reactivePresets, responseSpeed]);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (playing) {
      void engine.play().catch(() => setPlaying(false));
    } else {
      engine.pause();
    }
  }, [playing, setPlaying]);

  // 외부(점프)에서 playhead가 크게 바뀌면 seek — 스토어 구독 없이 패치 구독
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const unsub = useSessionStore.subscribe((s, prev) => {
      if (s.playheadSec === prev.playheadSec) return;
      // 재생 중 클록이 주도하는 미세 갱신은 무시, 점프만 seek
      if (!engine.paused) {
        if (Math.abs(engine.currentTime - s.playheadSec) > 0.35) {
          engine.seek(s.playheadSec);
          liveFrameBus.publish({ playheadSec: s.playheadSec });
        }
        return;
      }
      if (Math.abs(engine.currentTime - s.playheadSec) > 0.05) {
        engine.seek(s.playheadSec);
        liveFrameBus.publish({ playheadSec: s.playheadSec });
      }
    });
    return unsub;
  }, []);

  return engineRef;
}
