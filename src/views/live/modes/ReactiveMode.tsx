/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
import { useEffect, useRef } from 'react';
import { liveFrameBus } from '../../../audio/liveFrameBus';
import { useSessionStore } from '../../../engine/sessionStore';
import ConsoleLitButton from '../../../components/console/ConsoleLitButton';

/** 모드3 — FFT 미터는 버스→DOM. 프리셋/재생만 React. */
export default function ReactiveMode() {
  const presets = useSessionStore((s) => s.reactivePresets);
  const reactivePresetId = useSessionStore((s) => s.reactivePresetId);
  const setReactivePreset = useSessionStore((s) => s.setReactivePreset);
  const playing = useSessionStore((s) => s.playing);
  const setPlaying = useSessionStore((s) => s.setPlaying);
  const audioFileName = useSessionStore((s) => s.audioFileName);

  const active = presets.find((p) => p.id === reactivePresetId) ?? presets[0];
  const lowFill = useRef<HTMLDivElement>(null);
  const midFill = useRef<HTMLDivElement>(null);
  const highFill = useRef<HTMLDivElement>(null);
  const lowLabel = useRef<HTMLDivElement>(null);
  const midLabel = useRef<HTMLDivElement>(null);
  const highLabel = useRef<HTMLDivElement>(null);
  const levelFill = useRef<HTMLDivElement>(null);

  useEffect(() => {
    return liveFrameBus.subscribe((snap) => {
      const setBar = (
        fill: HTMLDivElement | null,
        label: HTMLDivElement | null,
        v: number,
      ) => {
        const pct = Math.min(100, v * 100);
        if (fill) fill.style.height = `${pct}%`;
        if (label) label.textContent = String(Math.round(pct));
      };
      setBar(lowFill.current, lowLabel.current, snap.bands.low);
      setBar(midFill.current, midLabel.current, snap.bands.mid);
      setBar(highFill.current, highLabel.current, snap.bands.high);
      if (levelFill.current) {
        levelFill.current.style.width = `${Math.min(100, snap.level * 100)}%`;
      }
    });
  }, []);

  return (
    <div className="flex h-full min-h-0 flex-col gap-1.5 overflow-hidden rounded-sm border border-stage-line bg-stage-panel/80 p-2">
      <div className="shrink-0">
        <p className="text-[10px] font-medium uppercase tracking-[0.24em] text-stage-accent">
          Reactive Live
        </p>
        <h2 className="mt-0.5 font-display text-base font-bold text-white">
          {active?.label ?? '반응 프리셋'}
        </h2>
          <p className="mt-0.5 truncate text-[11px] text-stage-mute">
          {audioFileName
            ? '게이트 ON · 실시간 FFT'
            : 'Setup에서 음원을 불러오면 FFT가 연결됩니다'}
        </p>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-3 gap-2">
        <BandMeter
          label="LOW"
          fillRef={lowFill}
          labelRef={lowLabel}
        />
        <BandMeter
          label="MID"
          fillRef={midFill}
          labelRef={midLabel}
        />
        <BandMeter
          label="HIGH"
          fillRef={highFill}
          labelRef={highLabel}
        />
      </div>

      <div className="h-2 shrink-0 overflow-hidden rounded-sm bg-black/50">
        <div
          ref={levelFill}
          className="h-full bg-stage-accent"
          style={{ width: '0%' }}
        />
      </div>

      <div className="grid shrink-0 grid-cols-2 gap-1.5 md:grid-cols-4">
        {presets.map((p) => (
          <ConsoleLitButton
            key={p.id}
            lit={p.id === reactivePresetId}
            tone="accent"
            onClick={() => setReactivePreset(p.id)}
            className="px-2 py-2.5 text-left text-sm"
          >
            <div className="truncate font-semibold">{p.label}</div>
            <div className="mt-0.5 text-[9px] uppercase tracking-wider opacity-70">
              Gate on
            </div>
          </ConsoleLitButton>
        ))}
      </div>

      <div className="shrink-0">
        <ConsoleLitButton
          lit={playing}
          tone="accent"
          onClick={() => setPlaying(!playing)}
          className="min-w-[10rem] px-6 py-3 text-sm"
        >
          {playing ? '반응 일시정지' : '반응 시작'}
        </ConsoleLitButton>
      </div>
    </div>
  );
}

function BandMeter({
  label,
  fillRef,
  labelRef,
}: {
  label: string;
  fillRef: React.RefObject<HTMLDivElement | null>;
  labelRef: React.RefObject<HTMLDivElement | null>;
}) {
  return (
    <div className="flex min-h-0 flex-col items-center rounded-sm border border-stage-line bg-black/30 px-2 py-2">
      <div className="text-[10px] uppercase tracking-[0.2em] text-stage-mute">
        {label}
      </div>
      <div className="mt-2 flex min-h-0 w-7 flex-1 items-end overflow-hidden rounded-sm bg-black/50">
        <div
          ref={fillRef}
          className="w-full bg-gradient-to-t from-stage-accent/80 to-stage-accent"
          style={{ height: '0%' }}
        />
      </div>
      <div
        ref={labelRef}
        className="mt-1 font-mono text-[10px] text-stage-mute tabular-nums"
      >
        0
      </div>
    </div>
  );
}
