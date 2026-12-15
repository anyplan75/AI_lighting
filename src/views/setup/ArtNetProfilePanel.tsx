import { useLightingStore } from '../../engine/store';
import { normalizeProfile } from '../../patch/jsonIo';
import type { ArtNetProfile } from '../../patch/types';

export default function ArtNetProfilePanel() {
  const profiles = useLightingStore((s) => s.artNetProfiles);
  const activeId = useLightingStore((s) => s.activeArtNetProfileId);
  const setActive = useLightingStore((s) => s.setActiveArtNetProfile);
  const upsert = useLightingStore((s) => s.upsertArtNetProfile);
  const patchSets = useLightingStore((s) => s.patchSets);

  const active = profiles.find((p) => p.id === activeId) ?? profiles[0];

  if (!active) return null;

  const update = (patch: Partial<ArtNetProfile>) => {
    upsert(normalizeProfile({ ...active, ...patch }));
  };

  return (
    <section className="rounded-xl border border-stage-line bg-stage-panel/70 p-5">
      <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-stage-accent">
        Art-Net 프로파일
      </h2>
      <p className="mt-1 text-xs text-stage-mute">
        유니캐스트 IP 목록 / 브로드캐스트 · FPS 30–44 · ArtSync · Net/Subnet/Universe ·
        패치 세트
      </p>

      <label className="mt-4 block text-xs text-stage-mute">
        활성 프로파일
        <select
          className="mt-1 w-full rounded border border-stage-line bg-black/40 px-3 py-2 text-sm text-white"
          value={active.id}
          onChange={(e) => setActive(e.target.value)}
        >
          {profiles.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>

      <label className="mt-3 block text-xs text-stage-mute">
        이름
        <input
          className="mt-1 w-full rounded border border-stage-line bg-black/40 px-3 py-2 text-sm text-white"
          value={active.name}
          onChange={(e) => update({ name: e.target.value })}
        />
      </label>

      <label className="mt-3 block text-xs text-stage-mute">
        전송
        <select
          className="mt-1 w-full rounded border border-stage-line bg-black/40 px-3 py-2 text-sm text-white"
          value={active.transport}
          onChange={(e) =>
            update({ transport: e.target.value as ArtNetProfile['transport'] })
          }
        >
          <option value="unicast">유니캐스트</option>
          <option value="broadcast">브로드캐스트</option>
        </select>
      </label>

      {active.transport === 'unicast' ? (
        <label className="mt-3 block text-xs text-stage-mute">
          대상 IP (쉼표 구분)
          <input
            className="mt-1 w-full rounded border border-stage-line bg-black/40 px-3 py-2 text-sm text-white"
            value={active.unicastIps.join(', ')}
            onChange={(e) =>
              update({
                unicastIps: e.target.value
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean),
              })
            }
          />
        </label>
      ) : (
        <label className="mt-3 block text-xs text-stage-mute">
          브로드캐스트 주소
          <input
            className="mt-1 w-full rounded border border-stage-line bg-black/40 px-3 py-2 text-sm text-white"
            value={active.broadcastAddress}
            onChange={(e) => update({ broadcastAddress: e.target.value })}
          />
        </label>
      )}

      <label className="mt-3 block text-xs text-stage-mute">
        FPS ({active.fps})
        <input
          type="range"
          min={30}
          max={44}
          className="mt-1 w-full"
          value={active.fps}
          onChange={(e) => update({ fps: Number(e.target.value) })}
        />
      </label>

      <label className="mt-3 flex items-center gap-2 text-xs text-stage-mute">
        <input
          type="checkbox"
          checked={active.artSync}
          onChange={(e) => update({ artSync: e.target.checked })}
        />
        ArtSync
      </label>

      <div className="mt-3 grid grid-cols-3 gap-2">
        <NumField
          label="Net"
          value={active.address.net}
          min={0}
          max={127}
          onChange={(net) => update({ address: { ...active.address, net } })}
        />
        <NumField
          label="Subnet"
          value={active.address.subnet}
          min={0}
          max={15}
          onChange={(subnet) =>
            update({ address: { ...active.address, subnet } })
          }
        />
        <NumField
          label="Universe"
          value={active.address.universe}
          min={0}
          max={15}
          onChange={(universe) =>
            update({ address: { ...active.address, universe } })
          }
        />
      </div>

      <label className="mt-3 block text-xs text-stage-mute">
        패치 세트
        <select
          className="mt-1 w-full rounded border border-stage-line bg-black/40 px-3 py-2 text-sm text-white"
          value={active.patchSetId}
          onChange={(e) => update({ patchSetId: e.target.value })}
        >
          {patchSets.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
    </section>
  );
}

function NumField({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
}) {
  return (
    <label className="block text-xs text-stage-mute">
      {label}
      <input
        type="number"
        min={min}
        max={max}
        className="mt-1 w-full rounded border border-stage-line bg-black/40 px-2 py-2 text-sm text-white"
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  );
}
