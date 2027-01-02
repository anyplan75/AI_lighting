/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
import { describe, expect, it } from 'vitest';
import { createOscBridge, DEFAULT_OSC_LISTEN_PORT } from './osc';

describe('OSC 수신 포트', () => {
  it('기본 포트는 포트 배정표의 43710이다', () => {
    expect(DEFAULT_OSC_LISTEN_PORT).toBe(43710);
  });

  it('포트를 안 주면 43710에서 받는다', async () => {
    const bridge = createOscBridge();
    await bridge.start();
    try {
      expect(bridge.listenPort).toBe(43710);
      expect(bridge.running).toBe(true);
    } finally {
      await bridge.stop();
    }
  });
});
