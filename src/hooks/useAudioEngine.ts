import { useEffect, useRef } from 'react';
import { AudioPlaybackEngine, mimeFromFileName } from '../audio/playback';
import { findPreset } from '../audio/presets';
import type { ReactivePreset } from '../audio/types';
import { useSessionStore } from '../engine/sessionStore';

/** Live 반응속도 페이더 → attack/release 배율 (0=느림×2, 1=빠름×0.25) */
function applyResponseSpeed(
  preset: ReactivePreset,
  speed: number,
): ReactivePreset {
  const s = Math.min(1, Math.max(0, speed));
  const mul = 2 - s * 1.75;
  return {
    ...preset,
    attackSec: Math.max(0.005, preset.attackSec * mul),
    releaseSec: Math.max(0.01, preset.releaseSec * mul),
  };
}

/**
 * Live 창 오디오 엔진 — 재생 헤드·루프·FFT를 세션 스토어에 연결.
 */
export function useAudioEngine() {
  const engineRef = useRef<AudioPlaybackEngine | null>(null);

  const playing = useSessionStore((s) => s.playing);
  const playheadSec = useSessionStore((s) => s.playheadSec);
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
      await engine.loadArrayBuffer(
        loaded.data,
        mimeFromFileName(loaded.fileName || audioFileName || 'audio.mp3'),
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
            return;
          }
        }
        setPlayhead(info.currentTime, { sync: false });
        if (store.activeMode === 'reactive') {
          setFftBands(info.bands, info.level);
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

  // 외부(점프)에서 playhead가 크게 바뀌면 seek
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine || engine.paused === false) {
      // 재생 중에는 클록이 주도. 점프 시에만 차이 클 때 seek
    }
    if (!engine) return;
    if (Math.abs(engine.currentTime - playheadSec) > 0.35) {
      engine.seek(playheadSec);
    }
  }, [playheadSec]);

  return engineRef;
}
