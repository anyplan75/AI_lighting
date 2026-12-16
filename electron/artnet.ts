/**
 * Art-Net UDP 6454 실송출 — 다중 프로파일(유니캐스트 IP 목록/브로드캐스트,
 * FPS 30–44, ArtSync, Net/Subnet/Universe).
 */
import dgram from 'node:dgram';
import {
  buildArtDmxPacket,
  buildArtSyncPacket,
  clampFps,
} from './artnetPacket';

export const ARTNET_PORT = 6454;

export interface ArtNetAddressConfig {
  net: number;
  subnet: number;
  universe: number;
}

export interface ArtNetProfileConfig {
  id: string;
  name: string;
  transport: 'unicast' | 'broadcast';
  unicastIps: string[];
  broadcastAddress: string;
  fps: number;
  artSync: boolean;
  address: ArtNetAddressConfig;
  /** 논리 universe(문자열 키) → Art-Net universe nibble */
  universeMap?: Record<string, number>;
  enabled: boolean;
}

export interface ArtNetLastFrame {
  at: number;
  universes: Record<string, number[]>;
  packetBytes: number;
  destinations: string[];
  profileId: string;
  profileName: string;
}

export interface ArtNetSender {
  start(): Promise<void>;
  stop(): Promise<void>;
  setProfile(profile: ArtNetProfileConfig): void;
  getProfile(): ArtNetProfileConfig | null;
  /** 논리 universe(1-based)와 512ch 이하 데이터 */
  sendUniverse(logicalUniverse: number, data: Uint8Array): void;
  /** 여러 유니버스 + 선택적 ArtSync */
  sendFrame(universes: Map<number, Uint8Array>): void;
  getLastFrame(): ArtNetLastFrame | null;
  readonly running: boolean;
  readonly stats: { frames: number; packets: number; lastError: string | null };
}

const DEFAULT_PROFILE: ArtNetProfileConfig = {
  id: 'artnet-main',
  name: 'Art-Net Main',
  transport: 'unicast',
  unicastIps: ['127.0.0.1'],
  broadcastAddress: '255.255.255.255',
  fps: 40,
  artSync: true,
  address: { net: 0, subnet: 0, universe: 0 },
  universeMap: { '1': 0, '2': 1 },
  enabled: true,
};

export function createArtNetSender(
  initial: ArtNetProfileConfig = DEFAULT_PROFILE,
): ArtNetSender {
  let socket: dgram.Socket | null = null;
  let running = false;
  let profile: ArtNetProfileConfig = { ...initial };
  let sequence = 1;
  const stats = { frames: 0, packets: 0, lastError: null as string | null };
  let lastFrame: ArtNetLastFrame | null = null;

  function nextSequence(): number {
    sequence = sequence >= 255 ? 1 : sequence + 1;
    return sequence;
  }

  function resolvePortUniverse(logicalUniverse: number): number {
    const mapped = profile.universeMap?.[String(logicalUniverse)];
    if (typeof mapped === 'number') return mapped & 0x0f;
    // 논리 1 → 0번 포트 기본
    return Math.max(0, (logicalUniverse - 1) & 0x0f);
  }

  function destinations(): string[] {
    if (profile.transport === 'broadcast') {
      return [profile.broadcastAddress || '255.255.255.255'];
    }
    const ips = profile.unicastIps.filter(Boolean);
    return ips.length > 0 ? ips : ['127.0.0.1'];
  }

  function sendBuffer(buf: Buffer) {
    if (!socket || !running || !profile.enabled) return;
    for (const host of destinations()) {
      try {
        socket.send(buf, 0, buf.length, ARTNET_PORT, host, (err) => {
          if (err) stats.lastError = err.message;
        });
        stats.packets += 1;
      } catch (err) {
        stats.lastError = err instanceof Error ? err.message : String(err);
      }
    }
  }

  return {
    get running() {
      return running;
    },
    get stats() {
      return { ...stats };
    },

    getLastFrame() {
      if (!lastFrame) return null;
      return {
        ...lastFrame,
        universes: Object.fromEntries(
          Object.entries(lastFrame.universes).map(([k, v]) => [k, [...v]]),
        ),
      };
    },

    async start() {
      if (running) return;
      socket = dgram.createSocket('udp4');
      await new Promise<void>((resolve, reject) => {
        socket!.once('error', reject);
        socket!.bind(0, () => {
          try {
            socket!.setBroadcast(true);
          } catch {
            /* 일부 환경에서 브로드캐스트 불가 — 유니캐스트는 유지 */
          }
          socket!.removeListener('error', reject);
          resolve();
        });
      });
      running = true;
      console.log(
        `[Art-Net] UDP ready → ${profile.transport} ${destinations().join(',')} :${ARTNET_PORT} @${clampFps(profile.fps)}fps`,
      );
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
      console.log('[Art-Net] stop');
    },

    setProfile(next) {
      const fps = clampFps(next.fps);
      const unicastIps = [...(next.unicastIps ?? [])];
      const same =
        profile.id === next.id &&
        profile.name === next.name &&
        profile.fps === fps &&
        profile.transport === next.transport &&
        profile.artSync === next.artSync &&
        profile.unicastIps.join(',') === unicastIps.join(',');
      if (same) return;
      profile = {
        ...next,
        fps,
        unicastIps,
      };
      console.log(
        `[Art-Net] profile → ${profile.name} (${profile.transport}, fps=${profile.fps}, sync=${profile.artSync})`,
      );
    },

    getProfile() {
      return { ...profile, unicastIps: [...profile.unicastIps] };
    },

    sendUniverse(logicalUniverse, data) {
      if (!running || !profile.enabled) return;
      const packet = buildArtDmxPacket({
        sequence: nextSequence(),
        net: profile.address.net,
        subnet: profile.address.subnet,
        universe: resolvePortUniverse(logicalUniverse),
        data,
      });
      sendBuffer(packet);
    },

    sendFrame(universes) {
      if (!running || !profile.enabled) return;
      let packetBytes = 0;
      const snap: Record<string, number[]> = {};
      for (const [logical, data] of universes) {
        const packet = buildArtDmxPacket({
          sequence: nextSequence(),
          net: profile.address.net,
          subnet: profile.address.subnet,
          universe: resolvePortUniverse(logical),
          data,
        });
        sendBuffer(packet);
        packetBytes += packet.length;
        snap[String(logical)] = Array.from(data.subarray(0, 512));
      }
      if (profile.artSync) {
        const sync = buildArtSyncPacket();
        sendBuffer(sync);
        packetBytes += sync.length;
      }
      stats.frames += 1;
      lastFrame = {
        at: Date.now(),
        universes: snap,
        packetBytes,
        destinations: destinations(),
        profileId: profile.id,
        profileName: profile.name,
      };
    },
  };
}
