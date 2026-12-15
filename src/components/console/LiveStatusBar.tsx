import { useEffect, useState } from 'react';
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
  audioLevel: number;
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
}

/** Live 상단 고정 상태바 — 좌 모드 · 중 미터/노드 · 우 안전+Setup */
export default function LiveStatusBar({
  activeMode,
  onMode,
  bpm,
  audioLevel,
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

  // BPM 박자 점멸 (UI만, 오디오 클록과 독립)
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

  const levelPct = Math.round(Math.min(1, Math.max(0, audioLevel)) * 100);
  const artOk = backend.artnet && !backend.lastError;

  return (
    <header className="console-statusbar shrink-0 border-b border-stage-line bg-black/50 px-3 py-2">
      <div className="flex h-full min-h-[3.25rem] items-stretch gap-3">
        {/* 좌: 모드 탭 */}
        <div className="flex min-w-0 shrink-0 items-center">
          <ModeTabs active={activeMode} onChange={onMode} compact />
        </div>

        {/* 중: BPM · 미터 · Art-Net · 외부 */}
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
            <strong className="text-sm text-white">{Math.round(bpm)}</strong>
          </div>

          <div
            className="flex h-8 w-28 items-end gap-0.5 rounded-sm border border-stage-line bg-black/60 px-1.5 py-1"
            title="오디오 레벨"
            aria-label={`오디오 레벨 ${levelPct}%`}
          >
            {Array.from({ length: 12 }).map((_, i) => {
              const thresh = (i + 1) / 12;
              const on = audioLevel >= thresh;
              return (
                <div
                  key={i}
                  className={[
                    'flex-1 rounded-[1px]',
                    on
                      ? i > 9
                        ? 'bg-stage-danger'
                        : i > 6
                          ? 'bg-stage-accent'
                          : 'bg-stage-safe'
                      : 'bg-stage-line/60',
                  ].join(' ')}
                  style={{ height: `${30 + i * 6}%` }}
                />
              );
            })}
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

        {/* 우: SAFE / BLACKOUT / HOLD + Setup */}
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
