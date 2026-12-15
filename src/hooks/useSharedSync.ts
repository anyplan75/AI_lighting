import { useEffect } from 'react';
import { useSessionStore } from '../engine/sessionStore';
import { syncBridge } from '../shared/syncBridge';

/** Live/Setup 마운트 시 IPC·BroadcastChannel 공유 상태를 스토어에 반영 */
export function useSharedSync() {
  const applyShared = useSessionStore((s) => s.applyShared);

  useEffect(() => {
    let unsub = () => {};
    void syncBridge.whenReady().then(() => {
      applyShared(syncBridge.getState());
      unsub = syncBridge.subscribe((state) => {
        applyShared(state);
      });
    });
    return () => unsub();
  }, [applyShared]);
}
