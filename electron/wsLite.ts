/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 *
 * 의존성 없이 WebSocket 텍스트 클라이언트·시험용 서버를 연다.
 * 음향 엔진 주소는 ws:// 또는 wss:// 만 허용한다.
 */

import http from 'node:http';
import net from 'node:net';
import { createHash, randomBytes } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

export interface WsLiteClient {
  send: (text: string) => void;
  close: () => void;
  readonly readyState: 'connecting' | 'open' | 'closed';
}

export interface WsLiteHandlers {
  onOpen?: () => void;
  onMessage?: (text: string) => void;
  onClose?: () => void;
  onError?: (err: Error) => void;
}

function acceptKey(key: string): string {
  return createHash('sha1').update(key + WS_GUID).digest('base64');
}

function encodeClientText(text: string): Buffer {
  const payload = Buffer.from(text, 'utf8');
  const mask = randomBytes(4);
  const len = payload.length;
  let header: Buffer;
  if (len < 126) {
    header = Buffer.alloc(6);
    header[0] = 0x81;
    header[1] = 0x80 | len;
    mask.copy(header, 2);
  } else if (len < 65536) {
    header = Buffer.alloc(8);
    header[0] = 0x81;
    header[1] = 0x80 | 126;
    header.writeUInt16BE(len, 2);
    mask.copy(header, 4);
  } else {
    header = Buffer.alloc(14);
    header[0] = 0x81;
    header[1] = 0x80 | 127;
    header.writeUInt32BE(0, 2);
    header.writeUInt32BE(len, 6);
    mask.copy(header, 10);
  }
  const masked = Buffer.alloc(len);
  for (let i = 0; i < len; i++) masked[i] = payload[i]! ^ mask[i % 4]!;
  return Buffer.concat([header, masked]);
}

function encodeServerText(text: string): Buffer {
  const payload = Buffer.from(text, 'utf8');
  const len = payload.length;
  if (len < 126) {
    const header = Buffer.alloc(2);
    header[0] = 0x81;
    header[1] = len;
    return Buffer.concat([header, payload]);
  }
  const header = Buffer.alloc(4);
  header[0] = 0x81;
  header[1] = 126;
  header.writeUInt16BE(len, 2);
  return Buffer.concat([header, payload]);
}

function decodeFrames(
  buffer: Buffer,
  expectMasked: boolean,
): { texts: string[]; rest: Buffer; closed: boolean } {
  const texts: string[] = [];
  let offset = 0;
  let closed = false;
  while (offset + 2 <= buffer.length) {
    const b0 = buffer[offset]!;
    const b1 = buffer[offset + 1]!;
    const opcode = b0 & 0x0f;
    const masked = (b1 & 0x80) !== 0;
    let len = b1 & 0x7f;
    let headerLen = 2;
    if (len === 126) {
      if (offset + 4 > buffer.length) break;
      len = buffer.readUInt16BE(offset + 2);
      headerLen = 4;
    } else if (len === 127) {
      if (offset + 10 > buffer.length) break;
      len = buffer.readUInt32BE(offset + 6);
      headerLen = 10;
    }
    const maskLen = masked ? 4 : 0;
    const total = headerLen + maskLen + len;
    if (offset + total > buffer.length) break;
    let payload = buffer.subarray(offset + headerLen + maskLen, offset + total);
    if (masked) {
      const mask = buffer.subarray(offset + headerLen, offset + headerLen + 4);
      const unmasked = Buffer.alloc(len);
      for (let i = 0; i < len; i++) unmasked[i] = payload[i]! ^ mask[i % 4]!;
      payload = unmasked;
    } else if (expectMasked) {
      offset += total;
      continue;
    }
    if (opcode === 0x8) {
      closed = true;
      offset += total;
      break;
    }
    if (opcode === 0x1) texts.push(payload.toString('utf8'));
    offset += total;
  }
  return { texts, rest: buffer.subarray(offset), closed };
}

/** 음향 엔진 등 외부 WebSocket에 붙는 텍스트 클라이언트 */
export function connectWsLite(url: string, handlers: WsLiteHandlers): WsLiteClient {
  const parsed = new URL(url);
  if (parsed.protocol !== 'ws:' && parsed.protocol !== 'wss:') {
    throw new Error('ws/wss 주소만 연결할 수 있습니다.');
  }
  const key = randomBytes(16).toString('base64');
  let socket: Socket | null = null;
  let state: WsLiteClient['readyState'] = 'connecting';
  let pending = Buffer.alloc(0);

  const client: WsLiteClient = {
    get readyState() {
      return state;
    },
    send(text: string) {
      if (!socket || state !== 'open') return;
      socket.write(encodeClientText(text));
    },
    close() {
      if (state === 'closed') return;
      state = 'closed';
      try {
        socket?.end();
      } catch {
        /* ignore */
      }
      socket?.destroy();
    },
  };

  const req = http.request({
    host: parsed.hostname,
    port: parsed.port ? Number(parsed.port) : 80,
    path: `${parsed.pathname || '/'}${parsed.search}`,
    headers: {
      Connection: 'Upgrade',
      Upgrade: 'websocket',
      'Sec-WebSocket-Version': '13',
      'Sec-WebSocket-Key': key,
    },
  });

  req.on('upgrade', (_res: IncomingMessage, sock: Socket) => {
    socket = sock;
    state = 'open';
    handlers.onOpen?.();
    sock.on('data', (chunk: Buffer) => {
      pending = Buffer.concat([pending, chunk]);
      const decoded = decodeFrames(pending, false);
      pending = Buffer.from(decoded.rest);
      for (const text of decoded.texts) handlers.onMessage?.(text);
      if (decoded.closed) {
        state = 'closed';
        handlers.onClose?.();
        sock.destroy();
      }
    });
    sock.on('close', () => {
      if (state === 'closed') return;
      state = 'closed';
      handlers.onClose?.();
    });
    sock.on('error', (err) => handlers.onError?.(err));
  });
  req.on('error', (err) => {
    state = 'closed';
    handlers.onError?.(err);
    handlers.onClose?.();
  });
  req.on('response', () => {
    state = 'closed';
    handlers.onError?.(new Error('WebSocket 업그레이드가 거절되었습니다.'));
    handlers.onClose?.();
  });
  req.end();
  return client;
}

export interface TestWsServer {
  port: number;
  send: (text: string) => void;
  dropClients: () => void;
  connectionCount: () => number;
  received: string[];
  close: () => Promise<void>;
}

/** 단위 시험용 로컬 WebSocket 서버 */
export async function startTestWsServer(): Promise<TestWsServer> {
  const sockets = new Set<Duplex>();
  const received: string[] = [];
  let connections = 0;
  const server = http.createServer();
  server.on('upgrade', (req, socket: Duplex) => {
    const key = req.headers['sec-websocket-key'];
    if (!key || typeof key !== 'string') {
      socket.destroy();
      return;
    }
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\n' +
        'Upgrade: websocket\r\n' +
        'Connection: Upgrade\r\n' +
        `Sec-WebSocket-Accept: ${acceptKey(key)}\r\n` +
        '\r\n',
    );
    connections += 1;
    sockets.add(socket);
    let pending = Buffer.alloc(0);
    socket.on('data', (chunk: Buffer) => {
      pending = Buffer.concat([pending, chunk]);
      const decoded = decodeFrames(pending, true);
      pending = Buffer.from(decoded.rest);
      received.push(...decoded.texts);
    });
    socket.on('close', () => sockets.delete(socket));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  return {
    port,
    received,
    send(text: string) {
      const frame = encodeServerText(text);
      for (const sock of sockets) sock.write(frame);
    },
    dropClients() {
      for (const sock of sockets) sock.destroy();
      sockets.clear();
    },
    connectionCount() {
      return connections;
    },
    close() {
      for (const sock of sockets) sock.destroy();
      sockets.clear();
      return new Promise((resolve) => server.close(() => resolve()));
    },
  };
}

void net;
