/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 *
 * 스마트 큐 허브가 전달하는 스마트 스코어의 곡 소식.
 * 스마트 큐 저장소의 shared/protocol.ts와 같은 모양입니다.
 */

/** 곡의 박 표. 곡이 바뀌거나 박자를 고칠 때 옵니다. */
export interface SongMap {
  type: 'SONG_MAP';
  songId: string;
  /** 고칠 때마다 늘어납니다 */
  mapVersion: number;
  title: string;
  durationSec: number;
  bpm: number;
  /** 모든 박. position은 마디 안의 순서이며 1이 첫 박 */
  beats: { timeSec: number; position: number }[];
  meters: { timeSec: number; numerator: number; denominator: number }[];
  sections: { id: string; cueId: string | null; timeSec: number; label: string }[];
}

/** 재생 상태. 허브 시각이 hubTimeMs일 때 곡의 positionSec초가 들립니다. */
export interface SongState {
  type: 'SONG_STATE';
  songId: string;
  mapVersion: number;
  playing: boolean;
  hubTimeMs: number;
  positionSec: number;
  rate: number;
  loop: { startSec: number; endSec: number } | null;
  bpm: number;
  meter: { numerator: number; denominator: number };
  bar: number;
  beat: number | null;
}
