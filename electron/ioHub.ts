/**
 * 메인 프로세스 I/O 허브 — Art-Net 프레임·OSC 라우팅·콘솔 어댑터 상태.
 * 렌더러 어댑터 클래스와 프로토콜을 맞추되, UDP/Telnet은 여기서 수행한다.
 */
import net from 'node:net';
import type { ArtNetSender, ArtNetProfileConfig } from './artnet';
import type { OscBridge } from './osc';

export interface IoHubConfig {
  artnet: ArtNetSender;
  osc: OscBridge;
}

export interface ConsoleEndpoints {
  titanBaseUrl: string;
  ma2Host: string;
  ma2TelnetPort: number;
  ma2OscPort: number;
}

export function createIoHub(cfg: IoHubConfig) {
  let outputMode: 'direct' | 'console' | 'parallel' = 'direct';
  let consoleTarget: 'none' | 'titan' | 'ma2' = 'none';
  let endpoints: ConsoleEndpoints = {
    titanBaseUrl: process.env.TITAN_HOST || 'http://127.0.0.1:4430',
    ma2Host: process.env.MA2_HOST || '127.0.0.1',
    ma2TelnetPort: Number(process.env.MA2_TELNET_PORT || 30000),
    ma2OscPort: Number(process.env.MA2_OSC_PORT || 8000),
  };

  const recentOsc: Array<{ address: string; args: unknown[]; at: number }> = [];
  /** 직전 송출 프레임 — 채널 동일·주기 내 중복 IPC 스킵 */
  const lastUniverse = new Map<number, Uint8Array>();
  let lastSendAt = 0;
  const MIN_FRAME_GAP_MS = 1000 / 40;

  cfg.osc.onMessage((address, args) => {
    recentOsc.push({ address, args, at: Date.now() });
    if (recentOsc.length > 50) recentOsc.shift();
  });

  function universeMapsEqual(
    next: Map<number, Uint8Array>,
    prev: Map<number, Uint8Array>,
  ): boolean {
    if (next.size !== prev.size) return false;
    for (const [u, buf] of next) {
      const old = prev.get(u);
      if (!old || old.length !== buf.length) return false;
      for (let i = 0; i < buf.length; i++) {
        if (old[i] !== buf[i]) return false;
      }
    }
    return true;
  }

  return {
    setOutputMode(mode: typeof outputMode, target: typeof consoleTarget) {
      outputMode = mode;
      consoleTarget = target;
    },

    getOutputMode() {
      return { mode: outputMode, consoleTarget };
    },

    setEndpoints(next: Partial<ConsoleEndpoints>) {
      endpoints = { ...endpoints, ...next };
    },

    applyArtNetProfile(profile: ArtNetProfileConfig) {
      cfg.artnet.setProfile(profile);
    },

    /**
     * 렌더러가 만든 유니버스 맵을 출력 모드에 따라 송출.
     * universes: { [logicalUniverse]: number[] }
     * 채널 변화 없거나 40FPS 주기 안 중복이면 UDP를 건너뛴다.
     */
    sendDmxFrame(universes: Record<string, number[]>) {
      const shouldArtNet =
        outputMode === 'direct' || outputMode === 'parallel';
      if (!shouldArtNet) return { sent: false, reason: 'console-only' as const };

      const now = Date.now();
      const map = new Map<number, Uint8Array>();
      for (const [k, arr] of Object.entries(universes)) {
        map.set(Number(k), Uint8Array.from(arr));
      }

      if (universeMapsEqual(map, lastUniverse)) {
        return { sent: false, reason: 'unchanged' as const };
      }
      if (now - lastSendAt < MIN_FRAME_GAP_MS * 0.85) {
        return { sent: false, reason: 'rate-limited' as const };
      }

      lastUniverse.clear();
      for (const [u, buf] of map) {
        lastUniverse.set(u, buf);
      }
      lastSendAt = now;
      cfg.artnet.sendFrame(map);
      return { sent: true as const, packets: map.size };
    },

    async fireTitanCue(userNumber: number, level = 1) {
      if (outputMode === 'direct') {
        return { ok: false, detail: 'direct mode — console skipped' };
      }
      if (consoleTarget !== 'titan' && outputMode === 'console') {
        return { ok: false, detail: 'console target is not titan' };
      }
      const base = endpoints.titanBaseUrl.replace(/\/+$/, '');
      const url =
        `${base}/titan/script/2/Playbacks/FirePlaybackAtLevel` +
        `?userNumber=${userNumber}&level=${level}&bool=true`;
      try {
        const res = await fetch(url);
        return { ok: res.ok, detail: `HTTP ${res.status}` };
      } catch (err) {
        return {
          ok: false,
          detail: err instanceof Error ? err.message : String(err),
        };
      }
    },

    /** MA2 Telnet 한 줄 전송 (비밀번호는 호출 측에서만) */
    sendMa2Telnet(line: string): Promise<{ ok: boolean; detail: string }> {
      if (outputMode === 'direct') {
        return Promise.resolve({
          ok: false,
          detail: 'direct mode — console skipped',
        });
      }
      return new Promise((resolve) => {
        const socket = net.connect(
          {
            host: endpoints.ma2Host,
            port: endpoints.ma2TelnetPort,
          },
          () => {
            socket.write(`${line}\r\n`);
            socket.end();
            resolve({ ok: true, detail: 'telnet sent' });
          },
        );
        socket.setTimeout(2000);
        socket.on('error', (err) => {
          resolve({ ok: false, detail: err.message });
        });
        socket.on('timeout', () => {
          socket.destroy();
          resolve({ ok: false, detail: 'telnet timeout' });
        });
      });
    },

    sendMa2Osc(address: string, args: Array<number | string>) {
      if (outputMode === 'direct') {
        return { ok: false, detail: 'direct mode' };
      }
      cfg.osc.send(endpoints.ma2Host, endpoints.ma2OscPort, address, args);
      return { ok: true, detail: 'osc sent' };
    },

    drainRecentOsc() {
      const copy = [...recentOsc];
      recentOsc.length = 0;
      return copy;
    },

    getArtNetStats() {
      return cfg.artnet.stats;
    },
  };
}

export type IoHub = ReturnType<typeof createIoHub>;
