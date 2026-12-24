/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
import { useEffect, useRef, useState } from 'react';
import { liveFrameBus } from '../../audio/liveFrameBus';
import type { LiveMode } from '../../engine/types';
import ModeTabs from '../ModeTabs';
import SafetyControls from '../SafetyControls';
import ConsoleLitButton from './ConsoleLitButton';

interface BackendSnap {
  artnet: boolean;
  osc: boolean;
  http: boolean;
  frames: number;
  packets: number;
  lastError: string | null;
}

interface Props {
  activeMode: LiveMode;
  onMode: (mode: LiveMode) => void;
  bpm: number;
  channelCount: number;
  artNetNode: string;
  fps: number;
  outputMode: string;
  externalSummary: string;
  safeLook: boolean;
  blackout: boolean;
  hold: boolean;
  onSafeLook: () => void;
  onBlackout: () => void;
  onHold: () => void;
  onOpenSetup: () => void;
  audioConnected: boolean;
  audioBpm: number | null;
  musicState: 'PLAYING' | 'TALK_CALM' | 'OFF';
  audioEnabled: boolean;
  onToggleAudio: () => void;
  onResumeAudio: () => void;
}

const METER_COUNT = 12;

/** Live 상단 고정 상태바 — 오디오 미터는 liveFrameBus로 DOM만 갱신 */
export default function LiveStatusBar({
  activeMode,
  onMode,
  bpm,
  channelCount,
  artNetNode,
  fps,
  outputMode,
  externalSummary,
  safeLook,
  blackout,
  hold,
  onSafeLook,
  onBlackout,
  onHold,
  onOpenSetup,
  audioConnected,
  audioBpm,
  musicState,
  audioEnabled,
  onToggleAudio,
  onResumeAudio,
}: Props) {
  const [backend, setBackend] = useState<BackendSnap>({
    artnet: false,
    osc: false,
    http: false,
    frames: 0,
    packets: 0,
    lastError: null,
  });
  const [beatOn, setBeatOn] = useState(false);
  const meterRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const tick = () => {
      void window.aiLighting?.getBackendStatus?.().then((s) => {
        if (!s) return;
        setBackend({
          artnet: !!s.artnet,
          osc: !!s.osc,
          http: !!s.http,
          frames: s.artnetStats?.frames ?? 0,
          packets: s.artnetStats?.packets ?? 0,
          lastError: s.artnetStats?.lastError ?? null,
        });
      });
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!bpm || bpm < 40) {
      setBeatOn(false);
      return;
    }
    const period = 60000 / bpm;
    const flash = () => {
      setBeatOn(true);
      window.setTimeout(() => setBeatOn(false), Math.min(120, period * 0.2));
    };
    flash();
    const id = window.setInterval(flash, period);
    return () => window.clearInterval(id);
  }, [bpm]);

  // 오디오 레벨 — React setState 없이 막대 class만 갱신
  useEffect(() => {
    return liveFrameBus.subscribe((snap) => {
      const root = meterRef.current;
      if (!root) return;
      const level = snap.level;
      root.setAttribute('aria-label', `오디오 레벨 ${Math.round(level * 100)}%`);
      const bars = root.children;
      for (let i = 0; i < bars.length; i++) {
        const el = bars[i] as HTMLElement;
        const on = level >= (i + 1) / METER_COUNT;
        let cls = 'flex-1 rounded-[1px] bg-stage-line/60';
        if (on) {
          cls =
            i > 9
              ? 'flex-1 rounded-[1px] bg-stage-danger'
              : i > 6
                ? 'flex-1 rounded-[1px] bg-stage-accent'
                : 'flex-1 rounded-[1px] bg-stage-safe';
        }
        if (el.className !== cls) el.className = cls;
      }
    });
  }, []);

  const artOk = backend.artnet && !backend.lastError;

  return (
    <header className="console-statusbar shrink-0 border-b border-stage-line bg-black/50 px-3 py-2">
      <div className="flex h-full min-h-[3.25rem] items-stretch gap-3">
        <div className="flex min-w-0 shrink-0 items-center">
          <ModeTabs active={activeMode} onChange={onMode} compact />
        </div>

        <div className="flex min-w-0 flex-1 items-center justify-center gap-3 overflow-hidden">
          <div
            className={[
              'flex items-center gap-2 rounded-sm border px-2.5 py-1.5 tabular-nums',
              beatOn
                ? 'border-stage-accent bg-stage-accent/20 text-stage-accent'
                : 'border-stage-line bg-stage-panel text-stage-mute',
            ].join(' ')}
            title="BPM 박자"
          >
            <span
              className={[
                'inline-block h-2.5 w-2.5 rounded-full',
                beatOn ? 'bg-stage-accent' : 'bg-stage-line',
              ].join(' ')}
            />
            <span className="text-[10px] uppercase tracking-wider">BPM</span>
            <strong className="text-sm text-white">
              {Math.round(audioBpm && audioBpm > 0 ? audioBpm : bpm)}
            </strong>
          </div>

          <div
            className="flex items-center gap-2 rounded-sm border border-stage-line bg-stage-panel px-2.5 py-1.5 text-[11px] text-stage-mute"
            title="음향 엔진 연결"
          >
            <span
              className={[
                'inline-block h-2 w-2 rounded-full',
                audioConnected ? 'bg-stage-safe' : 'bg-stage-line',
              ].join(' ')}
            />
            <span>{audioConnected ? '음향 연결' : '음향 끊김'}</span>
            <span className="text-stage-line">|</span>
            <strong className="text-white">{musicState}</strong>
          </div>

          <ConsoleLitButton
            tone={audioEnabled ? 'accent' : 'neutral'}
            onClick={onToggleAudio}
            className="px-2.5 py-1.5 text-[11px]"
          >
            음향 연동
          </ConsoleLitButton>
          <ConsoleLitButton
            tone="neutral"
            onClick={onResumeAudio}
            className="px-2.5 py-1.5 text-[11px]"
          >
            오디오 연동 재개
          </ConsoleLitButton>

          <div
            ref={meterRef}
            className="flex h-8 w-28 items-end gap-0.5 rounded-sm border border-stage-line bg-black/60 px-1.5 py-1"
            title="오디오 레벨"
            aria-label="오디오 레벨 0%"
          >
            {Array.from({ length: METER_COUNT }).map((_, i) => (
              <div
                key={i}
                className="flex-1 rounded-[1px] bg-stage-line/60"
                style={{ height: `${30 + i * 6}%` }}
              />
            ))}
          </div>

          <div className="hidden items-center gap-2 rounded-sm border border-stage-line bg-stage-panel px-2.5 py-1.5 text-[11px] text-stage-mute tabular-nums xl:flex">
            <Dot on={artOk} />
            <span>
              Art-Net <strong className="text-white">{artNetNode || '—'}</strong>
            </span>
            <span className="text-stage-line">|</span>
            <span>
              FPS <strong className="text-white">{fps}</strong>
            </span>
            <span className="text-stage-line">|</span>
            <span>
              CH <strong className="text-white">{channelCount}</strong>
            </span>
            <span className="text-stage-line">|</span>
            <span className="truncate max-w-[8rem]" title={outputMode}>
              {outputMode}
            </span>
          </div>

          <div className="flex items-center gap-1.5 rounded-sm border border-stage-line bg-stage-panel px-2 py-1.5 text-[11px] text-stage-mute">
            <Dot on={backend.artnet} label="A" />
            <Dot on={backend.osc} label="O" />
            <Dot on={backend.http} label="H" />
            <span
              className="ml-1 max-w-[10rem] truncate tabular-nums"
              title={externalSummary}
            >
              {externalSummary || '외부 —'}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <SafetyControls
            safeLook={safeLook}
            blackout={blackout}
            hold={hold}
            onSafeLook={onSafeLook}
            onBlackout={onBlackout}
            onHold={onHold}
            compact
          />
          <ConsoleLitButton
            tone="neutral"
            onClick={onOpenSetup}
            className="px-3 py-2 text-[11px] uppercase tracking-wider"
          >
            설정 열기
          </ConsoleLitButton>
        </div>
      </div>
    </header>
  );
}

function Dot({ on, label }: { on: boolean; label?: string }) {
  return (
    <span
      className="inline-flex items-center gap-1"
      title={label ? `${label} ${on ? 'ON' : 'OFF'}` : undefined}
    >
      <span
        className={[
          'inline-block h-2 w-2 rounded-full',
          on ? 'bg-stage-safe' : 'bg-stage-line',
        ].join(' ')}
      />
      {label && (
        <span className={on ? 'text-stage-safe' : 'text-stage-mute'}>
          {label}
        </span>
      )}
    </span>
  );
}
