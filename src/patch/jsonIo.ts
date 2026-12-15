import {
  DEFAULT_ARTNET_PROFILES,
  DEFAULT_PATCH_SET,
} from './defaultPatch';
import type { ArtNetProfile, PatchSet } from './types';

const PATCH_KEY = 'ai-lighting-patch-sets';
const PROFILE_KEY = 'ai-lighting-artnet-profiles';

export function serializePatchSet(set: PatchSet): string {
  return JSON.stringify(set, null, 2);
}

export function parsePatchSet(json: string): PatchSet {
  const raw = JSON.parse(json) as PatchSet;
  if (!raw?.id || !Array.isArray(raw.fixtures)) {
    throw new Error('패치 JSON 형식이 올바르지 않습니다.');
  }
  return raw;
}

export function serializeArtNetProfiles(profiles: ArtNetProfile[]): string {
  return JSON.stringify(profiles, null, 2);
}

export function parseArtNetProfiles(json: string): ArtNetProfile[] {
  const raw = JSON.parse(json) as ArtNetProfile[];
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new Error('Art-Net 프로파일 JSON이 비어 있습니다.');
  }
  return raw.map(normalizeProfile);
}

export function normalizeProfile(p: ArtNetProfile): ArtNetProfile {
  const fps = Math.max(30, Math.min(44, Math.round(p.fps || 40)));
  return {
    ...p,
    fps,
    unicastIps: Array.isArray(p.unicastIps) ? p.unicastIps : [],
    broadcastAddress: p.broadcastAddress || '255.255.255.255',
    artSync: Boolean(p.artSync),
    address: {
      net: clamp(p.address?.net ?? 0, 0, 127),
      subnet: clamp(p.address?.subnet ?? 0, 0, 15),
      universe: clamp(p.address?.universe ?? 0, 0, 15),
    },
    enabled: p.enabled !== false,
  };
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n | 0));
}

export function loadPatchSetsLocal(): PatchSet[] {
  if (typeof localStorage === 'undefined') return [DEFAULT_PATCH_SET];
  try {
    const raw = localStorage.getItem(PATCH_KEY);
    if (!raw) return [structuredClone(DEFAULT_PATCH_SET)];
    const parsed = JSON.parse(raw) as PatchSet[];
    return Array.isArray(parsed) && parsed.length > 0
      ? parsed
      : [structuredClone(DEFAULT_PATCH_SET)];
  } catch {
    return [structuredClone(DEFAULT_PATCH_SET)];
  }
}

export function savePatchSetsLocal(sets: PatchSet[]) {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(PATCH_KEY, JSON.stringify(sets));
}

export function loadArtNetProfilesLocal(): ArtNetProfile[] {
  if (typeof localStorage === 'undefined') {
    return DEFAULT_ARTNET_PROFILES.map((p) => ({ ...p }));
  }
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return DEFAULT_ARTNET_PROFILES.map((p) => ({ ...p }));
    return parseArtNetProfiles(raw);
  } catch {
    return DEFAULT_ARTNET_PROFILES.map((p) => ({ ...p }));
  }
}

export function saveArtNetProfilesLocal(profiles: ArtNetProfile[]) {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(PROFILE_KEY, serializeArtNetProfiles(profiles));
}
