/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
import { useRef, useState } from 'react';
import { useLightingStore } from '../../engine/store';
import type { ConsoleTarget, OutputMode } from '../../patch/types';
import { TitanOutputAdapter } from '../../io/outputs/titan';
import { Ma2OutputAdapter } from '../../io/outputs/ma2';
import { importPatchAuto } from '../../io/ma2/importPatch';
import {
  importCuesAuto,
  importedCuesToShowItems,
} from '../../io/ma2/importCues';
import {
  parseMa2CueListText,
  parseMa2FixtureListText,
} from '../../io/ma2/telnetParse';
import {
  createEmptyShowCueSheet,
  type ShowCueSheetState,
} from '../../cues/showCueSheet';

export default function IoRoutingPanel() {
  const outputRouting = useLightingStore((s) => s.outputRouting);
  const setOutputRouting = useLightingStore((s) => s.setOutputRouting);
  const abletonProfiles = useLightingStore((s) => s.abletonProfiles);
  const activeAbletonProfileId = useLightingStore((s) => s.activeAbletonProfileId);
  const setActiveAbletonProfile = useLightingStore(
    (s) => s.setActiveAbletonProfile,
  );
  const upsertAbleton = useLightingStore((s) => s.upsertAbletonProfile);
  const resolumeProfiles = useLightingStore((s) => s.resolumeProfiles);
  const activeResolumeProfileId = useLightingStore(
    (s) => s.activeResolumeProfileId,
  );
  const setActiveResolumeProfile = useLightingStore(
    (s) => s.setActiveResolumeProfile,
  );
  const upsertResolume = useLightingStore((s) => s.upsertResolumeProfile);
  const titanProfiles = useLightingStore((s) => s.titanProfiles);
  const activeTitanProfileId = useLightingStore((s) => s.activeTitanProfileId);
  const setActiveTitanProfile = useLightingStore((s) => s.setActiveTitanProfile);
  const upsertTitan = useLightingStore((s) => s.upsertTitanProfile);
  const ma2Profiles = useLightingStore((s) => s.ma2Profiles);
  const activeMa2ProfileId = useLightingStore((s) => s.activeMa2ProfileId);
  const setActiveMa2Profile = useLightingStore((s) => s.setActiveMa2Profile);
  const upsertMa2 = useLightingStore((s) => s.upsertMa2Profile);
  const lastInputSummary = useLightingStore((s) => s.lastInputSummary);
  const artNetFollowEnabled = useLightingStore((s) => s.artNetFollowEnabled);
  const setArtNetFollowEnabled = useLightingStore(
    (s) => s.setArtNetFollowEnabled,
  );
  const artNetFollowSourceIp = useLightingStore((s) => s.artNetFollowSourceIp);
  const setArtNetFollowSourceIp = useLightingStore(
    (s) => s.setArtNetFollowSourceIp,
  );
  const ma2StatusSummary = useLightingStore((s) => s.ma2StatusSummary);
  const upsertPatchSet = useLightingStore((s) => s.upsertPatchSet);
  const setActivePatchSet = useLightingStore((s) => s.setActivePatchSet);
  const showCueSheet = useLightingStore((s) => s.showCueSheet);
  const setShowCueSheet = useLightingStore((s) => s.setShowCueSheet);
  const applyMa2Endpoints = useLightingStore((s) => s.applyMa2Endpoints);

  const [consoleLog, setConsoleLog] = useState('—');
  const patchFileRef = useRef<HTMLInputElement>(null);
  const cueFileRef = useRef<HTMLInputElement>(null);

  const titan = titanProfiles.find((p) => p.id === activeTitanProfileId);
  const ma2 = ma2Profiles.find((p) => p.id === activeMa2ProfileId);

  const testTitan = async () => {
    if (!titan) return;
    const adapter = new TitanOutputAdapter(titan);
    await adapter.connect();
    const ok = await adapter.fireCue({ userNumber: 1, level: 1 });
    if (titan.transport === 'webapi') {
      const remote = await window.aiLighting?.fireTitanCue?.(1, 1);
      setConsoleLog(
        `Titan WebAPI local=${ok} remote=${remote?.detail ?? 'n/a'}`,
      );
    } else {
      setConsoleLog(`Titan ${titan.transport}: ${adapter.getStatus().detail}`);
    }
    await adapter.disconnect();
  };

  const testMa2 = async () => {
    if (!ma2) return;
    applyMa2Endpoints();
    const adapter = new Ma2OutputAdapter(ma2);
    adapter.connect();
    const result = adapter.gotoCue(1, 1);
    if (ma2.transport === 'telnet') {
      const line = adapter.drainTelnet()[0] ?? 'Goto Cue 1 1';
      const remote = await window.aiLighting?.sendMa2Telnet?.(line);
      setConsoleLog(`MA2 Telnet: ${result.detail} / ${remote?.detail ?? 'n/a'}`);
    } else if (ma2.transport === 'osc') {
      const msg = adapter.drainOsc()[0];
      if (msg) {
        const remote = await window.aiLighting?.sendMa2Osc?.(
          msg.address,
          msg.args,
        );
        setConsoleLog(`MA2 OSC: ${remote?.detail ?? result.detail}`);
      }
    } else {
      setConsoleLog(`MA2 ${ma2.transport}: ${adapter.getStatus().detail}`);
    }
    adapter.disconnect();
  };

  const loginMa2 = async () => {
    applyMa2Endpoints();
    const remote = await window.aiLighting?.ma2LoginAndRun?.();
    setConsoleLog(
      `MA2 Login: ${remote?.detail ?? 'n/a'} (${(remote?.response ?? '').slice(0, 80)})`,
    );
  };

  const queryMa2Cues = async () => {
    applyMa2Endpoints();
    // List 형식은 콘솔 버전에 따라 다름 — 응답을 파서로 최대한 추출
    const remote = await window.aiLighting?.ma2LoginAndRun?.(
      'List Cue 1 Thru',
    );
    const parsed = parseMa2CueListText(remote?.response ?? '');
    if (parsed.cues.length) {
      const items = importedCuesToShowItems(parsed.cues);
      const base: ShowCueSheetState =
        showCueSheet?.items?.length
          ? showCueSheet
          : createEmptyShowCueSheet();
      setShowCueSheet({
        ...base,
        items: [...base.items, ...items],
      });
      setConsoleLog(
        `Telnet 큐 ${parsed.cues.length}개 추가${parsed.warnings[0] ? ` · ${parsed.warnings[0]}` : ''}`,
      );
    } else {
      setConsoleLog(
        `Telnet 큐 없음: ${remote?.detail ?? ''} ${parsed.warnings.join('; ')}`,
      );
    }
  };

  const queryMa2Fixtures = async () => {
    applyMa2Endpoints();
    const remote = await window.aiLighting?.ma2LoginAndRun?.(
      'List Fixture Thru',
    );
    const parsed = parseMa2FixtureListText(remote?.response ?? '');
    if (!parsed.fixtures.length) {
      setConsoleLog(
        `Telnet 픽스처 없음: ${remote?.detail ?? ''} ${parsed.warnings.join('; ')}`,
      );
      return;
    }
    const id = `ma2-telnet-${Date.now()}`;
    const patchSet = {
      id,
      name: 'MA2 Telnet Fixtures',
      updatedAt: new Date().toISOString(),
      fixtures: parsed.fixtures.map((f, i) => ({
        id: `ma2-fx-${f.fixtureId ?? i + 1}`,
        name: f.name,
        universe: f.universe ?? 1,
        address: f.address ?? i * 10 + 1,
        channels: [
          { offset: 0, role: 'dimmer' as const, label: 'Dim' },
          { offset: 1, role: 'R' as const, label: 'R' },
          { offset: 2, role: 'G' as const, label: 'G' },
          { offset: 3, role: 'B' as const, label: 'B' },
        ],
        position: {
          x: 0.1 + (i % 8) * 0.1,
          y: 0.3,
        },
      })),
    };
    upsertPatchSet(patchSet);
    setActivePatchSet(id);
    setConsoleLog(`Telnet 픽스처 ${parsed.fixtures.length}개 → 패치 ${id}`);
  };

  const onPatchFile = async (file: File | null) => {
    if (!file) return;
    const text = await file.text();
    const result = importPatchAuto(text, file.name);
    if (!result.ok) {
      setConsoleLog(`패치 임포트 실패: ${result.error}`);
      return;
    }
    upsertPatchSet(result.patchSet);
    setActivePatchSet(result.patchSet.id);
    setConsoleLog(
      `패치 ${result.patchSet.fixtures.length}대 임포트${result.warnings[0] ? ` · ${result.warnings[0]}` : ''}`,
    );
  };

  const onCueFile = async (file: File | null) => {
    if (!file) return;
    const text = await file.text();
    const result = importCuesAuto(text, file.name);
    if (!result.ok) {
      setConsoleLog(`큐 임포트 실패: ${result.error}`);
      return;
    }
    const items = importedCuesToShowItems(result.cues);
    const base =
      showCueSheet?.items?.length
        ? showCueSheet
        : createEmptyShowCueSheet();
    setShowCueSheet({ ...base, items: [...base.items, ...items] });
    setConsoleLog(`큐 ${result.cues.length}개 추가`);
  };

  return (
    <section className="rounded-sm border border-stage-line bg-stage-panel/70 p-5 lg:col-span-2">
      <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-stage-accent">
        인풋 · 아웃풋 라우팅
      </h2>
      <p className="mt-1 text-xs text-stage-mute">
        Ableton·Resolume·Titan·MA2 · Art-Net 따라가기 · 패치/큐 임포트 (Setup 전용)
      </p>

      <div className="mt-4 grid gap-4 md:grid-cols-3">
        <div>
          <h3 className="text-xs font-semibold text-white">출력 모드</h3>
          <div className="mt-2 flex flex-col gap-2">
            {(
              [
                ['direct', 'Direct Art-Net'],
                ['console', '콘솔 연동'],
                ['parallel', '병행 (Art-Net+콘솔)'],
              ] as Array<[OutputMode, string]>
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => setOutputRouting({ mode })}
                className={[
                  'rounded border px-3 py-2 text-left text-sm',
                  outputRouting.mode === mode
                    ? 'border-stage-accent bg-stage-accent/15 text-white'
                    : 'border-stage-line text-stage-mute',
                ].join(' ')}
              >
                {label}
              </button>
            ))}
          </div>
          <label className="mt-3 block text-xs text-stage-mute">
            콘솔 대상
            <select
              className="mt-1 w-full rounded border border-stage-line bg-black/40 px-3 py-2 text-sm text-white"
              value={outputRouting.consoleTarget}
              onChange={(e) =>
                setOutputRouting({
                  consoleTarget: e.target.value as ConsoleTarget,
                })
              }
            >
              <option value="none">없음</option>
              <option value="titan">Avolites Titan</option>
              <option value="ma2">grandMA2</option>
            </select>
          </label>

          <h3 className="mt-4 text-xs font-semibold text-white">
            Art-Net 따라가기 (MA2 라이브)
          </h3>
          <label className="mt-2 flex items-center gap-2 text-xs text-stage-mute">
            <input
              type="checkbox"
              checked={artNetFollowEnabled}
              onChange={(e) => setArtNetFollowEnabled(e.target.checked)}
            />
            수신 ON → 엔진 external 레이어 (Override 아래 · Mode 위)
          </label>
          <label className="mt-2 block text-xs text-stage-mute">
            소스 IP (비우면 전체)
            <input
              className="mt-1 w-full rounded border border-stage-line bg-black/40 px-2 py-1.5 text-sm text-white"
              value={artNetFollowSourceIp}
              placeholder="예: MA2 콘솔 IP"
              onChange={(e) => setArtNetFollowSourceIp(e.target.value)}
            />
          </label>
          <p className="mt-2 text-[11px] text-stage-mute">
            최근 인풋: {lastInputSummary}
          </p>
        </div>

        <div>
          <h3 className="text-xs font-semibold text-white">Ableton 인풋</h3>
          <select
            className="mt-2 w-full rounded border border-stage-line bg-black/40 px-3 py-2 text-sm text-white"
            value={activeAbletonProfileId}
            onChange={(e) => setActiveAbletonProfile(e.target.value)}
          >
            {abletonProfiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.transport})
              </option>
            ))}
          </select>
          {abletonProfiles.map((p) =>
            p.id === activeAbletonProfileId ? (
              <label
                key={p.id}
                className="mt-2 flex items-center gap-2 text-xs text-stage-mute"
              >
                <input
                  type="checkbox"
                  checked={p.enabled}
                  onChange={(e) =>
                    upsertAbleton({ ...p, enabled: e.target.checked })
                  }
                />
                활성 · OSC :{p.oscPort}
              </label>
            ) : null,
          )}

          <h3 className="mt-4 text-xs font-semibold text-white">Resolume 인풋</h3>
          <select
            className="mt-2 w-full rounded border border-stage-line bg-black/40 px-3 py-2 text-sm text-white"
            value={activeResolumeProfileId}
            onChange={(e) => setActiveResolumeProfile(e.target.value)}
          >
            {resolumeProfiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.transport})
              </option>
            ))}
          </select>
          {resolumeProfiles.map((p) =>
            p.id === activeResolumeProfileId ? (
              <label
                key={p.id}
                className="mt-2 flex items-center gap-2 text-xs text-stage-mute"
              >
                <input
                  type="checkbox"
                  checked={p.enabled}
                  onChange={(e) =>
                    upsertResolume({ ...p, enabled: e.target.checked })
                  }
                />
                활성 · :{p.oscPort}
              </label>
            ) : null,
          )}
        </div>

        <div>
          <h3 className="text-xs font-semibold text-white">Titan 슬롯</h3>
          <select
            className="mt-2 w-full rounded border border-stage-line bg-black/40 px-3 py-2 text-sm text-white"
            value={activeTitanProfileId}
            onChange={(e) => setActiveTitanProfile(e.target.value)}
          >
            {titanProfiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.transport})
              </option>
            ))}
          </select>
          {titan && (
            <label className="mt-2 block text-xs text-stage-mute">
              Base URL
              <input
                className="mt-1 w-full rounded border border-stage-line bg-black/40 px-2 py-1.5 text-sm text-white"
                value={titan.baseUrl}
                onChange={(e) =>
                  upsertTitan({ ...titan, baseUrl: e.target.value })
                }
              />
            </label>
          )}
          <button
            type="button"
            onClick={() => void testTitan()}
            className="mt-2 rounded border border-stage-line px-3 py-1.5 text-xs text-white hover:border-stage-accent"
          >
            Titan 테스트 Fire Cue 1
          </button>

          <h3 className="mt-4 text-xs font-semibold text-white">MA2 슬롯</h3>
          <select
            className="mt-2 w-full rounded border border-stage-line bg-black/40 px-3 py-2 text-sm text-white"
            value={activeMa2ProfileId}
            onChange={(e) => setActiveMa2Profile(e.target.value)}
          >
            {ma2Profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.transport})
              </option>
            ))}
          </select>
          {ma2 && (
            <>
              <label className="mt-2 block text-xs text-stage-mute">
                Host (실제 Telnet/OSC 송신 IP)
                <input
                  className="mt-1 w-full rounded border border-stage-line bg-black/40 px-2 py-1.5 text-sm text-white"
                  value={ma2.host}
                  onChange={(e) =>
                    upsertMa2({ ...ma2, host: e.target.value })
                  }
                  onBlur={() => applyMa2Endpoints()}
                />
              </label>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <label className="block text-xs text-stage-mute">
                  Telnet
                  <input
                    className="mt-1 w-full rounded border border-stage-line bg-black/40 px-2 py-1.5 text-sm text-white"
                    type="number"
                    value={ma2.telnetPort}
                    onChange={(e) =>
                      upsertMa2({
                        ...ma2,
                        telnetPort: Number(e.target.value) || 30000,
                      })
                    }
                    onBlur={() => applyMa2Endpoints()}
                  />
                </label>
                <label className="block text-xs text-stage-mute">
                  OSC
                  <input
                    className="mt-1 w-full rounded border border-stage-line bg-black/40 px-2 py-1.5 text-sm text-white"
                    type="number"
                    value={ma2.oscPort}
                    onChange={(e) =>
                      upsertMa2({
                        ...ma2,
                        oscPort: Number(e.target.value) || 8000,
                      })
                    }
                    onBlur={() => applyMa2Endpoints()}
                  />
                </label>
              </div>
            </>
          )}
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void testMa2()}
              className="rounded border border-stage-line px-3 py-1.5 text-xs text-white hover:border-stage-accent"
            >
              Goto Cue 테스트
            </button>
            <button
              type="button"
              onClick={() => void loginMa2()}
              className="rounded border border-stage-line px-3 py-1.5 text-xs text-white hover:border-stage-accent"
            >
              Login (.env)
            </button>
          </div>
          <p className="mt-2 text-[11px] text-stage-mute">
            MA2 상태: {ma2StatusSummary}
          </p>

          <h3 className="mt-4 text-xs font-semibold text-white">
            패치 · 큐 임포트
          </h3>
          <p className="mt-1 text-[11px] text-stage-mute">
            .show 바이너리는 불가. JSON/CSV 또는 Telnet List.
          </p>
          <input
            ref={patchFileRef}
            type="file"
            accept=".json,.csv,.txt"
            className="hidden"
            onChange={(e) => void onPatchFile(e.target.files?.[0] ?? null)}
          />
          <input
            ref={cueFileRef}
            type="file"
            accept=".json,.csv,.txt"
            className="hidden"
            onChange={(e) => void onCueFile(e.target.files?.[0] ?? null)}
          />
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => patchFileRef.current?.click()}
              className="rounded border border-stage-line px-3 py-1.5 text-xs text-white hover:border-stage-accent"
            >
              패치 파일
            </button>
            <button
              type="button"
              onClick={() => cueFileRef.current?.click()}
              className="rounded border border-stage-line px-3 py-1.5 text-xs text-white hover:border-stage-accent"
            >
              큐 파일
            </button>
            <button
              type="button"
              onClick={() => void queryMa2Fixtures()}
              className="rounded border border-stage-line px-3 py-1.5 text-xs text-white hover:border-stage-accent"
            >
              Telnet 픽스처
            </button>
            <button
              type="button"
              onClick={() => void queryMa2Cues()}
              className="rounded border border-stage-line px-3 py-1.5 text-xs text-white hover:border-stage-accent"
            >
              Telnet 큐
            </button>
          </div>
          <p className="mt-3 font-mono text-[11px] text-stage-mute">{consoleLog}</p>
        </div>
      </div>
    </section>
  );
}
