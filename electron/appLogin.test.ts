/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { initAppLogin, loginOrRegister, loginSessionOk } from './appLogin';

const dirs: string[] = [];

afterEach(() => {
  for (const dir of dirs) fs.rmSync(dir, { recursive: true, force: true });
  dirs.length = 0;
});

describe('이름·전화번호·비밀번호 로그인', () => {
  it('첫 로그인은 계정을 만들고, 같은 세 칸으로 다시 들어간다', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ailight-login-'));
    dirs.push(dir);
    initAppLogin(dir);
    const first = loginOrRegister({ name: '준', phone: '010-1234-5678', password: 'pass' });
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.created).toBe(true);
    expect(loginSessionOk(first.token)).toBe(true);
    const again = loginOrRegister({ name: '준', phone: '01012345678', password: 'pass' });
    expect(again.ok).toBe(true);
    const bad = loginOrRegister({ name: '준', phone: '01012345678', password: 'nope' });
    expect(bad.ok).toBe(false);
  });
});
