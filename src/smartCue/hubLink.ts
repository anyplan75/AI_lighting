/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 *
 * 스마트 큐 허브 연결. 시계를 맞추고 스코어의 곡 소식을 받습니다.
 * 허브의 GO와 PANIC에는 받았다는 답만 하고 조명은 바꾸지 않습니다.
 */
import type { SongMap, SongState } from './messages';
import { HubClock, SongSync, localNow } from './songSync';

const DEFAULT_PORT = 8080;
const HEARTBEAT_MS = 2000;
const RECONNECT_MS = 1000;
/** 1초마다 시각을 물으므로, 이만큼 답이 없으면 끊긴 연결입니다. */
const SILENT_MS = 6000;
/** 연결되자마자 시계를 맞추려고 빠르게 여러 번 묻고, 그 뒤로는 1초마다 묻습니다. */
const FIRST_SYNCS = 8;
const FIRST_SYNC_MS = 60;
const SYNC_MS = 1000;

type Inbound =
  | SongMap
  | SongState
  | { type: 'TIME_SYNC_RES'; hubTimeMs: number; clientTimeMs: number }
  | { type: 'GO'; msgId: string; cue: { id: string; part: string } }
  | { type: 'PANIC'; msgId: string };

/** "192.168.0.10" 또는 "192.168.0.10:8080" → 접속 주소. 틀린 글자면 null */
export function hubUrl(address: string): string | null {
  const match = /^([A-Za-z0-9.-]+)(?::(\d{1,5}))?$/.exec(address.trim());
  if (!match) return null;
  const port = Number(match[2] ?? DEFAULT_PORT);
  const url = `ws://${match[1]}:${port}/ws`;
  return port > 0 && URL.canParse(url) ? url : null;
}

export class HubLink {
  readonly song = new SongSync(() => this.hubNow());
  connected = false;
  onConnection: ((connected: boolean) => void) | null = null;

  private readonly clientId = `smart-light-${crypto.randomUUID().slice(0, 8)}`;
  private readonly clock = new HubClock();
  private readonly url: string | null;
  private socket: WebSocket | null = null;
  private heardAt = 0;
  private syncTimer: ReturnType<typeof setTimeout> | undefined;
  private heartbeatTimer: ReturnType<typeof setInterval> | undefined;
  private reconnectTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(address: string) {
    this.url = hubUrl(address);
  }

  hubNow(): number {
    return localNow() + this.clock.offsetMs;
  }

  open(): void {
    if (!this.url || this.socket) return;
    const socket = new WebSocket(this.url);
    this.socket = socket;
    this.heardAt = performance.now();
    this.heartbeatTimer = setInterval(() => {
      if (performance.now() - this.heardAt > SILENT_MS) this.drop();
      else this.send('HEARTBEAT', {});
    }, HEARTBEAT_MS);
    socket.onopen = () => {
      this.send('REGISTER', { part: 'LIGHTING', name: '스마트 라이트' });
      this.sync(1);
      this.setConnected(true);
    };
    socket.onmessage = (event) => {
      this.heardAt = performance.now();
      this.receive(String(event.data));
    };
    socket.onclose = () => this.drop();
  }

  close(): void {
    this.release();
    clearTimeout(this.reconnectTimer);
    this.song.clear();
    this.setConnected(false);
  }

  private drop(): void {
    this.release();
    this.setConnected(false);
    this.reconnectTimer = setTimeout(() => this.open(), RECONNECT_MS);
  }

  private release(): void {
    clearTimeout(this.syncTimer);
    clearInterval(this.heartbeatTimer);
    const { socket } = this;
    this.socket = null;
    if (!socket) return;
    socket.onopen = socket.onmessage = socket.onclose = null;
    socket.close();
  }

  private setConnected(connected: boolean): void {
    if (this.connected === connected) return;
    this.connected = connected;
    this.onConnection?.(connected);
  }

  private sync(count: number): void {
    this.send('TIME_SYNC_REQ', { clientTimeMs: localNow() });
    this.syncTimer = setTimeout(
      () => this.sync(count + 1),
      count < FIRST_SYNCS ? FIRST_SYNC_MS : SYNC_MS,
    );
  }

  private receive(raw: string): void {
    let message: Inbound;
    try {
      message = JSON.parse(raw) as Inbound;
    } catch {
      return;
    }
    switch (message.type) {
      case 'TIME_SYNC_RES': {
        const jump = this.clock.add(message.clientTimeMs, message.hubTimeMs, localNow());
        if (jump) this.song.shift(jump);
        break;
      }
      case 'SONG_MAP':
      case 'SONG_STATE':
        this.song.receive(message);
        break;
      case 'GO':
        if (message.cue.part === 'ALL' || message.cue.part === 'LIGHTING') {
          this.acknowledge(message.msgId, message.cue.id);
        }
        break;
      case 'PANIC':
        this.acknowledge(message.msgId, '__panic__');
        break;
    }
  }

  private acknowledge(refMsgId: string, cueId: string): void {
    this.send('ACK', { refMsgId, cueId, ok: true });
  }

  private send(type: string, body: Record<string, unknown>): void {
    if (this.socket?.readyState !== WebSocket.OPEN) return;
    this.socket.send(
      JSON.stringify({
        type,
        msgId: `${type.toLowerCase()}_${crypto.randomUUID().slice(0, 8)}`,
        sentAt: Date.now(),
        clientId: this.clientId,
        ...body,
      }),
    );
  }
}
