/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
/**
 * Companion CORS Origin 허용.
 * 사설 LAN·로컬 Vite와 Capacitor iOS 앱(capacitor://localhost)만 연다.
 */

const CORS_ALLOW_ORIGINS = new Set([
  'http://127.0.0.1:5173',
  'http://localhost:5173',
  'http://127.0.0.1:4173',
  'http://localhost:4173',
  'capacitor://localhost',
  'ionic://localhost',
  'null',
]);

export function isPrivateLanHost(hostname: string): boolean {
  if (hostname === '127.0.0.1' || hostname === 'localhost') return true;
  if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(hostname)) return true;
  if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(hostname)) return true;
  const m = /^172\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/.exec(hostname);
  if (m) {
    const n = Number(m[1]);
    return n >= 16 && n <= 31;
  }
  return false;
}

/** Capacitor 앱·사설망·로컬 개발 Origin만 허용 */
export function originAllowed(origin: string | undefined): boolean {
  if (!origin) return true; // curl·네이티브 클라(Origin 없음)
  if (CORS_ALLOW_ORIGINS.has(origin)) return true;
  try {
    const u = new URL(origin);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    if (isPrivateLanHost(u.hostname)) return true;
  } catch {
    /* ignore */
  }
  return false;
}
