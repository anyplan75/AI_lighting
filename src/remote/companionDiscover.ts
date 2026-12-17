/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
/**
 * AI Lighting Remote 앱이 같은 Wi-Fi Companion을 찾을 때 쓰는 규칙.
 * 토큰은 다루지 않는다. 앱 화면에서만 입력한다.
 */

export const COMPANION_PORT = 3920;

export interface CompanionHealth {
  ok?: boolean;
  companion?: boolean;
  port?: number;
  remoteUi?: string;
}

/** Companion /api/health 응답인지 확인 */
export function isCompanionHealth(body: unknown): boolean {
  if (!body || typeof body !== 'object') return false;
  const h = body as CompanionHealth;
  return h.ok === true && h.companion === true;
}

/** 호스트 입력을 http://IP:3920 origin으로 맞춘다 */
export function normalizeCompanionHost(raw: string): string {
  let h = String(raw || '').trim();
  if (!h) return '';
  if (!/^https?:\/\//i.test(h)) h = 'http://' + h;
  try {
    const u = new URL(h);
    if (!u.port) u.port = String(COMPANION_PORT);
    return u.origin;
  } catch {
    return h.replace(/\/+$/, '').replace(/\/remote\/?$/i, '');
  }
}

/** 앱이 열 Companion 원격 UI 주소. 토큰은 넣지 않는다. */
export function companionRemoteUrl(host: string): string {
  const origin = normalizeCompanionHost(host);
  if (!origin) return '';
  return origin.replace(/\/+$/, '') + '/remote/';
}

/** IPv4 /24 대역의 호스트 후보(자기 자신 제외) */
export function subnetHostCandidates(ipv4: string): string[] {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ipv4.trim());
  if (!m) return [];
  const parts = m.slice(1).map(Number);
  if (parts.some((n) => n > 255)) return [];
  const prefix = parts[0] + '.' + parts[1] + '.' + parts[2] + '.';
  const self = parts[3];
  const out: string[] = [];
  for (let i = 1; i <= 254; i++) {
    if (i === self) continue;
    out.push(prefix + i);
  }
  return out;
}

/** 사설 LAN IPv4인지 */
export function isPrivateLanIPv4(ip: string): boolean {
  if (ip === '127.0.0.1') return true;
  if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(ip)) return true;
  if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(ip)) return true;
  const m = /^172\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/.exec(ip);
  if (m) {
    const n = Number(m[1]);
    return n >= 16 && n <= 31;
  }
  return false;
}
