/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
/**
 * OSC UDP 수신/송신 — Ableton·Resolume·MA2 공통 브리지.
 * 최소 OSC 1.0 (주소 + int/float/string) 파서·빌더.
 */
import dgram from 'node:dgram';

/** 포트 배정표: AI Lighting OSC 받기. 예전 기본값 9000은 쓰지 않는다. */
export const DEFAULT_OSC_LISTEN_PORT = 43710;

export type OscArg = number | string;
export type OscMessageHandler = (address: string, args: OscArg[]) => void;

export interface OscBridge {
  /** bindHost 기본 127.0.0.1. LAN 수신은 '0.0.0.0' */
  start(port?: number, bindHost?: string): Promise<void>;
  stop(): Promise<void>;
  send(host: string, port: number, address: string, args: OscArg[]): void;
  /** 단일 핸들러 교체(하위 호환). null이면 전부 제거 */
  onMessage(handler: OscMessageHandler | null): void;
  /** 추가 핸들러(Companion 등). 해제 함수 반환 */
  addMessageHandler(handler: OscMessageHandler): () => void;
  readonly running: boolean;
  readonly listenPort: number;
  readonly bindHost: string;
}

export function createOscBridge(): OscBridge {
  let socket: dgram.Socket | null = null;
  let running = false;
  let listenPort = DEFAULT_OSC_LISTEN_PORT;
  let bindHost = '127.0.0.1';
  const handlers = new Set<OscMessageHandler>();

  function emit(address: string, args: OscArg[]) {
    for (const h of handlers) {
      try {
        h(address, args);
      } catch {
        /* handler isolation */
      }
    }
  }

  return {
    get running() {
      return running;
    },
    get listenPort() {
      return listenPort;
    },
    get bindHost() {
      return bindHost;
    },

    onMessage(h) {
      handlers.clear();
      if (h) handlers.add(h);
    },

    addMessageHandler(h) {
      handlers.add(h);
      return () => handlers.delete(h);
    },

    async start(port = DEFAULT_OSC_LISTEN_PORT, host = '127.0.0.1') {
      if (running) return;
      listenPort = port;
      bindHost = host || '127.0.0.1';
      socket = dgram.createSocket('udp4');
      await new Promise<void>((resolve, reject) => {
        socket!.once('error', reject);
        socket!.bind(port, bindHost, () => {
          socket!.removeListener('error', reject);
          resolve();
        });
      });
      socket.on('message', (msg) => {
        try {
          const parsed = parseOscPacket(msg);
          if (parsed) emit(parsed.address, parsed.args);
        } catch {
          /* malformed */
        }
      });
      running = true;
      if (process.env.NODE_ENV !== 'production') {
        console.log(`[OSC] listen ${bindHost}:${port}`);
      }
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
      if (process.env.NODE_ENV !== 'production') {
        console.log('[OSC] stop');
      }
    },

    send(host, port, address, args) {
      if (!socket || !running) return;
      const buf = buildOscPacket(address, args);
      socket.send(buf, 0, buf.length, port, host);
    },
  };
}

export function parseOscPacket(
  buf: Buffer,
): { address: string; args: OscArg[] } | null {
  if (buf.length < 4) return null;
  const address = readOscString(buf, 0);
  if (!address.ok || !address.value.startsWith('/')) return null;
  let offset = address.next;
  if (offset >= buf.length) return { address: address.value, args: [] };
  const typetag = readOscString(buf, offset);
  if (!typetag.ok || !typetag.value.startsWith(',')) {
    return { address: address.value, args: [] };
  }
  offset = typetag.next;
  const args: OscArg[] = [];
  for (const tag of typetag.value.slice(1)) {
    if (tag === 'i') {
      args.push(buf.readInt32BE(offset));
      offset += 4;
    } else if (tag === 'f') {
      args.push(buf.readFloatBE(offset));
      offset += 4;
    } else if (tag === 's') {
      const s = readOscString(buf, offset);
      args.push(s.value);
      offset = s.next;
    } else if (tag === 'T') {
      args.push(1);
    } else if (tag === 'F') {
      args.push(0);
    } else {
      break;
    }
  }
  return { address: address.value, args };
}

export function buildOscPacket(address: string, args: OscArg[]): Buffer {
  const parts: Buffer[] = [writeOscString(address)];
  let tags = ',';
  const argBufs: Buffer[] = [];
  for (const a of args) {
    if (typeof a === 'string') {
      tags += 's';
      argBufs.push(writeOscString(a));
    } else if (Number.isInteger(a)) {
      tags += 'i';
      const b = Buffer.alloc(4);
      b.writeInt32BE(a);
      argBufs.push(b);
    } else {
      tags += 'f';
      const b = Buffer.alloc(4);
      b.writeFloatBE(a);
      argBufs.push(b);
    }
  }
  parts.push(writeOscString(tags), ...argBufs);
  return Buffer.concat(parts);
}

function readOscString(
  buf: Buffer,
  offset: number,
): { ok: boolean; value: string; next: number } {
  let end = offset;
  while (end < buf.length && buf[end] !== 0) end++;
  const value = buf.toString('ascii', offset, end);
  const next = offset + Math.ceil((end - offset + 1) / 4) * 4;
  return { ok: true, value, next };
}

function writeOscString(s: string): Buffer {
  const str = Buffer.from(s, 'ascii');
  const size = Math.ceil((str.length + 1) / 4) * 4;
  const out = Buffer.alloc(size);
  str.copy(out);
  return out;
}
