import type { PatchFixture, PatchSet } from '../patch/types';
import { roleToChannelKind } from '../patch/types';
import type { ChannelValue, OverridePad } from '../engine/types';
import type { PlacementItem, PlacementRole } from '../inventory/types';

function cv(
  fixtureId: string,
  channel: number,
  kind: ChannelValue['kind'],
  value: number,
  changedAt = 1,
): ChannelValue {
  return { fixtureId, channel, kind, value, changedAt };
}

function fixturesByRole(
  fixtures: PatchFixture[],
  roleMap: Map<string, PlacementRole>,
  roles: PlacementRole[],
): PatchFixture[] {
  return fixtures.filter((fx) => {
    const role = roleMap.get(fx.id) ?? inferRoleFromGroup(fx.group);
    return roles.includes(role);
  });
}

function inferRoleFromGroup(group?: string): PlacementRole {
  const g = (group ?? '').toLowerCase();
  if (g.includes('strobe')) return 'strobe';
  if (g.includes('blind')) return 'blinder';
  if (g.includes('beam') || g.includes('effect')) return 'effect';
  if (g.includes('floor') || g.includes('bar')) return 'floor';
  if (g.includes('spot') || g.includes('key')) return 'key';
  if (g.includes('par') || g.includes('accent')) return 'accent';
  return 'wash';
}

function dimmerOffset(fx: PatchFixture): number | null {
  const d = fx.channels.find(
    (c) => c.role === 'dimmer' || c.role === 'virtualDimmer',
  );
  return d ? d.offset : null;
}

function colorOffsets(fx: PatchFixture): number[] {
  return fx.channels
    .filter((c) => ['R', 'G', 'B', 'W', 'A'].includes(c.role))
    .map((c) => c.offset);
}

function strobeOffset(fx: PatchFixture): number | null {
  const s = fx.channels.find((c) => c.role === 'strobe');
  return s ? s.offset : null;
}

function panTilt(fx: PatchFixture): { pan: number | null; tilt: number | null } {
  return {
    pan: fx.channels.find((c) => c.role === 'pan')?.offset ?? null,
    tilt: fx.channels.find((c) => c.role === 'tilt')?.offset ?? null,
  };
}

function warmColors(fx: PatchFixture, dim: number, t = 1): ChannelValue[] {
  const out: ChannelValue[] = [];
  const d = dimmerOffset(fx);
  if (d !== null) {
    const kind = roleToChannelKind(
      fx.channels.find((c) => c.offset === d)!.role,
    );
    out.push(cv(fx.id, d, kind, dim, t));
  }
  const cols = colorOffsets(fx);
  // R G B (W)
  if (cols[0] !== undefined) out.push(cv(fx.id, cols[0], 'color', 255, t));
  if (cols[1] !== undefined) out.push(cv(fx.id, cols[1], 'color', 210, t));
  if (cols[2] !== undefined) out.push(cv(fx.id, cols[2], 'color', 160, t));
  if (cols[3] !== undefined) out.push(cv(fx.id, cols[3], 'color', 40, t));
  return out;
}

/**
 * 배치 역할 → SAFE LOOK / 오버라이드 / 모드 베이스 값 자동 생성.
 * Live UI는 건드리지 않고 엔진 스토어에만 주입한다.
 */
export interface SceneMappingResult {
  safeLookValues: ChannelValue[];
  overridePads: OverridePad[];
  modeBaseValues: {
    timeline: ChannelValue[];
    section: ChannelValue[];
    reactive: ChannelValue[];
  };
  /** 모드3 반응 타겟 그룹 */
  reactiveTargetGroups: Array<{
    role: PlacementRole;
    fixtureIds: string[];
  }>;
}

export function buildSceneMapping(
  patch: PatchSet,
  placements: PlacementItem[],
): SceneMappingResult {
  const roleMap = new Map<string, PlacementRole>();
  for (const p of placements) {
    if (p.fromInventory) roleMap.set(p.id, p.role);
  }
  // 패치 fixture id는 apply 시 placement id와 동일하게 맞춤
  for (const fx of patch.fixtures) {
    if (!roleMap.has(fx.id)) {
      roleMap.set(fx.id, inferRoleFromGroup(fx.group));
    }
  }

  const washes = fixturesByRole(patch.fixtures, roleMap, ['wash', 'accent']);
  const keys = fixturesByRole(patch.fixtures, roleMap, ['key']);
  const floors = fixturesByRole(patch.fixtures, roleMap, ['floor']);
  const strobes = fixturesByRole(patch.fixtures, roleMap, [
    'strobe',
    'blinder',
  ]);
  const effects = fixturesByRole(patch.fixtures, roleMap, ['effect']);
  const all = patch.fixtures;

  const safeLookValues: ChannelValue[] = [];
  for (const fx of washes) safeLookValues.push(...warmColors(fx, 180));
  for (const fx of keys) {
    safeLookValues.push(...warmColors(fx, 120));
    const pt = panTilt(fx);
    if (pt.pan !== null) safeLookValues.push(cv(fx.id, pt.pan, 'pan', 128));
    if (pt.tilt !== null) safeLookValues.push(cv(fx.id, pt.tilt, 'tilt', 100));
  }
  for (const fx of floors) safeLookValues.push(...warmColors(fx, 140));

  const timeline: ChannelValue[] = [];
  for (const fx of washes) {
    const d = dimmerOffset(fx);
    if (d !== null) {
      timeline.push(
        cv(fx.id, d, roleToChannelKind(fx.channels.find((c) => c.offset === d)!.role), 200, 10),
      );
    }
    const cols = colorOffsets(fx);
    if (cols[0] !== undefined) timeline.push(cv(fx.id, cols[0], 'color', 40, 10));
    if (cols[1] !== undefined) timeline.push(cv(fx.id, cols[1], 'color', 80, 10));
    if (cols[2] !== undefined) timeline.push(cv(fx.id, cols[2], 'color', 255, 10));
  }
  for (const fx of keys) {
    const d = dimmerOffset(fx);
    if (d !== null) timeline.push(cv(fx.id, d, 'dimmer', 255, 10));
  }

  const section: ChannelValue[] = [];
  for (const fx of washes) section.push(...warmColors(fx, 140, 20));
  for (const fx of keys) {
    const d = dimmerOffset(fx);
    if (d !== null) section.push(cv(fx.id, d, 'dimmer', 180, 20));
  }

  // 모드3: 워시·스트로브·이펙트를 반응 타겟으로
  const reactive: ChannelValue[] = [];
  const reactiveTargets = [...washes, ...strobes, ...effects, ...floors];
  const seen = new Set<string>();
  for (const fx of reactiveTargets) {
    if (seen.has(fx.id)) continue;
    seen.add(fx.id);
    const d = dimmerOffset(fx);
    if (d !== null) {
      reactive.push(
        cv(
          fx.id,
          d,
          roleToChannelKind(fx.channels.find((c) => c.offset === d)!.role),
          255,
          30,
        ),
      );
    }
    const cols = colorOffsets(fx);
    if (cols[0] !== undefined) reactive.push(cv(fx.id, cols[0], 'color', 0, 30));
    if (cols[1] !== undefined) reactive.push(cv(fx.id, cols[1], 'color', 255, 30));
    if (cols[2] !== undefined) reactive.push(cv(fx.id, cols[2], 'color', 80, 30));
    const st = strobeOffset(fx);
    if (st !== null) reactive.push(cv(fx.id, st, 'strobe', 40, 30));
  }

  const overridePads: OverridePad[] = [
    {
      id: 'pad-warm',
      label: 'WARM',
      values: washes.flatMap((fx) => warmColors(fx, 255, 100)),
    },
    {
      id: 'pad-cold',
      label: 'COLD',
      values: washes.flatMap((fx) => {
        const out: ChannelValue[] = [];
        const d = dimmerOffset(fx);
        if (d !== null) {
          out.push(
            cv(
              fx.id,
              d,
              roleToChannelKind(fx.channels.find((c) => c.offset === d)!.role),
              255,
              110,
            ),
          );
        }
        const cols = colorOffsets(fx);
        if (cols[0] !== undefined) out.push(cv(fx.id, cols[0], 'color', 80, 110));
        if (cols[1] !== undefined) out.push(cv(fx.id, cols[1], 'color', 140, 110));
        if (cols[2] !== undefined) out.push(cv(fx.id, cols[2], 'color', 255, 110));
        return out;
      }),
    },
    {
      id: 'pad-spot',
      label: 'SPOT',
      values: [
        ...keys.flatMap((fx) => {
          const out: ChannelValue[] = [];
          const d = dimmerOffset(fx);
          if (d !== null) out.push(cv(fx.id, d, 'dimmer', 255, 120));
          const pt = panTilt(fx);
          if (pt.pan !== null) out.push(cv(fx.id, pt.pan, 'pan', 128, 120));
          if (pt.tilt !== null) out.push(cv(fx.id, pt.tilt, 'tilt', 90, 120));
          return out;
        }),
        ...washes.flatMap((fx) => {
          const d = dimmerOffset(fx);
          return d !== null
            ? [
                cv(
                  fx.id,
                  d,
                  roleToChannelKind(
                    fx.channels.find((c) => c.offset === d)!.role,
                  ),
                  40,
                  120,
                ),
              ]
            : [];
        }),
      ],
    },
    {
      id: 'pad-strobe',
      label: 'STROBE',
      values: (strobes.length ? strobes : washes).flatMap((fx) => {
        const out: ChannelValue[] = [];
        const d = dimmerOffset(fx);
        if (d !== null) {
          out.push(
            cv(
              fx.id,
              d,
              roleToChannelKind(fx.channels.find((c) => c.offset === d)!.role),
              255,
              130,
            ),
          );
        }
        const st = strobeOffset(fx);
        if (st !== null) out.push(cv(fx.id, st, 'strobe', 200, 130));
        return out;
      }),
    },
    {
      id: 'pad-bar',
      label: 'BAR',
      values: floors.flatMap((fx) => warmColors(fx, 255, 140)),
    },
    {
      id: 'pad-all',
      label: 'FULL',
      values: all.flatMap((fx) => {
        const d = dimmerOffset(fx);
        if (d === null) return [];
        return [
          cv(
            fx.id,
            d,
            roleToChannelKind(fx.channels.find((c) => c.offset === d)!.role),
            255,
            150,
          ),
        ];
      }),
    },
    {
      id: 'pad-soft',
      label: 'SOFT',
      values: all.flatMap((fx) => {
        const d = dimmerOffset(fx);
        if (d === null) return [];
        return [
          cv(
            fx.id,
            d,
            roleToChannelKind(fx.channels.find((c) => c.offset === d)!.role),
            90,
            160,
          ),
        ];
      }),
    },
    {
      id: 'pad-hold-pose',
      label: 'POSE',
      values: keys.flatMap((fx) => {
        const out: ChannelValue[] = [];
        const d = dimmerOffset(fx);
        if (d !== null) out.push(cv(fx.id, d, 'dimmer', 200, 170));
        const pt = panTilt(fx);
        if (pt.pan !== null) out.push(cv(fx.id, pt.pan, 'pan', 60, 170));
        if (pt.tilt !== null) out.push(cv(fx.id, pt.tilt, 'tilt', 160, 170));
        return out;
      }),
    },
  ];

  const roles: PlacementRole[] = [
    'wash',
    'key',
    'accent',
    'strobe',
    'blinder',
    'effect',
    'floor',
  ];
  const reactiveTargetGroups = roles
    .map((role) => ({
      role,
      fixtureIds: fixturesByRole(patch.fixtures, roleMap, [role]).map(
        (f) => f.id,
      ),
    }))
    .filter((g) => g.fixtureIds.length > 0);

  return {
    safeLookValues,
    overridePads,
    modeBaseValues: { timeline, section, reactive },
    reactiveTargetGroups,
  };
}
