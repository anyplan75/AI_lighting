/**
 * Companion 로컬 HTTP REST + WebSocket + Tally.
 * 127.0.0.1 전용. 명령은 IPC로 렌더러에 전달하고 공유 스토어를 갱신한다.
 */
import http from 'node:http';
import { createHash, randomBytes } from 'node:crypto';
import type { ServerResponse, IncomingMessage } from 'node:http';
import type { SharedSyncState } from './sharedStore';
import { getSharedState, patchSharedState } from './sharedStore';

export type CompanionCommandPayload = Record<string, unknown>;

export interface CompanionServerDeps {
  getTallyExtras: () => {
    artnetRunning: boolean;
    artnetFrames: number;
    artnetPackets: number;
    artnetLastError: string | null;
    outputMode: string;
  };
  /** 렌더러에 명령 전달. true면 Live가 처리함 */
  dispatchCommand: (cmd: CompanionCommandPayload) => void;
  /** OSC 등으로 Tally를 내보낼 때 */
  onTally?: (tally: Record<string, unknown>) => void;
}

export interface CompanionServer {
  start(port?: number): Promise<number>;
  stop(): Promise<void>;
  publishTally(): void;
  readonly running: boolean;
  readonly port: number;
}

interface WsClient {
  socket: import('node:net').Socket;
  alive: boolean;
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function json(res: ServerResponse, status: number, body: unknown) {
  const data = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(data);
}

function buildTally(
  state: SharedSyncState,
  extras: ReturnType<CompanionServerDeps['getTallyExtras']>,
  port: number,
): Record<string, unknown> {
  return {
    blackout: Boolean(state.blackout),
    safeLook: Boolean(state.safeLook),
    hold: Boolean(state.hold),
    activeMode: state.activeMode,
    activeOverrideId: state.activeOverrideId ?? null,
    masterDimmer: state.masterDimmer,
    bpm: state.bpm,
    syncSource: state.syncSource,
    playing: state.playing,
    loopEnabled: state.loopEnabled,
    loopSectionId: state.loopSectionId,
    activeSectionId: state.activeSectionId,
    reactivePresetId: state.reactivePresetId,
    failoverActive: Boolean(state.failoverActive),
    failoverReason: state.failoverReason ?? null,
    failoverAction: state.failoverAction ?? null,
    artnetRunning: extras.artnetRunning,
    artnetFrames: extras.artnetFrames,
    artnetPackets: extras.artnetPackets,
    artnetLastError: extras.artnetLastError,
    outputMode: extras.outputMode,
    companionPort: port,
    updatedAt: Date.now(),
  };
}

/** 최소 WebSocket 텍스트 프레임 (서버→클라) */
function wsSendText(socket: import('node:net').Socket, text: string) {
  const payload = Buffer.from(text, 'utf8');
  const len = payload.length;
  let header: Buffer;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x81;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x81;
    header[1] = 127;
    header.writeUInt32BE(0, 2);
    header.writeUInt32BE(len, 6);
  }
  socket.write(Buffer.concat([header, payload]));
}

function acceptWs(key: string): string {
  return createHash('sha1')
    .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
    .digest('base64');
}

/** 클라→서버 마스크 프레임에서 텍스트 추출(간단) */
function parseWsTextFrames(buf: Buffer): string[] {
  const out: string[] = [];
  let offset = 0;
  while (offset + 2 <= buf.length) {
    const b1 = buf[offset]!;
    const b2 = buf[offset + 1]!;
    const opcode = b1 & 0x0f;
    const masked = (b2 & 0x80) !== 0;
    let len = b2 & 0x7f;
    let pos = offset + 2;
    if (len === 126) {
      if (pos + 2 > buf.length) break;
      len = buf.readUInt16BE(pos);
      pos += 2;
    } else if (len === 127) {
      if (pos + 8 > buf.length) break;
      len = Number(buf.readBigUInt64BE(pos));
      pos += 8;
    }
    let mask: Buffer | null = null;
    if (masked) {
      if (pos + 4 > buf.length) break;
      mask = buf.subarray(pos, pos + 4);
      pos += 4;
    }
    if (pos + len > buf.length) break;
    const data = Buffer.from(buf.subarray(pos, pos + len));
    if (mask) {
      for (let i = 0; i < data.length; i++) {
        data[i] = data[i]! ^ mask[i % 4]!;
      }
    }
    pos += len;
    offset = pos;
    if (opcode === 0x8) break; // close
    if (opcode === 0x1 || opcode === 0x2) {
      out.push(data.toString('utf8'));
    }
  }
  return out;
}

export function createCompanionServer(
  deps: CompanionServerDeps,
): CompanionServer {
  let server: http.Server | null = null;
  let running = false;
  let port = 3920;
  const clients = new Set<WsClient>();
  let tallyTimer: ReturnType<typeof setInterval> | null = null;

  function publish() {
    const tally = buildTally(getSharedState(), deps.getTallyExtras(), port);
    deps.onTally?.(tally);
    const msg = JSON.stringify({ type: 'tally', data: tally });
    for (const c of clients) {
      try {
        wsSendText(c.socket, msg);
      } catch {
        c.alive = false;
      }
    }
    for (const c of clients) {
      if (!c.alive) {
        clients.delete(c);
        try {
          c.socket.destroy();
        } catch {
          /* ignore */
        }
      }
    }
  }

  async function handleApi(req: IncomingMessage, res: ServerResponse) {
    const url = new URL(req.url ?? '/', `http://127.0.0.1:${port}`);
    const path = url.pathname;

    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      });
      res.end();
      return;
    }

    if (req.method === 'GET' && (path === '/health' || path === '/api/health')) {
      json(res, 200, { ok: true, stage: 5, companion: true, port });
      return;
    }

    if (req.method === 'GET' && path === '/api/tally') {
      json(res, 200, buildTally(getSharedState(), deps.getTallyExtras(), port));
      return;
    }

    if (req.method === 'GET' && path === '/api/state') {
      const s = getSharedState();
      json(res, 200, {
        activeMode: s.activeMode,
        blackout: s.blackout,
        safeLook: s.safeLook,
        hold: s.hold,
        masterDimmer: s.masterDimmer,
        bpm: s.bpm,
        activeOverrideId: s.activeOverrideId,
        reactivePresetId: s.reactivePresetId,
        loopEnabled: s.loopEnabled,
        activeSectionId: s.activeSectionId,
      });
      return;
    }

    if (req.method === 'POST' && path === '/api/command') {
      try {
        const raw = await readBody(req);
        const body = raw ? JSON.parse(raw) : {};
        const cmd = {
          ...(typeof body === 'object' && body ? body : {}),
          source: (body as { source?: string })?.source ?? 'rest',
          at: Date.now(),
        } as CompanionCommandPayload;
        deps.dispatchCommand(cmd);
        // 즉시 반영 가능한 필드는 공유 스토어에도 힌트
        applyCommandHints(cmd);
        publish();
        json(res, 200, { ok: true, command: cmd });
      } catch (err) {
        json(res, 400, {
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        });
      }
      return;
    }

    // 편의 REST 단축
    const shortcuts: Record<string, CompanionCommandPayload> = {
      '/api/mode/1': { op: 'setMode', mode: 1 },
      '/api/mode/2': { op: 'setMode', mode: 2 },
      '/api/mode/3': { op: 'setMode', mode: 3 },
      '/api/blackout': { op: 'toggleBlackout' },
      '/api/safe': { op: 'toggleSafeLook' },
      '/api/hold': { op: 'toggleHold' },
      '/api/tap': { op: 'tapTempo' },
    };
    if (req.method === 'POST' && shortcuts[path]) {
      const cmd = {
        ...shortcuts[path],
        source: 'rest',
        at: Date.now(),
      };
      deps.dispatchCommand(cmd);
      applyCommandHints(cmd);
      publish();
      json(res, 200, { ok: true, command: cmd });
      return;
    }

    if (req.method === 'POST' && path === '/api/master') {
      try {
        const raw = await readBody(req);
        const body = raw ? JSON.parse(raw) : {};
        const value = Number((body as { value?: number }).value);
        const cmd = {
          op: 'setMasterDimmer',
          value,
          source: 'rest',
          at: Date.now(),
        };
        deps.dispatchCommand(cmd);
        if (Number.isFinite(value)) {
          patchSharedState({
            masterDimmer: Math.min(1, Math.max(0, value)),
          });
        }
        publish();
        json(res, 200, { ok: true, command: cmd });
      } catch (err) {
        json(res, 400, {
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        });
      }
      return;
    }

    json(res, 404, { ok: false, error: 'not found' });
  }

  function applyCommandHints(cmd: CompanionCommandPayload) {
    const op = cmd.op;
    if (op === 'setMode' && cmd.mode != null) {
      const mode =
        cmd.mode === 1 || cmd.mode === 'timeline'
          ? 'timeline'
          : cmd.mode === 2 || cmd.mode === 'section'
            ? 'section'
            : cmd.mode === 3 || cmd.mode === 'reactive'
              ? 'reactive'
              : null;
      if (mode) patchSharedState({ activeMode: mode });
    }
    if (op === 'setMasterDimmer' && typeof cmd.value === 'number') {
      patchSharedState({
        masterDimmer: Math.min(1, Math.max(0, cmd.value as number)),
      });
    }
    if (op === 'setBlackout' && typeof cmd.value === 'boolean') {
      patchSharedState({ blackout: cmd.value as boolean });
    }
    if (op === 'setSafeLook' && typeof cmd.value === 'boolean') {
      patchSharedState({ safeLook: cmd.value as boolean });
    }
    if (op === 'setHold' && typeof cmd.value === 'boolean') {
      patchSharedState({ hold: cmd.value as boolean });
    }
    if (op === 'setOverride') {
      patchSharedState({
        activeOverrideId:
          cmd.overrideId === undefined
            ? null
            : (cmd.overrideId as string | null),
      });
    }
    if (op === 'setPreset' && typeof cmd.presetId === 'string') {
      patchSharedState({ reactivePresetId: cmd.presetId });
    }
  }

  return {
    get running() {
      return running;
    },
    get port() {
      return port;
    },

    publishTally: publish,

    start(listenPort = 3920) {
      return new Promise((resolve, reject) => {
        if (server) {
          resolve(port);
          return;
        }
        port = listenPort;
        server = http.createServer((req, res) => {
          void handleApi(req, res);
        });

        server.on('upgrade', (req, socket) => {
          const url = new URL(req.url ?? '/', `http://127.0.0.1:${port}`);
          if (url.pathname !== '/ws' && url.pathname !== '/api/ws') {
            socket.destroy();
            return;
          }
          const key = req.headers['sec-websocket-key'];
          if (!key || typeof key !== 'string') {
            socket.destroy();
            return;
          }
          const accept = acceptWs(key);
          socket.write(
            'HTTP/1.1 101 Switching Protocols\r\n' +
              'Upgrade: websocket\r\n' +
              'Connection: Upgrade\r\n' +
              `Sec-WebSocket-Accept: ${accept}\r\n` +
              '\r\n',
          );
          const client: WsClient = { socket, alive: true };
          clients.add(client);
          wsSendText(
            socket,
            JSON.stringify({
              type: 'hello',
              data: {
                stage: 5,
                nonce: randomBytes(4).toString('hex'),
              },
            }),
          );
          publish();

          socket.on('data', (buf) => {
            try {
              const texts = parseWsTextFrames(buf);
              for (const text of texts) {
                let body: unknown;
                try {
                  body = JSON.parse(text);
                } catch {
                  continue;
                }
                const obj = body as {
                  type?: string;
                  command?: CompanionCommandPayload;
                };
                if (obj.type === 'command' && obj.command) {
                  const cmd = {
                    ...obj.command,
                    source: obj.command.source ?? 'ws',
                    at: Date.now(),
                  };
                  deps.dispatchCommand(cmd);
                  applyCommandHints(cmd);
                  publish();
                } else if (obj && typeof obj === 'object' && 'op' in (obj as object)) {
                  const cmd = {
                    ...(obj as CompanionCommandPayload),
                    source: 'ws',
                    at: Date.now(),
                  };
                  deps.dispatchCommand(cmd);
                  applyCommandHints(cmd);
                  publish();
                }
              }
            } catch {
              /* ignore */
            }
          });
          socket.on('close', () => clients.delete(client));
          socket.on('error', () => {
            clients.delete(client);
          });
        });

        server.once('error', reject);
        server.listen(listenPort, '127.0.0.1', () => {
          running = true;
          tallyTimer = setInterval(publish, 1000);
          console.log(
            `[Companion] REST/WS http://127.0.0.1:${listenPort}/  ws://127.0.0.1:${listenPort}/ws`,
          );
          resolve(listenPort);
        });
      });
    },

    stop() {
      return new Promise((resolve) => {
        if (tallyTimer) {
          clearInterval(tallyTimer);
          tallyTimer = null;
        }
        for (const c of clients) {
          try {
            c.socket.destroy();
          } catch {
            /* ignore */
          }
        }
        clients.clear();
        if (!server) {
          running = false;
          resolve();
          return;
        }
        server.close(() => {
          server = null;
          running = false;
          resolve();
        });
      });
    },
  };
}
