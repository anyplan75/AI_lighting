import { useLightingStore } from '../../engine/store';
import {
  FIXTURE_CATEGORIES,
  MOUNT_ZONES,
} from '../../inventory/defaults';
import { presetForCategory } from '../../inventory/channelPresets';
import {
  newInventoryId,
  removeInventoryItem,
  upsertInventoryItem,
} from '../../inventory/jsonIo';
import type { FixtureCategory, MountZone } from '../../inventory/types';

export default function InventoryPanel() {
  const inventory = useLightingStore((s) => s.inventory);
  const setInventory = useLightingStore((s) => s.setInventory);

  const persist = (next: typeof inventory) => {
    setInventory(next);
  };

  const addItem = () => {
    const category: FixtureCategory = 'Wash';
    const map = presetForCategory(category);
    persist(
      upsertInventoryItem(inventory, {
        id: newInventoryId(),
        name: '새 장비',
        category,
        quantity: 1,
        channelCount: map.length,
        channelMap: map,
        preferredZones: ['Front'],
      }),
    );
  };

  return (
    <section className="rounded-sm border border-stage-line bg-stage-panel/70 p-5 lg:col-span-2">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-stage-accent">
            보유 장비 인벤토리
          </h2>
          <p className="mt-1 text-xs text-stage-mute">
            이름·카테고리·수량·DMX 채널맵·용도 구역 · 로컬 JSON 영구 저장
          </p>
        </div>
        <button
          type="button"
          onClick={addItem}
          className="rounded border border-stage-accent/50 bg-stage-accent/15 px-3 py-1.5 text-xs text-stage-accent"
        >
          장비 추가
        </button>
      </div>

      <ul className="mt-4 max-h-80 space-y-3 overflow-y-auto">
        {inventory.items.map((item) => (
          <li
            key={item.id}
            className="rounded border border-stage-line/80 bg-black/25 p-3"
          >
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <label className="text-[11px] text-stage-mute">
                장비명
                <input
                  className="mt-1 w-full rounded border border-stage-line bg-black/40 px-2 py-1.5 text-sm text-white"
                  value={item.name}
                  onChange={(e) =>
                    persist(
                      upsertInventoryItem(inventory, {
                        ...item,
                        name: e.target.value,
                      }),
                    )
                  }
                />
              </label>
              <label className="text-[11px] text-stage-mute">
                카테고리
                <select
                  className="mt-1 w-full rounded border border-stage-line bg-black/40 px-2 py-1.5 text-sm text-white"
                  value={item.category}
                  onChange={(e) => {
                    const category = e.target.value as FixtureCategory;
                    const channelMap = presetForCategory(category);
                    persist(
                      upsertInventoryItem(inventory, {
                        ...item,
                        category,
                        channelMap,
                        channelCount: channelMap.length,
                      }),
                    );
                  }}
                >
                  {FIXTURE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-[11px] text-stage-mute">
                수량
                <input
                  type="number"
                  min={0}
                  className="mt-1 w-full rounded border border-stage-line bg-black/40 px-2 py-1.5 text-sm text-white"
                  value={item.quantity}
                  onChange={(e) =>
                    persist(
                      upsertInventoryItem(inventory, {
                        ...item,
                        quantity: Math.max(0, Number(e.target.value) || 0),
                      }),
                    )
                  }
                />
              </label>
              <label className="text-[11px] text-stage-mute">
                DMX 채널 수
                <input
                  type="number"
                  min={1}
                  className="mt-1 w-full rounded border border-stage-line bg-black/40 px-2 py-1.5 text-sm text-white"
                  value={item.channelCount}
                  onChange={(e) =>
                    persist(
                      upsertInventoryItem(inventory, {
                        ...item,
                        channelCount: Math.max(1, Number(e.target.value) || 1),
                      }),
                    )
                  }
                />
              </label>
            </div>

            <div className="mt-2 flex flex-wrap gap-2">
              <span className="text-[11px] text-stage-mute">용도:</span>
              {MOUNT_ZONES.map((z) => {
                const on = item.preferredZones.includes(z);
                return (
                  <button
                    key={z}
                    type="button"
                    className={[
                      'rounded border px-2 py-0.5 text-[11px]',
                      on
                        ? 'border-stage-accent/60 bg-stage-accent/20 text-stage-accent'
                        : 'border-stage-line text-stage-mute',
                    ].join(' ')}
                    onClick={() => {
                      const preferredZones: MountZone[] = on
                        ? item.preferredZones.filter((x) => x !== z)
                        : [...item.preferredZones, z];
                      persist(
                        upsertInventoryItem(inventory, {
                          ...item,
                          preferredZones: preferredZones.length
                            ? preferredZones
                            : ['Front'],
                        }),
                      );
                    }}
                  >
                    {z}
                  </button>
                );
              })}
              <button
                type="button"
                className="ml-auto text-[11px] text-red-300/80 hover:text-red-200"
                onClick={() => persist(removeInventoryItem(inventory, item.id))}
              >
                삭제
              </button>
            </div>

            <p className="mt-2 font-mono text-[10px] leading-relaxed text-stage-mute">
              맵:{' '}
              {item.channelMap
                .map((c) => `${c.offset}:${c.role}`)
                .join(' · ') || '—'}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
