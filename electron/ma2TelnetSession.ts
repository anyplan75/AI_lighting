/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
/**
 * grandMA2 Telnet 세션 — 한 줄 보내고 응답을 모은다.
 * 비밀번호는 인자로만 받고 로그에 남기지 않는다.
 */
import net from 'node:net';

export interface Ma2TelnetResult {
  ok: boolean;
  detail: string;
  response: string;
}

export function ma2TelnetCommand(opts: {
  host: string;
  port: number;
  lines: string[];
  /** 응답 수집 시간(ms) */
  waitMs?: number;
}): Promise<Ma2TelnetResult> {
  const waitMs = opts.waitMs ?? 800;
  return new Promise((resolve) => {
    let settled = false;
    const chunks: Buffer[] = [];
    const socket = net.connect(
      { host: opts.host, port: opts.port },
      () => {
        for (const line of opts.lines) {
          // 비밀번호가 포함된 Login 줄도 전송만 하고 로그하지 않음
          socket.write(`${line}\r\n`);
        }
      },
    );
    socket.setTimeout(Math.max(2000, waitMs + 500));
    socket.on('data', (buf) => {
      chunks.push(buf);
    });
    const finish = (ok: boolean, detail: string) => {
      if (settled) return;
      settled = true;
      try {
        socket.destroy();
      } catch {
        /* ignore */
      }
      const response = Buffer.concat(chunks).toString('utf8');
      resolve({ ok, detail, response });
    };
    socket.on('error', (err) => finish(false, err.message));
    socket.on('timeout', () => finish(chunks.length > 0, 'telnet timeout'));
    socket.on('end', () => finish(true, 'telnet end'));
    setTimeout(() => {
      finish(true, 'telnet wait done');
    }, waitMs);
  });
}
