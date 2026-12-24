/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
import { afterEach, describe, expect, it } from 'vitest';
import { AudioSyncClient } from './audioSyncClient';
import { startTestWsServer, type TestWsServer } from './wsLite';
import { AUDIO_SYNC_RECONNECT_MS } from '../src/audioSync/types';

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

describe('AudioSyncClient', () => {
  let server: TestWsServer | null = null;
  let client: AudioSyncClient | null = null;

  afterEach(async () => {
    client?.disconnect();
    client = null;
    if (server) await server.close();
    server = null;
  });

  it('연결되면 조명 메시지를 받고 MANUAL_OVERRIDE를 보낸다', async () => {
    server = await startTestWsServer();
    client = new AudioSyncClient();
    const inbox: string[] = [];
    client.onMessage = (msg) => inbox.push(msg.type);
    client.connect(`ws://127.0.0.1:${server.port}`);
    await wait(80);
    expect(client.getStatus().connection).toBe('connected');
    server.send(JSON.stringify({ type: 'LIGHT_PULSE', ruleId: 'kick-pulse', intensity: 0.8, durationMs: 120 }));
    await wait(50);
    expect(inbox).toContain('LIGHT_PULSE');
    expect(client.sendManualOverride('BACK_WASH', 10_000)).toBe(true);
    await wait(50);
    expect(server.received.some((line) => line.includes('MANUAL_OVERRIDE'))).toBe(true);
  });

  it('끊기면 2초 간격으로 다시 붙는다', async () => {
    expect(AUDIO_SYNC_RECONNECT_MS).toBe(2000);
    server = await startTestWsServer();
    client = new AudioSyncClient({ reconnectMs: AUDIO_SYNC_RECONNECT_MS });
    client.connect(`ws://127.0.0.1:${server.port}`);
    await wait(80);
    expect(server.connectionCount()).toBe(1);
    const droppedAt = Date.now();
    server.dropClients();
    await wait(1200);
    expect(server.connectionCount()).toBe(1);
    await wait(1200);
    expect(server.connectionCount()).toBeGreaterThanOrEqual(2);
    expect(Date.now() - droppedAt).toBeGreaterThanOrEqual(1900);
  }, 8000);
});
