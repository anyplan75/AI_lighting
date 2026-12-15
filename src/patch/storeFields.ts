import {
  DEFAULT_ABLETON_PROFILES,
  DEFAULT_MA2_PROFILES,
  DEFAULT_RESOLUME_PROFILES,
  DEFAULT_TITAN_PROFILES,
} from '../io/defaults';
import type {
  AbletonInputProfile,
  Ma2OutputProfile,
  ResolumeInputProfile,
  TitanOutputProfile,
} from '../io/types';
import {
  DEFAULT_ARTNET_PROFILES,
  DEFAULT_PATCH_SET,
} from './defaultPatch';
import type {
  ArtNetProfile,
  ConsoleTarget,
  OutputMode,
  OutputRouting,
  PatchSet,
} from './types';

/** Stage 3 공유 상태에 추가되는 필드 */
export interface Stage3SyncFields {
  patchSets: PatchSet[];
  activePatchSetId: string;
  artNetProfiles: ArtNetProfile[];
  activeArtNetProfileId: string;
  outputRouting: OutputRouting;
  abletonProfiles: AbletonInputProfile[];
  activeAbletonProfileId: string;
  resolumeProfiles: ResolumeInputProfile[];
  activeResolumeProfileId: string;
  titanProfiles: TitanOutputProfile[];
  activeTitanProfileId: string;
  ma2Profiles: Ma2OutputProfile[];
  activeMa2ProfileId: string;
  /** 최근 인풋 이벤트 요약 (Live 배지용) */
  lastInputSummary: string;
}

export function createDefaultStage3Fields(): Stage3SyncFields {
  return {
    patchSets: [structuredClone(DEFAULT_PATCH_SET)],
    activePatchSetId: DEFAULT_PATCH_SET.id,
    artNetProfiles: DEFAULT_ARTNET_PROFILES.map((p) => ({
      ...p,
      unicastIps: [...p.unicastIps],
    })),
    activeArtNetProfileId: DEFAULT_ARTNET_PROFILES[0]!.id,
    outputRouting: {
      mode: 'direct' as OutputMode,
      consoleTarget: 'none' as ConsoleTarget,
      activeArtNetProfileId: DEFAULT_ARTNET_PROFILES[0]!.id,
    },
    abletonProfiles: DEFAULT_ABLETON_PROFILES.map((p) => ({ ...p })),
    activeAbletonProfileId: DEFAULT_ABLETON_PROFILES[0]!.id,
    resolumeProfiles: DEFAULT_RESOLUME_PROFILES.map((p) => ({ ...p })),
    activeResolumeProfileId: DEFAULT_RESOLUME_PROFILES[0]!.id,
    titanProfiles: DEFAULT_TITAN_PROFILES.map((p) => ({ ...p })),
    activeTitanProfileId: DEFAULT_TITAN_PROFILES[0]!.id,
    ma2Profiles: DEFAULT_MA2_PROFILES.map((p) => ({ ...p })),
    activeMa2ProfileId: DEFAULT_MA2_PROFILES[0]!.id,
    lastInputSummary: 'local-audio',
  };
}

export function getActivePatchSet(fields: Stage3SyncFields): PatchSet {
  return (
    fields.patchSets.find((p) => p.id === fields.activePatchSetId) ??
    fields.patchSets[0] ??
    DEFAULT_PATCH_SET
  );
}

export function getActiveArtNetProfile(
  fields: Stage3SyncFields,
): ArtNetProfile {
  const id =
    fields.outputRouting.activeArtNetProfileId ||
    fields.activeArtNetProfileId;
  return (
    fields.artNetProfiles.find((p) => p.id === id) ??
    fields.artNetProfiles[0]!
  );
}
