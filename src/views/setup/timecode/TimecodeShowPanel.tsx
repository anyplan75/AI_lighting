/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
import { useEffect, useState } from 'react';
import { useSessionStore } from '../../../engine/sessionStore';
import { listMidiInputs } from '../../../hooks/useTimecodeShow';
import { importMarkers, markersToCues, type DawMarker } from '../../../timecode/markerImport';
import { TC_FPS_OPTIONS, type TcFps, type TcShowSettings } from '../../../timecode/types';
import { formatTimecode } from '../../../timecode/timecode';
import { hubUrl } from '../../../smartCue/hubLink';
import TcCueTable from './TcCueTable';
import TcTimelineEditor from './TcTimelineEditor';
import { clockStatusLabel, useTcClockText } from '../../../hooks/useTcClockText';

const field = 'mt-1 w-full rounded border border-stage-line bg-black/40 px-2 py-1.5 text-sm text-white';
const btn = 'rounded border border-stage-line px-3 py-1.5 text-xs text-white hover:border-stage-accent';

/** Setup — 타임코드 쇼 (운전·소스·끊김 대비·수동 정책·타임라인·큐시트·마커 가져오기) */
export default function TimecodeShowPanel() {
  const show = useSessionStore((s) => s.tcShow);
  const tcStatus = useSessionStore((s) => s.tcStatus);
  const setTcSettings = useSessionStore((s) => s.setTcSettings);
  const tcCommand = useSessionStore((s) => s.tcCommand);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const clockRef = useTcClockText();
  const s = show.settings;
  const set = (patch: Partial<TcShowSettings>) => setTcSettings(patch);
  const current = show.cues.find((c) => c.id === tcStatus.currentCueId);
  const next = show.cues.find((c) => c.id === tcStatus.nextCueId);

  return (
    <section className="rounded-sm border border-stage-line bg-stage-panel/70 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-stage-accent">타임코드 쇼</h2>
          <p className="mt-1 text-xs text-stage-mute">
            곡 구조 큐(INTRO·DRUM·FILL·HIT·BREAKDOWN…)를 타임코드에 맞춰 냅니다. 켜면 Mode 층을 쇼가 맡고,
            Blackout·Safe·Hold·Override는 그대로 쇼보다 위입니다.
          </p>
        </div>
        <label className="flex items-center gap-2 text-sm text-white">
          <input type="checkbox" checked={s.enabled} onChange={(e) => set({ enabled: e.target.checked })} />
          쇼 켜기
        </label>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span ref={clockRef} className="rounded bg-black/50 px-3 py-1.5 font-mono text-lg text-white tabular-nums">
          {formatTimecode(tcStatus.tcSec, s.fps)}
        </span>
        <span
          className={[
            'rounded px-2 py-1 text-[11px]',
            tcStatus.clockStatus.startsWith('lost') ? 'bg-red-500/20 text-red-300' : 'bg-black/40 text-stage-mute',
          ].join(' ')}
        >
          {clockStatusLabel(tcStatus, s.source)}
        </span>
        {s.source === 'internal' && (
          <>
            <button type="button" className={btn} onClick={() => tcCommand('play')}>재생</button>
            <button type="button" className={btn} onClick={() => tcCommand('stop')}>정지</button>
          </>
        )}
        {s.source === 'score' ? (
          <button type="button" className={btn} onClick={() => tcCommand(tcStatus.score?.halted ? 'play' : 'stop')}>
            {tcStatus.score?.halted ? '스코어 따라가기' : '멈춤'}
          </button>
        ) : (
          <button type="button" className={btn} onClick={() => tcCommand('locate', 0)}>처음으로</button>
        )}
        <button type="button" className={`${btn} border-stage-accent`} onClick={() => tcCommand('go')}>GO (다음 큐)</button>
        {tcStatus.manualLocked && (
          <button type="button" className={`${btn} border-amber-400 text-amber-200`} onClick={() => tcCommand('releaseManual')}>
            수동 해제
          </button>
        )}
        <span className="text-xs text-stage-mute">
          현재 {current?.name ?? '—'} → 다음 {next?.name ?? '—'}
        </span>
      </div>

      <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <div className="rounded border border-stage-line/80 bg-black/25 p-3">
          <p className="text-[11px] uppercase tracking-wider text-stage-mute">타임코드 소스</p>
          <label className="mt-2 block text-xs text-stage-mute">
            소스
            <select className={field} value={s.source} onChange={(e) => set({ source: e.target.value as TcShowSettings['source'] })}>
              <option value="internal">INTERNAL (앱 안 시계)</option>
              <option value="mtc">MTC (MIDI 타임코드)</option>
              <option value="osc">OSC 타임코드</option>
              <option value="score">스코어 (스마트 스코어의 곡)</option>
            </select>
          </label>
          <label className="mt-2 block text-xs text-stage-mute">
            fps
            <select className={field} value={s.fps} onChange={(e) => set({ fps: Number(e.target.value) as TcFps })}>
              {TC_FPS_OPTIONS.map((f) => (
                <option key={f} value={f}>{f}</option>
              ))}
            </select>
          </label>
          {s.source === 'mtc' && <MidiInputSelect value={s.mtcInputName} onChange={(v) => set({ mtcInputName: v })} />}
          {s.source === 'osc' && (
            <label className="mt-2 block text-xs text-stage-mute">
              OSC 주소 (인자: "HH:MM:SS.FF" · 초 · 시 분 초 프레임)
              <input className={field} value={s.oscAddress} onChange={(e) => set({ oscAddress: e.target.value })} />
            </label>
          )}
          {s.source === 'score' && (
            <>
              <label className="mt-2 block text-xs text-stage-mute">
                스마트 큐 허브 주소
                <input
                  key={s.hubAddress}
                  className={field}
                  placeholder="192.168.0.10:8080"
                  defaultValue={s.hubAddress}
                  onBlur={(e) => {
                    if (hubUrl(e.target.value)) set({ hubAddress: e.target.value });
                    else e.target.value = s.hubAddress;
                  }}
                />
              </label>
              <label className="mt-2 block text-xs text-stage-mute">
                장비 지연 (ms) — 이만큼 먼저 내보냄
                <input
                  key={s.scoreDelayMs}
                  type="number"
                  min={0}
                  max={1000}
                  step={5}
                  className={field}
                  defaultValue={s.scoreDelayMs}
                  onBlur={(e) => set({ scoreDelayMs: Number(e.target.value) || 0 })}
                />
              </label>
              <p className="mt-2 text-[11px] text-stage-mute">
                {tcStatus.score?.title ? `열린 곡: ${tcStatus.score.title}. ` : ''}
                큐의 시각은 곡의 처음부터 잽니다. 어느 곡이 열려도 이 큐시트를 그대로 씁니다.
              </p>
            </>
          )}
        </div>

        <div className="rounded border border-stage-line/80 bg-black/25 p-3">
          <p className="text-[11px] uppercase tracking-wider text-stage-mute">신호 끊김 대비</p>
          <label className="mt-2 block text-xs text-stage-mute">
            이 시간 동안 프레임이 없으면 끊김 (ms)
            <input
              key={s.lossTimeoutMs}
              type="number"
              min={100}
              max={10000}
              step={100}
              className={field}
              defaultValue={s.lossTimeoutMs}
              onBlur={(e) => set({ lossTimeoutMs: Number(e.target.value) || 500 })}
            />
          </label>
          <fieldset className="mt-2 space-y-1 text-xs text-white">
            <label className="flex items-start gap-2">
              <input type="radio" checked={s.lossAction === 'hold'} onChange={() => set({ lossAction: 'hold' })} />
              <span>Hold — 지금 큐를 그대로 두고 새 큐를 내지 않음</span>
            </label>
            <label className="flex items-start gap-2">
              <input type="radio" checked={s.lossAction === 'internal'} onChange={() => set({ lossAction: 'internal' })} />
              <span>INTERNAL 인계 — 마지막 시각부터 앱 시계가 이어서 진행</span>
            </label>
          </fieldset>
          <p className="mt-2 text-[11px] text-stage-mute">{s.source === 'score'
              ? '스코어에는 쓰이지 않습니다. 6초 동안 소식이 없으면 「스코어 끊김」을 표시하고 곡 끝까지 이어 갑니다.'
              : 'INTERNAL 소스에는 쓰이지 않습니다. 신호가 돌아오면 다시 외부 시각을 따릅니다.'}</p>
        </div>

        <div className="rounded border border-stage-line/80 bg-black/25 p-3">
          <p className="text-[11px] uppercase tracking-wider text-stage-mute">수동 조작 우선 정책</p>
          <fieldset className="mt-2 space-y-1 text-xs text-white">
            <label className="flex items-start gap-2">
              <input type="radio" checked={s.manualPolicy === 'lockUntilRelease'} onChange={() => set({ manualPolicy: 'lockUntilRelease' })} />
              <span>[수동 해제 전까지 잠금]</span>
            </label>
            <label className="flex items-start gap-2">
              <input type="radio" checked={s.manualPolicy === 'releaseOnNextCue'} onChange={() => set({ manualPolicy: 'releaseOnNextCue' })} />
              <span>[다음 큐 진입 시 자동 복귀]</span>
            </label>
          </fieldset>
          <p className="mt-2 text-[11px] text-stage-mute">
            패드·수동·라이브 터치는 언제나 쇼보다 위(Override)입니다. 이 정책은 언제 쇼로 돌아올지만 정합니다.
          </p>
        </div>

        <div className="rounded border border-stage-line/80 bg-black/25 p-3">
          <p className="text-[11px] uppercase tracking-wider text-stage-mute">쇼 길이</p>
          <label className="mt-2 block text-xs text-stage-mute">
            타임라인 폭 (초)
            <input
              key={s.lengthSec}
              type="number"
              min={10}
              step={10}
              className={field}
              defaultValue={s.lengthSec}
              onBlur={(e) => set({ lengthSec: Number(e.target.value) || 300 })}
            />
          </label>
          <p className="mt-2 text-[11px] text-stage-mute">
            3D는 앱에 넣지 않습니다. 외부 비주얼라이저는 지금 Art-Net 출력을 그대로 받으면 됩니다.
          </p>
        </div>
      </div>

      <div className="mt-4">
        <TcTimelineEditor selectedId={selectedId} onSelect={setSelectedId} />
      </div>

      <div className="mt-4">
        <TcCueTable selectedId={selectedId} onSelect={setSelectedId} />
      </div>

      <MarkerImportBox />
    </section>
  );
}

function MidiInputSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [inputs, setInputs] = useState<string[]>([]);
  useEffect(() => {
    void listMidiInputs().then(setInputs);
  }, []);
  return (
    <label className="mt-2 block text-xs text-stage-mute">
      MIDI 입력
      <select className={field} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">아무 입력이나</option>
        {inputs.map((n) => (
          <option key={n} value={n}>{n}</option>
        ))}
      </select>
      {inputs.length === 0 && <span className="mt-1 block text-[11px]">MIDI 입력이 보이지 않습니다. 장치·IAC 버스를 확인하세요.</span>}
    </label>
  );
}

/** DAW 마커 가져오기 — 미리 보고 「바꾸기」 또는 「뒤에 붙이기」 */
function MarkerImportBox() {
  const fps = useSessionStore((s) => s.tcShow.settings.fps);
  const cues = useSessionStore((s) => s.tcShow.cues);
  const replaceTcCues = useSessionStore((s) => s.replaceTcCues);
  const [bpm, setBpm] = useState(120);
  const [markers, setMarkers] = useState<DawMarker[] | null>(null);
  const [message, setMessage] = useState('');

  const onFile = async (file: File) => {
    const data = new Uint8Array(await file.arrayBuffer());
    const r = importMarkers(file.name, data, { fps, bpm, beatsPerBar: 4 });
    if (!r.ok) {
      setMarkers(null);
      setMessage(r.error);
      return;
    }
    setMarkers(r.markers);
    setMessage(`${file.name} · ${r.format === 'midi' ? 'MIDI 마커' : r.format === 'reaper-csv' ? 'REAPER CSV' : 'CSV'} · 마커 ${r.markers.length}개`);
  };

  return (
    <div className="mt-4 rounded border border-stage-line/80 bg-black/25 p-3">
      <p className="text-[11px] uppercase tracking-wider text-stage-mute">DAW 마커 가져오기 (REAPER·Ableton → CSV 또는 MIDI)</p>
      <p className="mt-1 text-[11px] text-stage-mute">
        REAPER: Region/Marker Manager → Export CSV. Ableton: 로케이터를 MIDI 마커 트랙이나 「이름,시각」 CSV로 옮겨 옵니다.
        마디.박 형식(5.1.00)은 아래 BPM(4/4)으로 바꿉니다. 이름 앞머리(INTRO·DRUM·FILL·HIT·BREAKDOWN)로 기본 룩·패턴을 채웁니다.
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <input
          type="file"
          accept=".csv,.txt,.mid,.midi"
          className="text-xs text-white"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void onFile(f);
            e.target.value = '';
          }}
        />
        <label className="text-xs text-stage-mute">
          BPM
          <input type="number" className="ml-1 w-16 rounded border border-stage-line bg-black/40 px-2 py-1 text-white" value={bpm} onChange={(e) => setBpm(Number(e.target.value) || 120)} />
        </label>
      </div>
      {message && <p className="mt-2 text-xs text-white">{message}</p>}
      {markers && (
        <>
          <ul className="mt-2 max-h-32 overflow-auto font-mono text-[11px] text-stage-mute">
            {markers.map((m, i) => (
              <li key={`${m.name}-${i}`}>{formatTimecode(m.timeSec, fps)} · {m.name}</li>
            ))}
          </ul>
          <div className="mt-2 flex gap-2">
            <button type="button" className={btn} onClick={() => { replaceTcCues(markersToCues(markers, fps)); setMarkers(null); setMessage('큐시트를 마커로 바꿨습니다.'); }}>
              큐시트 바꾸기
            </button>
            <button type="button" className={btn} onClick={() => { replaceTcCues([...cues, ...markersToCues(markers, fps)]); setMarkers(null); setMessage('기존 큐 뒤에 붙였습니다.'); }}>
              기존 큐에 더하기
            </button>
            <button type="button" className={btn} onClick={() => { setMarkers(null); setMessage(''); }}>취소</button>
          </div>
        </>
      )}
    </div>
  );
}
