/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
import { useEffect, useMemo, useState } from 'react';
import { FIXED_LOOK_OPTIONS } from '../../../cues/fixedLooks';
import { useSessionStore } from '../../../engine/sessionStore';
import { DEFAULT_PATCH_SET } from '../../../patch/defaultPatch';
import { CUE_NAME_SUGGESTIONS } from '../../../timecode/show';
import { formatTimecode, parseTimecode } from '../../../timecode/timecode';
import type { TcCue, TcFps, TcPatternKind } from '../../../timecode/types';

const PATTERN_LABEL: Record<TcPatternKind, string> = {
  none: '없음',
  wave: '위상 웨이브',
  oddEven: '홀짝',
  symmetry: '좌우 대칭',
  chase: '체이스',
};

const cell = 'rounded border border-stage-line bg-black/40 px-1.5 py-1 text-white';

/** HH:MM:SS.FF 칸 — 칸을 떠나거나 Enter 때 저장. 틀리면 빨간 테두리 */
function TimecodeInput({ sec, fps, onCommit }: { sec: number; fps: TcFps; onCommit: (sec: number) => void }) {
  const [text, setText] = useState(formatTimecode(sec, fps));
  useEffect(() => setText(formatTimecode(sec, fps)), [sec, fps]);
  const parsed = parseTimecode(text, fps);
  const commit = () => {
    if (parsed !== null) onCommit(parsed);
    else setText(formatTimecode(sec, fps));
  };
  return (
    <input
      className={`${cell} w-[7.5rem] font-mono ${parsed === null ? 'border-red-500' : ''}`}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && commit()}
      aria-label="타임코드 HH:MM:SS.FF"
    />
  );
}

function NumberInput({
  value,
  onChange,
  step = 0.1,
  min = 0,
  max,
  width = 'w-16',
  label,
}: {
  value: number;
  onChange: (n: number) => void;
  step?: number;
  min?: number;
  max?: number;
  width?: string;
  label: string;
}) {
  return (
    <input
      type="number"
      aria-label={label}
      className={`${cell} ${width} tabular-nums`}
      value={Number(value.toFixed(2))}
      step={step}
      min={min}
      max={max}
      onChange={(e) => onChange(Number(e.target.value) || 0)}
    />
  );
}

interface Props {
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}

/** 큐시트 표: 큐마다 이름·시각·트리거·Delay/Fade/Duration·룩·레벨·패턴·모드 */
export default function TcCueTable({ selectedId, onSelect }: Props) {
  const show = useSessionStore((s) => s.tcShow);
  const updateTcCue = useSessionStore((s) => s.updateTcCue);
  const removeTcCue = useSessionStore((s) => s.removeTcCue);
  const tcCommand = useSessionStore((s) => s.tcCommand);
  const patchSets = useSessionStore((s) => s.patchSets);
  const activePatchSetId = useSessionStore((s) => s.activePatchSetId);
  const currentCueId = useSessionStore((s) => s.tcStatus.currentCueId);
  const fps = show.settings.fps;

  const groups = useMemo(() => {
    const patch = patchSets.find((p) => p.id === activePatchSetId) ?? patchSets[0] ?? DEFAULT_PATCH_SET;
    return ['all', ...new Set(patch.fixtures.map((f) => f.group).filter((g): g is string => !!g))];
  }, [patchSets, activePatchSetId]);

  const patch = (cue: TcCue, p: Partial<TcCue>) => updateTcCue(cue.id, p);

  if (show.cues.length === 0) {
    return (
      <p className="text-sm text-stage-mute">
        아직 큐가 없습니다. 타임라인 빈 곳을 두 번 누르거나 아래에서 DAW 마커를 가져오세요.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto">
      <datalist id="tc-cue-names">
        {CUE_NAME_SUGGESTIONS.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>
      <table className="w-full min-w-[68rem] border-separate border-spacing-y-1 text-xs">
        <thead className="text-left text-[10px] uppercase tracking-wider text-stage-mute">
          <tr>
            <th className="px-1">#</th>
            <th className="px-1">이름</th>
            <th className="px-1">시각 HH:MM:SS.FF</th>
            <th className="px-1">트리거</th>
            <th className="px-1">Delay·Fade·Duration(초)</th>
            <th className="px-1">룩·레벨</th>
            <th className="px-1">패턴(그룹·Hz·위상°·깊이)</th>
            <th className="px-1">모드</th>
            <th className="px-1" />
          </tr>
        </thead>
        <tbody>
          {show.cues.map((cue, i) => (
            <tr
              key={cue.id}
              onClick={() => onSelect(cue.id)}
              className={[
                'bg-black/25',
                selectedId === cue.id ? 'outline outline-1 outline-stage-accent' : '',
                currentCueId === cue.id ? 'bg-stage-accent/15' : '',
              ].join(' ')}
            >
              <td className="px-1 font-mono text-stage-accent">{i + 1}</td>
              <td className="px-1">
                <input
                  list="tc-cue-names"
                  className={`${cell} w-28 font-semibold`}
                  value={cue.name}
                  onChange={(e) => patch(cue, { name: e.target.value })}
                  aria-label="큐 이름"
                />
              </td>
              <td className="px-1">
                <TimecodeInput sec={cue.timeSec} fps={fps} onCommit={(sec) => patch(cue, { timeSec: sec })} />
              </td>
              <td className="px-1">
                <select className={cell} value={cue.trigger} onChange={(e) => patch(cue, { trigger: e.target.value as TcCue['trigger'] })} aria-label="트리거">
                  <option value="time">Time</option>
                  <option value="follow">Follow</option>
                  <option value="go">Go</option>
                </select>
              </td>
              <td className="space-x-1 whitespace-nowrap px-1">
                <NumberInput label="Delay" value={cue.delaySec} onChange={(n) => patch(cue, { delaySec: n })} />
                <NumberInput label="Fade" value={cue.fadeSec} onChange={(n) => patch(cue, { fadeSec: n })} />
                <NumberInput label="Duration" value={cue.durationSec} onChange={(n) => patch(cue, { durationSec: n })} />
              </td>
              <td className="space-x-1 whitespace-nowrap px-1">
                <select className={cell} value={cue.lookId} onChange={(e) => patch(cue, { lookId: e.target.value })} aria-label="룩">
                  {FIXED_LOOK_OPTIONS.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.label}
                    </option>
                  ))}
                </select>
                <NumberInput label="레벨 %" value={Math.round(cue.level * 100)} step={5} max={100} width="w-14" onChange={(n) => patch(cue, { level: n / 100 })} />
              </td>
              <td className="space-x-1 whitespace-nowrap px-1">
                <select
                  className={cell}
                  value={cue.pattern.kind}
                  onChange={(e) => patch(cue, { pattern: { ...cue.pattern, kind: e.target.value as TcPatternKind } })}
                  aria-label="패턴"
                >
                  {(Object.keys(PATTERN_LABEL) as TcPatternKind[]).map((k) => (
                    <option key={k} value={k}>
                      {PATTERN_LABEL[k]}
                    </option>
                  ))}
                </select>
                {cue.pattern.kind !== 'none' && (
                  <>
                    <select
                      className={cell}
                      value={cue.pattern.group}
                      onChange={(e) => patch(cue, { pattern: { ...cue.pattern, group: e.target.value } })}
                      aria-label="패턴 그룹"
                    >
                      {groups.map((g) => (
                        <option key={g} value={g}>
                          {g === 'all' ? '전체' : g}
                        </option>
                      ))}
                    </select>
                    <NumberInput label="속도 Hz" value={cue.pattern.rateHz} width="w-14" onChange={(n) => patch(cue, { pattern: { ...cue.pattern, rateHz: n } })} />
                    <NumberInput label="위상°" value={cue.pattern.phaseDeg} step={15} max={360} width="w-14" onChange={(n) => patch(cue, { pattern: { ...cue.pattern, phaseDeg: n } })} />
                    <NumberInput label="깊이 %" value={Math.round(cue.pattern.depth * 100)} step={10} max={100} width="w-14" onChange={(n) => patch(cue, { pattern: { ...cue.pattern, depth: n / 100 } })} />
                    {cue.pattern.kind === 'symmetry' && (
                      <label className="text-stage-mute">
                        <input
                          type="checkbox"
                          className="mr-1"
                          checked={cue.pattern.centerOut}
                          onChange={(e) => patch(cue, { pattern: { ...cue.pattern, centerOut: e.target.checked } })}
                        />
                        가운데→바깥
                      </label>
                    )}
                  </>
                )}
              </td>
              <td className="px-1">
                <select className={cell} value={cue.mode} onChange={(e) => patch(cue, { mode: e.target.value as TcCue['mode'] })} aria-label="모드">
                  <option value="timecode">타임코드</option>
                  <option value="audio">음향 반응</option>
                  <option value="mix">혼합</option>
                </select>
              </td>
              <td className="space-x-1 whitespace-nowrap px-1">
                <button type="button" className="rounded border border-stage-line px-2 py-1 text-white" onClick={() => tcCommand('locate', cue.timeSec)}>
                  여기로
                </button>
                <button type="button" className="rounded border border-stage-line px-2 py-1 text-stage-mute" onClick={() => removeTcCue(cue.id)}>
                  삭제
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
