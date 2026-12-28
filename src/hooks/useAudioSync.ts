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

  const { enabled, url } = settings;

  useEffect(() => {
    setAudioRuntimeSettings(settings);
  }, [settings]);

  // settings는 다른 창의 소식이 올 때마다 새로 만들어집니다. 그때마다 다시 연결하면
  // Live와 Setup이 연결 상태를 끝없이 주고받으므로 값이 바뀔 때만 연결합니다.
  useEffect(() => {
    const api = window.aiLighting;
    if (!api?.connectAudioSync) return;
    if (enabled && url) {
      void api.connectAudioSync(url);
    } else {
      void api.disconnectAudioSync?.();
    }
  }, [enabled, url]);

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
