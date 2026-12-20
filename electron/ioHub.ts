/**
 * 메인 프로세스 I/O 허브 — Art-Net 프레임·OSC 라우팅·콘솔 어댑터 상태.
 * 렌더러 어댑터 클래스와 프로토콜을 맞추되, UDP/Telnet은 여기서 수행한다.
 */
import net from 'node:net';
import type { ArtNetSender, ArtNetProfileConfig } from './artnet';
import {
  createArtNetReceiver,
  type ArtNetReceiver,
  type ArtNetRxFrame,
} from './artnetReceiver';
import type { OscBridge } from './osc';
import { ma2TelnetCommand } from './ma2TelnetSession';

export interface IoHubConfig {
  artnet: ArtNetSender;
  osc: OscBridge;
  /** 테스트용 주입. 없으면 내부 생성 */
  artnetRx?: ArtNetReceiver;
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

  const artnetRx = cfg.artnetRx ?? createArtNetReceiver();
  const recentOsc: Array<{ address: string; args: unknown[]; at: number }> = [];
  const recentMa2Osc: Array<{ address: string; args: unknown[]; at: number }> =
    [];

  cfg.osc.onMessage((address, args) => {
    const row = { address, args, at: Date.now() };
    recentOsc.push(row);
    if (recentOsc.length > 50) recentOsc.shift();
    // MA2·gma2 피드백으로 보이는 주소만 따로 보관
    const a = address.toLowerCase();
    if (
      a.startsWith('/gma2') ||
      a.startsWith('/ma/') ||
      a.includes('grandmaster') ||
      a.includes('/cmd')
    ) {
      recentMa2Osc.push(row);
      if (recentMa2Osc.length > 40) recentMa2Osc.shift();
    }
  });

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

    getEndpoints(): ConsoleEndpoints {
      return { ...endpoints };
    },

    applyArtNetProfile(profile: ArtNetProfileConfig) {
      cfg.artnet.setProfile(profile);
    },

    /**
     * 렌더러가 만든 유니버스 맵을 출력 모드에 따라 송출.
     * universes: { [logicalUniverse]: number[] }
     */
    sendDmxFrame(universes: Record<string, number[]>) {
      const shouldArtNet =
        outputMode === 'direct' || outputMode === 'parallel';
      if (!shouldArtNet) return { sent: false, reason: 'console-only' as const };

      const map = new Map<number, Uint8Array>();
      for (const [k, arr] of Object.entries(universes)) {
        map.set(Number(k), Uint8Array.from(arr));
      }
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

    /**
     * Telnet으로 여러 줄을 보내고 응답을 모은다 (List Cue 등).
     * Login 줄에 비밀번호가 있어도 로그에 찍지 않는다.
     */
    async queryMa2Telnet(
      lines: string[],
      waitMs = 900,
    ): Promise<{ ok: boolean; detail: string; response: string }> {
      if (outputMode === 'direct') {
        return {
          ok: false,
          detail: 'direct mode — console skipped',
          response: '',
        };
      }
      return ma2TelnetCommand({
        host: endpoints.ma2Host,
        port: endpoints.ma2TelnetPort,
        lines,
        waitMs,
      });
    },

    /** `.env`의 MA2_PASSWORD로 Login 후 한 줄 명령 */
    async ma2LoginAndRun(
      commandLine?: string,
    ): Promise<{ ok: boolean; detail: string; response: string }> {
      const password = process.env.MA2_PASSWORD || '';
      const user = process.env.MA2_USER || 'administrator';
      const lines: string[] = [];
      if (password) {
        lines.push(`Login ${user} ${password}`);
      }
      if (commandLine) lines.push(commandLine);
      if (!lines.length) {
        return {
          ok: false,
          detail: 'MA2_PASSWORD 없음 — .env에만 두세요',
          response: '',
        };
      }
      return this.queryMa2Telnet(lines);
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

    drainMa2Osc() {
      const copy = [...recentMa2Osc];
      recentMa2Osc.length = 0;
      return copy;
    },

    async startArtNetRx(opts?: {
      port?: number;
      bindHost?: string;
      sourceIp?: string | null;
    }) {
      await artnetRx.start(opts);
      return { running: artnetRx.running, stats: artnetRx.stats };
    },

    async stopArtNetRx() {
      await artnetRx.stop();
      return { running: artnetRx.running };
    },

    drainArtNetRx(): ArtNetRxFrame[] {
      return artnetRx.drain();
    },

    getArtNetRxStats() {
      return { running: artnetRx.running, ...artnetRx.stats };
    },

    getArtNetStats() {
      return cfg.artnet.stats;
    },
  };
}

export type IoHub = ReturnType<typeof createIoHub>;
