/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
/**
 * 앱 자체 로그인 — 이름·전화번호·비밀번호.
 * 계정 해시는 userData secrets에만 두고, 스마트인터컴에는 연결하지 않는다.
 */
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { ensureSecretsDir, writeSecretFile } from './secrets';

interface AccountRow {
  name: string;
  phone: string;
  salt: string;
  hash: string;
}

interface AccountFile {
  accounts: AccountRow[];
}

const sessions = new Map<string, { name: string; phone: string; exp: number }>();
let dataRoot = '';

export function initAppLogin(root: string): void {
  dataRoot = root;
}

function accountsPath(): string {
  return path.join(ensureSecretsDir(dataRoot), 'login-accounts.json');
}

export function digitsPhone(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  return digits.length === 10 || digits.length === 11 ? digits : '';
}

function loadAccounts(): AccountRow[] {
  const file = accountsPath();
  if (!fs.existsSync(file)) return [];
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as AccountFile;
    return Array.isArray(raw.accounts) ? raw.accounts.filter((a) => a?.phone && a?.hash && a?.salt) : [];
  } catch {
    return [];
  }
}

function saveAccounts(accounts: AccountRow[]): void {
  writeSecretFile(accountsPath(), JSON.stringify({ accounts }, null, 2));
}

function hashPassword(password: string, saltHex: string): string {
  return scryptSync(password, Buffer.from(saltHex, 'hex'), 32).toString('hex');
}

function safeEqualHex(a: string, b: string): boolean {
  try {
    const ba = Buffer.from(a, 'hex');
    const bb = Buffer.from(b, 'hex');
    if (ba.length !== bb.length) return false;
    return timingSafeEqual(ba, bb);
  } catch {
    return false;
  }
}

function mintSession(name: string, phone: string): { token: string; exp: number } {
  const token = randomBytes(24).toString('hex');
  const exp = Math.floor(Date.now() / 1000) + 60 * 60 * 12;
  sessions.set(token, { name, phone, exp });
  return { token, exp };
}

export function loginSessionOk(token: string): boolean {
  const row = sessions.get(token);
  if (!row) return false;
  if (row.exp < Math.floor(Date.now() / 1000)) {
    sessions.delete(token);
    return false;
  }
  return true;
}

export function loginOrRegister(input: {
  name?: string;
  phone?: string;
  password?: string;
}):
  | { ok: true; token: string; exp: number; name: string; phone: string; created: boolean }
  | { ok: false; status: number; message: string } {
  const name = String(input.name || '').trim();
  const phone = digitsPhone(String(input.phone || ''));
  const password = String(input.password || '').trim();
  if (!name) return { ok: false, status: 400, message: '이름을 입력하세요' };
  if (!phone) return { ok: false, status: 400, message: '전화번호는 숫자 10~11자리여야 합니다' };
  if (password.length < 4) return { ok: false, status: 400, message: '비밀번호는 4자 이상이어야 합니다' };
  if (!dataRoot) return { ok: false, status: 503, message: '로그인 저장소가 준비되지 않았습니다' };

  const accounts = loadAccounts();
  const prev = accounts.find((a) => a.phone === phone);
  if (!prev) {
    const salt = randomBytes(16).toString('hex');
    accounts.push({ name, phone, salt, hash: hashPassword(password, salt) });
    saveAccounts(accounts);
    const minted = mintSession(name, phone);
    return { ok: true, ...minted, name, phone, created: true };
  }
  if (prev.name !== name || !safeEqualHex(hashPassword(password, prev.salt), prev.hash)) {
    return { ok: false, status: 401, message: '이름·전화번호·비밀번호를 확인하세요' };
  }
  const minted = mintSession(name, phone);
  return { ok: true, ...minted, name, phone, created: false };
}
