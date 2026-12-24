/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 *
 * main의 AudioSyncClient 상태·메시지를 Live/Setup 엔진에 연결한다.
 */
import { useEffect } from 'react';
import { parseInboundLightMessage } from '../audioSync/protocol';
import { setAudioRuntimeSettings } from '../audioSync/liveRuntime';
import { useSessionStore } from '../engine/sessionStore';

export function useAudioSync(): void {
  const settings = useSessionStore((s) => s.audioSyncSettings);
  const applyStatus = useSessionStore((s) => s.applyAudioSyncStatus);
  const ingest = useSessionStore((s) => s.ingestAudioSyncMessage);

  useEffect(() => {
    setAudioRuntimeSettings(settings);
    const api = window.aiLighting;
    if (!api?.connectAudioSync) return;
    if (settings.enabled && settings.url) {
      void api.connectAudioSync(settings.url);
    } else {
      void api.disconnectAudioSync?.();
    }
  }, [settings]);

  useEffect(() => {
    const api = window.aiLighting;
    if (!api?.onAudioSyncMessage) return;
    const offMsg = api.onAudioSyncMessage((raw) => {
      const parsed = parseInboundLightMessage(raw);
      if (!parsed) return;
      ingest(parsed);
    });
    const offStatus = api.onAudioSyncStatus?.((status) => {
      applyStatus({
        connection: status.connection,
        lastError: status.lastError,
      });
    });
    void api.getAudioSyncStatus?.().then((status) => {
      if (!status) return;
      applyStatus({
        connection: status.connection,
        lastError: status.lastError,
      });
    });
    return () => {
      offMsg?.();
      offStatus?.();
    };
  }, [applyStatus, ingest]);
}
