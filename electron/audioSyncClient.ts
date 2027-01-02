/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 *
 * 음향 엔진 WebSocket 수신기.
 * 끊기면 AUDIO_SYNC_RECONNECT_MS(2초) 뒤에 다시 붙는다.
 */

import { AUDIO_SYNC_RECONNECT_MS } from '../src/audioSync/types';
import {
  encodeManualOverride,
  isAllowedAudioSyncUrl,
  parseInboundLightMessage,
  type InboundLightMessage,
} from '../src/audioSync/protocol';
import type { AudioSyncConnection, AudioZone } from '../src/audioSync/types';
import { connectWsLite, type WsLiteClient } from './wsLite';

export interface AudioSyncClientOptions {
  reconnectMs?: number;
  connect?: typeof connectWsLite;
  now?: () => number;
  setTimeoutFn?: typeof setTimeout;
  clearTimeoutFn?: typeof clearTimeout;
}

export interface AudioSyncClientStatus {
  connection: AudioSyncConnection;
  url: string;
  lastError: string | null;
  reconnectMs: number;
}

export class AudioSyncClient {
  private url = '';
  private wantOpen = false;
  private socket: WsLiteClient | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private connection: AudioSyncConnection = 'disconnected';
  private lastError: string | null = null;
  private socketGen = 0;
  private readonly reconnectMs: number;
  private readonly connectFn: typeof connectWsLite;
  private readonly setTimeoutFn: typeof setTimeout;
  private readonly clearTimeoutFn: typeof clearTimeout;
  onMessage: ((message: InboundLightMessage) => void) | null = null;
  onStatus: ((status: AudioSyncClientStatus) => void) | null = null;

  constructor(options: AudioSyncClientOptions = {}) {
    this.reconnectMs = options.reconnectMs ?? AUDIO_SYNC_RECONNECT_MS;
    this.connectFn = options.connect ?? connectWsLite;
    this.setTimeoutFn = options.setTimeoutFn ?? setTimeout;
    this.clearTimeoutFn = options.clearTimeoutFn ?? clearTimeout;
  }

  getStatus(): AudioSyncClientStatus {
    return {
      connection: this.connection,
      url: this.url,
      lastError: this.lastError,
      reconnectMs: this.reconnectMs,
    };
  }

  /** 주소가 바뀌면 기존 연결을 끊고 새로 붙는다. */
  connect(url: string): void {
    const next = url.trim();
    this.wantOpen = Boolean(next);
    if (!next) {
      this.disconnect();
      return;
    }
    if (!isAllowedAudioSyncUrl(next)) {
      this.lastError = 'ws:// 또는 wss:// 주소만 사용할 수 있습니다.';
      this.connection = 'disconnected';
      this.emitStatus();
      return;
    }
    if (this.url === next && (this.connection === 'connected' || this.connection === 'connecting')) {
      return;
    }
    this.url = next;
    this.openSocket();
  }

  disconnect(): void {
    const alreadyIdle =
      !this.wantOpen &&
      !this.socket &&
      !this.reconnectTimer &&
      this.connection === 'disconnected';
    this.wantOpen = false;
    this.clearReconnect();
    this.socket?.close();
    this.socket = null;
    this.connection = 'disconnected';
    if (alreadyIdle) return;
    this.emitStatus();
  }

  sendManualOverride(zone: AudioZone, holdMs: number): boolean {
    if (!this.socket || this.connection !== 'connected') return false;
    this.socket.send(encodeManualOverride(zone, holdMs));
    return true;
  }

  private openSocket(): void {
    this.clearReconnect();
    this.socket?.close();
    this.socket = null;
    if (!this.wantOpen || !this.url) return;
    this.connection = 'connecting';
    this.emitStatus();
    const gen = ++this.socketGen;
    try {
      this.socket = this.connectFn(this.url, {
        onOpen: () => {
          if (gen !== this.socketGen) return;
          this.connection = 'connected';
          this.lastError = null;
          this.emitStatus();
        },
        onMessage: (text) => {
          if (gen !== this.socketGen) return;
          const parsed = parseInboundLightMessage(text);
          if (parsed) this.onMessage?.(parsed);
        },
        onClose: () => {
          if (gen !== this.socketGen) return;
          this.socket = null;
          this.connection = 'disconnected';
          this.emitStatus();
          this.scheduleReconnect();
        },
        onError: (err) => {
          if (gen !== this.socketGen) return;
          this.lastError = err.message;
          this.emitStatus();
        },
      });
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : String(err);
      this.connection = 'disconnected';
      this.emitStatus();
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect(): void {
    if (!this.wantOpen) return;
    if (this.reconnectTimer) return;
    this.reconnectTimer = this.setTimeoutFn(() => {
      this.reconnectTimer = null;
      this.openSocket();
    }, this.reconnectMs);
  }

  private clearReconnect(): void {
    if (!this.reconnectTimer) return;
    this.clearTimeoutFn(this.reconnectTimer);
    this.reconnectTimer = null;
  }

  private emitStatus(): void {
    this.onStatus?.(this.getStatus());
  }
}
