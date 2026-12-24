/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useArtNetFollow } from './hooks/useArtNetFollow';
import { useArtNetOutput } from './hooks/useArtNetOutput';
import { useAudioSync } from './hooks/useAudioSync';
import LiveView from './views/LiveView';
import LoginGate from './views/LoginGate';
import SetupView from './views/SetupView';

/** Art-Net 송출은 앱 최상위 1회 · Live 라우트에서만 활성 */
function ArtNetOutputHost() {
  const location = useLocation();
  const isLive =
    location.pathname === '/' ||
    location.pathname === '' ||
    location.pathname === '/index.html';
  useArtNetOutput({ active: isLive });
  // 따라가기 설정은 Setup에만 두고, 수신·엔진 반영은 앱 전역에서 동작
  useArtNetFollow();
  return null;
}

function AudioSyncHost() {
  useAudioSync();
  return null;
}

export default function App() {
  return (
    <LoginGate>
    <div className="flex h-full min-h-0 w-full flex-col overflow-hidden">
      <ArtNetOutputHost />
      <AudioSyncHost />
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <Routes>
          <Route path="/" element={<LiveView />} />
          <Route path="/setup" element={<SetupView />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
    </div>
    </LoginGate>
  );
}
