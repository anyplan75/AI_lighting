/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
/**
 * Art-Net ArtDmx 수신기.
 * 송신 소켓은 ephemeral 포트에 bind하므로 6454 수신과 충돌하지 않는다.
 * MA2·노드가 보낸 라이브 DMX를 앱이 따라갈 때 쓴다.
 */
import dgram from 'node:dgram';
import { ARTNET_PORT } from './artnet';
import { parseArtDmxPacket, type ParsedArtDmx } from './artnetPacket';

export interface ArtNetRxFrame {
  at: number;
  from: string;
  net: number;
  subnet: number;
  universe: number;
  sequence: number;
  data: number[];
}

export interface ArtNetReceiver {
  start(opts?: {
    port?: number;
    bindHost?: string;
    /** 비우면 모든 소스. MA2 IP만 받으려면 지정 */
    sourceIp?: string | null;
  }): Promise<void>;
  stop(): Promise<void>;
  drain(): ArtNetRxFrame[];
  readonly running: boolean;
  readonly stats: { packets: number; lastError: string | null };
}

const MAX_BUFFER = 64;

export function createArtNetReceiver(): ArtNetReceiver {
  let socket: dgram.Socket | null = null;
  let running = false;
  let sourceIp: string | null = null;
  const stats = { packets: 0, lastError: null as string | null };
  const recent: ArtNetRxFrame[] = [];

  function onPacket(msg: Buffer, rinfo: dgram.RemoteInfo) {
    if (sourceIp && rinfo.address !== sourceIp) return;
    let parsed: ParsedArtDmx | null = null;
    try {
      parsed = parseArtDmxPacket(msg);
    } catch (err) {
      stats.lastError = err instanceof Error ? err.message : String(err);
      return;
    }
    if (!parsed) return;
    stats.packets += 1;
    recent.push({
      at: Date.now(),
      from: rinfo.address,
      net: parsed.net,
      subnet: parsed.subnet,
      universe: parsed.universe,
      sequence: parsed.sequence,
      data: Array.from(parsed.data),
    });
    while (recent.length > MAX_BUFFER) recent.shift();
  }

  return {
    get running() {
      return running;
    },
    get stats() {
      return { ...stats };
    },

    async start(opts = {}) {
      if (running) {
        sourceIp = opts.sourceIp ?? sourceIp;
        return;
      }
      const port = opts.port ?? ARTNET_PORT;
      const bindHost = opts.bindHost ?? '0.0.0.0';
      sourceIp = opts.sourceIp ?? null;
      socket = dgram.createSocket({ type: 'udp4', reuseAddr: true });
      await new Promise<void>((resolve, reject) => {
        socket!.once('error', reject);
        socket!.bind(port, bindHost, () => {
          socket!.removeListener('error', reject);
          resolve();
        });
      });
      socket.on('message', onPacket);
      socket.on('error', (err) => {
        stats.lastError = err.message;
      });
      running = true;
    },

    async stop() {
      running = false;
      await new Promise<void>((resolve) => {
        if (!socket) {
          resolve();
          return;
        }
        const s = socket;
        socket = null;
        s.close(() => resolve());
      });
    },

    drain() {
      const copy = [...recent];
      recent.length = 0;
      return copy;
    },
  };
}
