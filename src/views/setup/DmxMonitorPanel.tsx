import { useEffect, useMemo, useState } from 'react';
import { useLightingStore } from '../../engine/store';
import {
  getActiveArtNetProfile,
  getActivePatchSet,
} from '../../patch/storeFields';
import { buildUniverseBuffers } from '../../patch/universe';
import { normalizeProfile } from '../../patch/jsonIo';

/**
 * Setup 전용 — DMX 채널 값·Art-Net 송출 패킷 실시간 모니터.
 * Live UI에는 채널 주소를 노출하지 않는다.
 */
export default function DmxMonitorPanel() {
  const getOutput = useLightingStore((s) => s.getOutput);
  const patchSets = useLightingStore((s) => s.patchSets);
  const activePatchSetId = useLightingStore((s) => s.activePatchSetId);
  const artNetProfiles = useLightingStore((s) => s.artNetProfiles);
  const activeArtNetProfileId = useLightingStore((s) => s.activeArtNetProfileId);
  const outputRouting = useLightingStore((s) => s.outputRouting);
  const blackout = useLightingStore((s) => s.blackout);
  const safeLook = useLightingStore((s) => s.safeLook);
  const hold = useLightingStore((s) => s.hold);
  const masterDimmer = useLightingStore((s) => s.masterDimmer);
  const activeMode = useLightingStore((s) => s.activeMode);

  const [universeKey, setUniverseKey] = useState('1');
  const [tick, setTick] = useState(0);
  const [stats, setStats] = useState({
    frames: 0,
    packets: 0,
    lastError: null as string | null,
    destinations: [] as string[],
    profileName: '',
    packetBytes: 0,
    lastAt: 0,
  });

  useEffect(() => {
    const id = setInterval(() => {
      setTick((t) => t + 1);
      void window.aiLighting?.getBackendStatus?.().then((s) => {
        if (!s) return;
        const frame = s.artnetLastFrame;
        setStats({
          frames: s.artnetStats?.frames ?? 0,
          packets: s.artnetStats?.packets ?? 0,
          lastError: s.artnetStats?.lastError ?? null,
          destinations: frame?.destinations ?? [],
          profileName: frame?.profileName ?? '',
          packetBytes: frame?.packetBytes ?? 0,
          lastAt: frame?.at ?? 0,
        });
      });
    }, 250);
    return () => clearInterval(id);
  }, []);

  const channels = useMemo(() => {
    void tick;
    void blackout;
    void safeLook;
    void hold;
    void masterDimmer;
    void activeMode;
    const fields = {
      patchSets,
      activePatchSetId,
      artNetProfiles,
      activeArtNetProfileId,
      outputRouting,
      abletonProfiles: [],
      activeAbletonProfileId: '',
      resolumeProfiles: [],
      activeResolumeProfileId: '',
      titanProfiles: [],
      activeTitanProfileId: '',
      ma2Profiles: [],
      activeMa2ProfileId: '',
      lastInputSummary: '',
    };
    const patch = getActivePatchSet(fields);
    const values = getOutput();
    const buffers = buildUniverseBuffers(patch, values);
    const u = Number(universeKey) || 1;
    const buf = buffers.get(u) ?? new Uint8Array(512);
    const rows: Array<{
      ch: number;
      value: number;
      fixture: string;
      role: string;
    }> = [];
    for (const fx of patch.fixtures) {
      if (fx.universe !== u) continue;
      for (const ch of fx.channels) {
        if (ch.role === 'virtualDimmer') continue;
        const dmx = fx.address - 1 + ch.offset;
        if (dmx < 0 || dmx >= 512) continue;
        rows.push({
          ch: dmx + 1,
          value: buf[dmx] ?? 0,
          fixture: fx.name || fx.id,
          role: ch.role,
        });
      }
    }
    rows.sort((a, b) => a.ch - b.ch);
    return { rows, nonZero: [...buf].filter((v) => v > 0).length, patch };
  }, [
    tick,
    getOutput,
    patchSets,
    activePatchSetId,
    artNetProfiles,
    activeArtNetProfileId,
    outputRouting,
    universeKey,
    blackout,
    safeLook,
    hold,
    masterDimmer,
    activeMode,
  ]);

  const profile = normalizeProfile(
    getActiveArtNetProfile({
      patchSets,
      activePatchSetId,
      artNetProfiles,
      activeArtNetProfileId,
      outputRouting,
      abletonProfiles: [],
      activeAbletonProfileId: '',
      resolumeProfiles: [],
      activeResolumeProfileId: '',
      titanProfiles: [],
      activeTitanProfileId: '',
      ma2Profiles: [],
      activeMa2ProfileId: '',
      lastInputSummary: '',
    }),
  );

  const universes = useMemo(() => {
    const set = new Set(
      channels.patch.fixtures.map((f) => String(f.universe)),
    );
    if (set.size === 0) set.add('1');
    return [...set].sort();
  }, [channels.patch]);

  return (
    <section className="rounded-sm border border-stage-line bg-stage-panel/70 p-5 lg:col-span-2">
      <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-stage-accent">
        DMX · Art-Net 모니터
      </h2>
      <p className="mt-2 text-xs text-stage-mute">
        Setup 전용 실시간 채널·패킷 상태. Live에는 채널 주소를 보여 주지
        않습니다.
      </p>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="프레임" value={String(stats.frames)} />
        <Stat label="패킷" value={String(stats.packets)} />
        <Stat
          label="최근 패킷 바이트"
          value={stats.packetBytes ? String(stats.packetBytes) : '—'}
        />
        <Stat
          label="비제로 채널"
          value={`${channels.nonZero} / 512`}
        />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-stage-mute">
        <span>
          프로파일: {stats.profileName || profile.name} · FPS {profile.fps} ·{' '}
          {outputRouting.mode}
        </span>
        <span>
          목적지:{' '}
          {stats.destinations.length
            ? stats.destinations.join(', ')
            : profile.transport === 'broadcast'
              ? profile.broadcastAddress
              : profile.unicastIps.join(', ')}
        </span>
        {stats.lastError && (
          <span className="text-amber-300">오류: {stats.lastError}</span>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <label className="text-xs text-stage-mute">
          Universe
          <select
            className="ml-2 rounded border border-stage-line bg-black/40 px-2 py-1 text-sm text-white"
            value={universeKey}
            onChange={(e) => setUniverseKey(e.target.value)}
          >
            {universes.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </label>
        <span className="text-[11px] text-stage-mute/80">
          우선순위{' '}
          {[
            blackout && 'BO',
            safeLook && 'SAFE',
            hold && 'HOLD',
            `M${activeMode === 'timeline' ? 1 : activeMode === 'section' ? 2 : 3}`,
            `dim ${(masterDimmer * 100).toFixed(0)}%`,
          ]
            .filter(Boolean)
            .join(' · ')}
        </span>
      </div>

      <div className="mt-3 max-h-64 overflow-auto rounded border border-stage-line/80">
        <table className="w-full text-left text-xs">
          <thead className="sticky top-0 bg-black/70 text-stage-mute">
            <tr>
              <th className="px-2 py-1.5 font-medium">Ch</th>
              <th className="px-2 py-1.5 font-medium">값</th>
              <th className="px-2 py-1.5 font-medium">픽스처</th>
              <th className="px-2 py-1.5 font-medium">역할</th>
              <th className="px-2 py-1.5 font-medium">바</th>
            </tr>
          </thead>
          <tbody>
            {channels.rows.length === 0 && (
              <tr>
                <td
                  colSpan={5}
                  className="px-2 py-4 text-center text-stage-mute"
                >
                  이 유니버스에 패치된 채널이 없습니다.
                </td>
              </tr>
            )}
            {channels.rows.map((row) => (
              <tr
                key={`${row.fixture}-${row.ch}`}
                className="border-t border-stage-line/40 text-white/90"
              >
                <td className="px-2 py-1 font-mono">{row.ch}</td>
                <td className="px-2 py-1 font-mono">{row.value}</td>
                <td className="px-2 py-1">{row.fixture}</td>
                <td className="px-2 py-1 text-stage-mute">{row.role}</td>
                <td className="px-2 py-1">
                  <div className="h-1.5 w-24 overflow-hidden rounded bg-black/50">
                    <div
                      className="h-full bg-stage-accent/80"
                      style={{ width: `${(row.value / 255) * 100}%` }}
                    />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-stage-line/70 bg-black/30 px-3 py-2">
      <p className="text-[10px] uppercase tracking-wider text-stage-mute">
        {label}
      </p>
      <p className="mt-0.5 font-mono text-sm text-white">{value}</p>
    </div>
  );
}
