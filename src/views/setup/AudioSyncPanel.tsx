/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
import { useLightingStore } from '../../engine/store';
import type { AudioZone } from '../../audioSync/types';

const ZONE_LABEL: Record<AudioZone, string> = {
  KEY_LIGHT: '키 라이트',
  BACK_WASH: '백 워시',
  MOVING_HEAD: '무빙 헤드',
  FX_STROBE: 'FX 스트로브',
};

/** Setup 전용 — 음향 엔진 주소·구역 허용·효과 강도·펄스 상한 */
export default function AudioSyncPanel() {
  const settings = useLightingStore((s) => s.audioSyncSettings);
  const status = useLightingStore((s) => s.audioSyncStatus);
  const setSettings = useLightingStore((s) => s.setAudioSyncSettings);

  return (
    <section className="rounded-sm border border-stage-line bg-stage-panel/70 p-5">
      <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-stage-accent">
        음향 엔진 연동
      </h2>
      <p className="mt-2 text-xs text-stage-mute">
        Smart-Mix 조명 소켓에 붙습니다. 키 라이트는 항상 잠급니다.
      </p>
      <label className="mt-4 block text-xs text-stage-mute">
        연결 주소
        <input
          className="mt-1 w-full rounded-sm border border-stage-line bg-black/40 px-3 py-2 font-mono text-sm text-white"
          value={settings.url}
          placeholder="ws://192.168.0.15:9102"
          onChange={(e) => setSettings({ url: e.target.value })}
        />
      </label>
      <p className="mt-2 text-[11px] text-stage-mute">
        상태:{' '}
        {status.connection === 'connected'
          ? '연결됨'
          : status.connection === 'connecting'
            ? '연결 중'
            : '끊김'}
        {status.lastError ? ` · ${status.lastError}` : ''}
      </p>
      <div className="mt-4 grid gap-2">
        {(Object.keys(ZONE_LABEL) as AudioZone[]).map((zone) => {
          const locked = zone === 'KEY_LIGHT';
          const checked = locked ? false : settings.zoneAllow[zone];
          return (
            <label
              key={zone}
              className="flex items-center gap-2 text-sm text-white"
            >
              <input
                type="checkbox"
                checked={checked}
                disabled={locked}
                onChange={(e) =>
                  setSettings({
                    zoneAllow: {
                      ...settings.zoneAllow,
                      [zone]: e.target.checked,
                      KEY_LIGHT: false,
                    },
                  })
                }
              />
              <span>{ZONE_LABEL[zone]}</span>
              {locked && (
                <span className="text-[11px] text-stage-mute">잠금 · 오디오 반응 없음</span>
              )}
            </label>
          );
        })}
      </div>
      <label className="mt-4 block text-xs text-stage-mute">
        효과 강도 {Math.round(settings.effectStrength * 100)}%
        <input
          type="range"
          min={0}
          max={100}
          value={Math.round(settings.effectStrength * 100)}
          className="mt-1 w-full"
          onChange={(e) =>
            setSettings({ effectStrength: Number(e.target.value) / 100 })
          }
        />
      </label>
      <label className="mt-4 block text-xs text-stage-mute">
        펄스 최대 밝기 {settings.pulseMax}
        <input
          type="range"
          min={0}
          max={255}
          value={settings.pulseMax}
          className="mt-1 w-full"
          onChange={(e) => setSettings({ pulseMax: Number(e.target.value) })}
        />
      </label>
    </section>
  );
}
