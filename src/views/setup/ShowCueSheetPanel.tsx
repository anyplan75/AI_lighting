/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
import { useState } from 'react';
import { FIXED_LOOK_OPTIONS } from '../../cues/fixedLooks';
import { useSessionStore } from '../../engine/sessionStore';

/** Setup — 행사 순서 큐시트. 고정 조명 또는 곡. */
export default function ShowCueSheetPanel() {
  const sheet = useSessionStore((s) => s.showCueSheet);
  const addShowFixedCue = useSessionStore((s) => s.addShowFixedCue);
  const addShowSongCue = useSessionStore((s) => s.addShowSongCue);
  const removeShowCue = useSessionStore((s) => s.removeShowCue);
  const moveShowCue = useSessionStore((s) => s.moveShowCue);
  const updateShowCue = useSessionStore((s) => s.updateShowCue);

  const [fixedLabel, setFixedLabel] = useState('입장');
  const [lookId, setLookId] = useState('warm');
  const [songId, setSongId] = useState(sheet.songs[0]?.id ?? '');

  const selectedSong = songId || sheet.songs[0]?.id || '';

  return (
    <section className="rounded-sm border border-stage-line bg-stage-panel/70 p-5">
      <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-stage-accent">
        행사 큐시트
      </h2>
      <p className="mt-2 text-xs text-stage-mute">
        순서를 만듭니다. 고정 조명은 그 룩을 유지하고, 곡 큐는 그 곡의 타임라인으로
        조명을 움직입니다. 진행은 패드·폰 원격에서 합니다.
      </p>

      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <div className="rounded border border-stage-line/80 bg-black/25 p-3">
          <p className="text-[11px] uppercase tracking-wider text-stage-mute">
            고정 조명 추가
          </p>
          <input
            className="mt-2 w-full rounded border border-stage-line bg-black/40 px-2 py-1.5 text-sm text-white"
            value={fixedLabel}
            onChange={(e) => setFixedLabel(e.target.value)}
            placeholder="큐 이름"
          />
          <select
            className="mt-2 w-full rounded border border-stage-line bg-black/40 px-2 py-1.5 text-sm text-white"
            value={lookId}
            onChange={(e) => setLookId(e.target.value)}
          >
            {FIXED_LOOK_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="mt-2 rounded border border-stage-line px-3 py-1.5 text-xs text-white hover:border-stage-accent"
            onClick={() => addShowFixedCue(fixedLabel, lookId)}
          >
            고정 큐 넣기
          </button>
        </div>

        <div className="rounded border border-stage-line/80 bg-black/25 p-3">
          <p className="text-[11px] uppercase tracking-wider text-stage-mute">
            곡 큐 추가
          </p>
          {sheet.songs.length === 0 ? (
            <p className="mt-2 text-xs text-stage-mute">
              먼저 왼쪽에서 MP3/WAV를 불러 보관함에 넣으세요.
            </p>
          ) : (
            <>
              <select
                className="mt-2 w-full rounded border border-stage-line bg-black/40 px-2 py-1.5 text-sm text-white"
                value={selectedSong}
                onChange={(e) => setSongId(e.target.value)}
              >
                {sheet.songs.map((song) => (
                  <option key={song.id} value={song.id}>
                    {song.fileName}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="mt-2 rounded border border-stage-line px-3 py-1.5 text-xs text-white hover:border-stage-accent"
                onClick={() => {
                  if (!selectedSong) return;
                  addShowSongCue(selectedSong);
                }}
              >
                곡 큐 넣기
              </button>
            </>
          )}
        </div>
      </div>

      {sheet.songs.length > 0 && (
        <p className="mt-3 text-[11px] text-stage-mute">
          곡 보관함 {sheet.songs.length}개 ·{' '}
          {sheet.songs.map((s) => s.fileName).join(', ')}
        </p>
      )}

      <ol className="mt-4 space-y-2">
        {sheet.items.length === 0 && (
          <li className="text-sm text-stage-mute">아직 큐가 없습니다.</li>
        )}
        {sheet.items.map((item, idx) => (
          <li
            key={item.id}
            className="flex flex-wrap items-center gap-2 rounded border border-stage-line/80 bg-black/25 px-3 py-2 text-xs"
          >
            <span className="font-mono text-stage-accent">{idx + 1}</span>
            <span className="rounded bg-black/40 px-1.5 py-0.5 text-stage-mute">
              {item.kind === 'song' ? '곡' : '고정'}
            </span>
            <input
              className="min-w-[8rem] flex-1 rounded border border-stage-line bg-black/40 px-2 py-1 text-white"
              value={item.label}
              onChange={(e) => updateShowCue(item.id, { label: e.target.value })}
            />
            {item.kind === 'fixed' && (
              <select
                className="rounded border border-stage-line bg-black/40 px-2 py-1 text-white"
                value={item.lookId ?? 'house'}
                onChange={(e) =>
                  updateShowCue(item.id, { lookId: e.target.value })
                }
              >
                {FIXED_LOOK_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              className="rounded border border-stage-line px-2 py-1 text-white"
              onClick={() => moveShowCue(item.id, -1)}
            >
              위
            </button>
            <button
              type="button"
              className="rounded border border-stage-line px-2 py-1 text-white"
              onClick={() => moveShowCue(item.id, 1)}
            >
              아래
            </button>
            <button
              type="button"
              className="rounded border border-stage-line px-2 py-1 text-stage-mute"
              onClick={() => removeShowCue(item.id)}
            >
              삭제
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
