import type { ChannelValue } from '../engine/types';
import type { PatchChannelDef, PatchFixture, PatchSet } from './types';

const UNIVERSE_SIZE = 512;

export type UniverseBuffers = Map<number, Uint8Array>;

function clampByte(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(255, Math.round(n)));
}

function isRgbwaRole(role: PatchChannelDef['role']): boolean {
  return (
    role === 'R' ||
    role === 'G' ||
    role === 'B' ||
    role === 'W' ||
    role === 'A'
  );
}

/**
 * 채널 값 + 패치 → 유니버스별 512바이트 버퍼.
 * virtualDimmer는 DMX에 쓰지 않고 같은 픽스처 RGBWA에 곱한다.
 */
export function buildUniverseBuffers(
  patch: PatchSet,
  values: ChannelValue[],
): UniverseBuffers {
  const byFixture = new Map<string, Map<number, ChannelValue>>();
  for (const v of values) {
    let m = byFixture.get(v.fixtureId);
    if (!m) {
      m = new Map();
      byFixture.set(v.fixtureId, m);
    }
    m.set(v.channel, v);
  }

  const buffers: UniverseBuffers = new Map();

  for (const fx of patch.fixtures) {
    ensureUniverse(buffers, fx.universe);
    const buf = buffers.get(fx.universe)!;
    const fxValues = byFixture.get(fx.id) ?? new Map();

    const virtual = findVirtualDimmer(fx, fxValues);
    const scale = virtual === null ? 1 : virtual / 255;

    for (const ch of fx.channels) {
      if (ch.role === 'virtualDimmer') {
        // 가상 디머는 실 DMX 슬롯에 쓰지 않음
        continue;
      }

      const raw = fxValues.get(ch.offset)?.value ?? 0;
      let out = raw;
      if (isRgbwaRole(ch.role) && scale < 1) {
        out = raw * scale;
      }

      const dmxIndex = fx.address - 1 + ch.offset;
      if (dmxIndex < 0 || dmxIndex >= UNIVERSE_SIZE) continue;
      buf[dmxIndex] = clampByte(out);
    }
  }

  return buffers;
}

function findVirtualDimmer(
  fx: PatchFixture,
  fxValues: Map<number, ChannelValue>,
): number | null {
  const ch = fx.channels.find((c) => c.role === 'virtualDimmer');
  if (!ch) return null;
  return fxValues.get(ch.offset)?.value ?? 0;
}

function ensureUniverse(buffers: UniverseBuffers, universe: number) {
  if (!buffers.has(universe)) {
    buffers.set(universe, new Uint8Array(UNIVERSE_SIZE));
  }
}

/** 프리뷰용: 픽스처의 현재 RGB·밝기·스트로브·팬/틸트 요약 */
export interface FixturePreviewState {
  fixtureId: string;
  name: string;
  x: number;
  y: number;
  beamAngleDeg: number;
  r: number;
  g: number;
  b: number;
  brightness: number;
  strobe: number;
  pan: number;
  tilt: number;
}

export function buildFixturePreviews(
  patch: PatchSet,
  values: ChannelValue[],
): FixturePreviewState[] {
  const byFixture = new Map<string, Map<number, number>>();
  for (const v of values) {
    let m = byFixture.get(v.fixtureId);
    if (!m) {
      m = new Map();
      byFixture.set(v.fixtureId, m);
    }
    m.set(v.channel, v.value);
  }

  return patch.fixtures.map((fx) => {
    const m = byFixture.get(fx.id) ?? new Map();
    const roleValue = (role: PatchChannelDef['role'], fallback = 0) => {
      const ch = fx.channels.find((c) => c.role === role);
      if (!ch) return fallback;
      return m.get(ch.offset) ?? fallback;
    };

    const dim = roleValue('dimmer', -1);
    const vdim = roleValue('virtualDimmer', -1);
    let brightness =
      dim >= 0 ? dim / 255 : vdim >= 0 ? vdim / 255 : 1;

    let r = roleValue('R');
    let g = roleValue('G');
    let b = roleValue('B');
    if (vdim >= 0) {
      const scale = vdim / 255;
      r *= scale;
      g *= scale;
      b *= scale;
    }
    if (dim >= 0) {
      // dimmer 있는 픽스처는 RGB를 그대로 두고 밝기로 표현
      brightness = dim / 255;
    }

    const pan = roleValue('pan', 128);
    const tilt = roleValue('tilt', 128);
    const baseAngle = fx.beamAngleDeg ?? 180;
    // pan 0–255 → ±45°, tilt는 빔 길이 조절에 사용
    const beamAngleDeg = baseAngle + ((pan - 128) / 128) * 45;

    return {
      fixtureId: fx.id,
      name: fx.name,
      x: fx.position.x,
      y: fx.position.y,
      beamAngleDeg,
      r: clampByte(r),
      g: clampByte(g),
      b: clampByte(b),
      brightness,
      strobe: roleValue('strobe') / 255,
      pan,
      tilt,
    };
  });
}

export { UNIVERSE_SIZE };
