/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
/**
 * Companion HTTP REST + WebSocket + Tally + 원격 조작 UI.
 * 기본 bind 0.0.0.0(LAN). Bearer/X-Companion-Token·CORS·명령 허용목록 적용.
 * COMPANION_BIND=127.0.0.1 이면 로컬만.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { ServerResponse, IncomingMessage } from 'node:http';
import type { SharedSyncState } from './sharedStore';
import { getSharedState, patchSharedState } from './sharedStore';
import { parseCompanionCommand } from '../src/companion/commands';
import { buildRemoteCatalog, buildRemoteLiveView, describeRemoteShow } from './remoteCatalog';
import { originAllowed } from './companionOrigin';
import { loginOrRegister, loginSessionOk } from './appLogin';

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
  /** 로컬 Bearer 토큰. 비어 있으면 인증 거부 */
  getToken: () => string;
}

export interface CompanionServer {
  start(port?: number, bindHost?: string): Promise<number>;
  stop(): Promise<void>;
  publishTally(): void;
  readonly running: boolean;
  readonly port: number;
  readonly bindHost: string;
}

interface WsClient {
  socket: import('node:net').Socket;
  alive: boolean;
  authed: boolean;
}

function resolveRemoteUiRoot(): string | null {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.join(here, 'remote-ui'),
    path.join(here, '..', 'electron', 'remote-ui'),
    path.join(process.cwd(), 'electron', 'remote-ui'),
  ];
  for (const dir of candidates) {
    try {
      if (fs.existsSync(path.join(dir, 'index.html'))) return dir;
    } catch {
      /* ignore */
    }
  }
  return null;
}

const REMOTE_MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function tryServeRemoteUi(
  req: IncomingMessage,
  res: ServerResponse,
  pathName: string,
  origin: string | undefined,
): boolean {
  if (req.method !== 'GET' && req.method !== 'HEAD') return false;
  const root = resolveRemoteUiRoot();
  if (!root) return false;

  let rel = pathName;
  if (rel === '/' || rel === '/remote' || rel === '/remote/') {
    rel = '/index.html';
  } else if (rel.startsWith('/remote/')) {
    rel = rel.slice('/remote'.length);
  } else if (
    rel === '/remote.css' ||
    rel === '/remote.js' ||
    rel === '/index.html'
  ) {
    // ok at root
  } else {
    return false;
  }

  const safe = path.normalize(rel).replace(/^(\.\.[/\\])+/, '');
  const filePath = path.join(root, safe);
  if (!filePath.startsWith(root)) {
    res.writeHead(403);
    res.end();
    return true;
  }
  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    return false;
  }
  const ext = path.extname(filePath).toLowerCase();
  const type = REMOTE_MIME[ext] ?? 'application/octet-stream';
  const body = fs.readFileSync(filePath);
  res.writeHead(200, {
    'Content-Type': type,
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
    ...corsHeaders(origin),
  });
  if (req.method !== 'HEAD') res.write(body);
  res.end();
  return true;
}

function corsHeaders(origin: string | undefined): Record<string, string> {
  if (!origin || !originAllowed(origin)) {
    return {
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Companion-Token',
    };
  }
  return {
    'Access-Control-Allow-Origin': origin === 'null' ? 'null' : origin,
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Companion-Token',
    Vary: 'Origin',
  };
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function json(
  res: ServerResponse,
  status: number,
  body: unknown,
  origin?: string,
) {
  const data = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    ...corsHeaders(origin),
  });
  res.end(data);
}

function tokenEquals(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  try {
    return timingSafeEqual(ba, bb);
  } catch {
    return false;
  }
}

function extractToken(req: IncomingMessage, url: URL): string | null {
  const auth = req.headers.authorization;
  if (typeof auth === 'string') {
    const m = /^Bearer\s+(.+)$/i.exec(auth.trim());
    if (m?.[1]) return m[1].trim();
  }
  const header = req.headers['x-companion-token'];
  if (typeof header === 'string' && header.trim()) return header.trim();
  const q = url.searchParams.get('token');
  if (q?.trim()) return q.trim();
  return null;
}

function requireAuth(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
  expected: string,
  origin: string | undefined,
): boolean {
  if (!expected) {
    json(res, 503, { ok: false, error: 'companion token not ready' }, origin);
    return false;
  }
  const got = extractToken(req, url);
  if (got && loginSessionOk(got)) return true;
  if (!got || !tokenEquals(got, expected)) {
    json(res, 401, { ok: false, error: 'unauthorized' }, origin);
    return false;
  }
  return true;
}

function sanitizeCommand(
  raw: unknown,
  source: string,
): CompanionCommandPayload | null {
  const parsed = parseCompanionCommand(raw);
  if (!parsed) return null;
  return {
    ...parsed,
    source: parsed.source ?? source,
    at: parsed.at ?? Date.now(),
  };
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
    fps: (() => {
      const profiles = Array.isArray(state.artNetProfiles)
        ? (state.artNetProfiles as Array<{ id?: string; fps?: number }>)
        : [];
      const active =
        profiles.find((p) => p.id === state.activeArtNetProfileId) ?? profiles[0];
      return typeof active?.fps === 'number' ? active.fps : 40;
    })(),
    artnetFrames: extras.artnetFrames,
    artnetPackets: extras.artnetPackets,
    artnetLastError: extras.artnetLastError,
    outputMode: extras.outputMode,
    companionPort: port,
    showFollow: describeRemoteShow(state).follow,
    showCurrentLabel: describeRemoteShow(state).currentLabel,
    showNextLabel: describeRemoteShow(state).nextLabel,
    showSongEnded: describeRemoteShow(state).songEnded,
    showCurrentIndex: describeRemoteShow(state).currentIndex,
    showStandbyIndex: describeRemoteShow(state).standbyIndex,
    manualLive: Boolean(state.manualLive),
    audioSyncEnabled: Boolean(state.audioSyncSettings?.enabled),
    audioSyncConnection: state.audioSyncStatus?.connection ?? 'disconnected',
    audioSyncBpm: state.audioSyncStatus?.bpm ?? null,
    audioSyncMusicState: state.audioSyncStatus?.musicState ?? 'OFF',
    ...manualFromState(state),
    updatedAt: Date.now(),
  };
}

function manualFromState(state: SharedSyncState): {
  manualR: number;
  manualG: number;
  manualB: number;
  manualPan: number;
  manualTilt: number;
} {
  const values = Array.isArray(state.manualOverrideValues)
    ? (state.manualOverrideValues as Array<{
        kind?: string;
        channel?: number;
        value?: number;
      }>)
    : [];
  const pick = (kind: string, channel: number, fallback: number) => {
    const hit = values.find((v) => v.kind === kind && v.channel === channel);
    return typeof hit?.value === 'number' ? hit.value : fallback;
  };
  return {
    manualR: pick('color', 1, 255),
    manualG: pick('color', 2, 180),
    manualB: pick('color', 3, 80),
    manualPan: pick('pan', 1, 128),
    manualTilt: pick('tilt', 2, 128),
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
  let bindHost = '0.0.0.0';
  const clients = new Set<WsClient>();
  let tallyTimer: ReturnType<typeof setInterval> | null = null;

  function publish() {
    const tally = buildTally(getSharedState(), deps.getTallyExtras(), port);
    deps.onTally?.(tally);
    const msg = JSON.stringify({ type: 'tally', data: tally });
    for (const c of clients) {
      if (!c.authed) continue;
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
    const pathName = url.pathname;
    const origin = req.headers.origin;

    if (origin && !originAllowed(origin) && req.method !== 'OPTIONS') {
      json(res, 403, { ok: false, error: 'origin not allowed' }, origin);
      return;
    }

    if (req.method === 'OPTIONS') {
      if (origin && !originAllowed(origin)) {
        res.writeHead(403);
        res.end();
        return;
      }
      res.writeHead(204, corsHeaders(origin));
      res.end();
      return;
    }

    // 원격 UI 정적 파일 — 무인증(API는 토큰 필수)
    if (tryServeRemoteUi(req, res, pathName, origin)) return;

    // health만 무인증 (로컬 생존 확인)
    if (req.method === 'GET' && (pathName === '/health' || pathName === '/api/health')) {
      json(
        res,
        200,
        {
          ok: true,
          stage: 5,
          companion: true,
          port,
          bindHost,
          auth: true,
          remoteUi: '/remote/',
        },
        origin,
      );
      return;
    }

    if (req.method === 'POST' && pathName === '/api/app-login') {
      const raw = await readBody(req);
      let parsed: { name?: string; phone?: string; password?: string } = {};
      try {
        parsed = JSON.parse(raw || '{}') as typeof parsed;
      } catch {
        json(res, 400, { ok: false, message: '이름·전화번호·비밀번호를 확인하세요' }, origin);
        return;
      }
      const result = loginOrRegister(parsed);
      if (!result.ok) {
        json(res, result.status, { ok: false, message: result.message }, origin);
        return;
      }
      json(res, 200, result, origin);
      return;
    }

    const token = deps.getToken();
    if (!requireAuth(req, res, url, token, origin)) return;

    if (req.method === 'GET' && pathName === '/api/tally') {
      json(res, 200, buildTally(getSharedState(), deps.getTallyExtras(), port), origin);
      return;
    }

    if (req.method === 'GET' && (pathName === '/api/remote' || pathName === '/api/remote-catalog')) {
      json(res, 200, buildRemoteCatalog(getSharedState()), origin);
      return;
    }

    if (req.method === 'GET' && pathName === '/api/remote/live') {
      json(res, 200, buildRemoteLiveView(getSharedState()), origin);
      return;
    }

    if (req.method === 'GET' && pathName === '/api/state') {
      const s = getSharedState();
      const catalog = buildRemoteCatalog(s);
      json(
        res,
        200,
        {
          activeMode: s.activeMode,
          blackout: s.blackout,
          safeLook: s.safeLook,
          hold: s.hold,
          masterDimmer: s.masterDimmer,
          bpm: s.bpm,
          activeOverrideId: s.activeOverrideId,
          reactivePresetId: s.reactivePresetId,
          loopEnabled: s.loopEnabled,
          loopSectionId: s.loopSectionId,
          activeSectionId: s.activeSectionId,
          sections: catalog.sections,
          presets: catalog.presets,
          overrides: catalog.overrides,
        },
        origin,
      );
      return;
    }

    if (req.method === 'POST' && pathName === '/api/command') {
      try {
        const raw = await readBody(req);
        const body = raw ? JSON.parse(raw) : {};
        const cmd = sanitizeCommand(body, 'rest');
        if (!cmd) {
          json(res, 400, { ok: false, error: 'invalid or disallowed command' }, origin);
          return;
        }
        deps.dispatchCommand(cmd);
        applyCommandHints(cmd);
        publish();
        json(res, 200, { ok: true, command: cmd }, origin);
      } catch (err) {
        json(
          res,
          400,
          {
            ok: false,
            error: err instanceof Error ? err.message : String(err),
          },
          origin,
        );
      }
      return;
    }

    // 편의 REST 단축 — 허용목록 명령만
    const shortcuts: Record<string, CompanionCommandPayload> = {
      '/api/mode/1': { op: 'setMode', mode: 1 },
      '/api/mode/2': { op: 'setMode', mode: 2 },
      '/api/mode/3': { op: 'setMode', mode: 3 },
      '/api/blackout': { op: 'toggleBlackout' },
      '/api/safe': { op: 'toggleSafeLook' },
      '/api/hold': { op: 'toggleHold' },
      '/api/tap': { op: 'tapTempo' },
    };
    if (req.method === 'POST' && shortcuts[pathName]) {
      const cmd = sanitizeCommand(
        { ...shortcuts[pathName], source: 'rest' },
        'rest',
      );
      if (!cmd) {
        json(res, 400, { ok: false, error: 'invalid command' }, origin);
        return;
      }
      deps.dispatchCommand(cmd);
      applyCommandHints(cmd);
      publish();
      json(res, 200, { ok: true, command: cmd }, origin);
      return;
    }

    if (req.method === 'POST' && pathName === '/api/master') {
      try {
        const raw = await readBody(req);
        const body = raw ? JSON.parse(raw) : {};
        const value = Number((body as { value?: number }).value);
        const cmd = sanitizeCommand(
          { op: 'setMasterDimmer', value, source: 'rest' },
          'rest',
        );
        if (!cmd) {
          json(res, 400, { ok: false, error: 'invalid command' }, origin);
          return;
        }
        deps.dispatchCommand(cmd);
        if (Number.isFinite(value)) {
          patchSharedState({
            masterDimmer: Math.min(1, Math.max(0, value)),
          });
        }
        publish();
        json(res, 200, { ok: true, command: cmd }, origin);
      } catch (err) {
        json(
          res,
          400,
          {
            ok: false,
            error: err instanceof Error ? err.message : String(err),
          },
          origin,
        );
      }
      return;
    }

    json(res, 404, { ok: false, error: 'not found' }, origin);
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
    get bindHost() {
      return bindHost;
    },

    publishTally: publish,

    start(listenPort = 3920, host = '0.0.0.0') {
      return new Promise((resolve, reject) => {
        if (server) {
          resolve(port);
          return;
        }
        port = listenPort;
        bindHost = host || '0.0.0.0';
        server = http.createServer((req, res) => {
          void handleApi(req, res);
        });

        server.on('upgrade', (req, socket) => {
          const url = new URL(req.url ?? '/', `http://127.0.0.1:${port}`);
          if (url.pathname !== '/ws' && url.pathname !== '/api/ws') {
            socket.destroy();
            return;
          }
          const expected = deps.getToken();
          const got = extractToken(req, url);
          if (!got || !(loginSessionOk(got) || (expected && tokenEquals(got, expected)))) {
            socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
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
          const client: WsClient = { socket, alive: true, authed: true };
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
                  const cmd = sanitizeCommand(
                    { ...obj.command, source: obj.command.source ?? 'ws' },
                    'ws',
                  );
                  if (!cmd) continue;
                  deps.dispatchCommand(cmd);
                  applyCommandHints(cmd);
                  publish();
                } else if (obj && typeof obj === 'object' && 'op' in (obj as object)) {
                  const cmd = sanitizeCommand(
                    { ...(obj as CompanionCommandPayload), source: 'ws' },
                    'ws',
                  );
                  if (!cmd) continue;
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
        server.listen(listenPort, bindHost, () => {
          running = true;
          tallyTimer = setInterval(publish, 1000);
          if (process.env.NODE_ENV !== 'production') {
            console.log(
              `[Companion] REST/WS/remote http://${bindHost}:${listenPort}/ (token required)`,
            );
          }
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
