import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  ensureSecretsDir,
  hasLlmApiKey,
  loadLlmApiKey,
  loadOrCreateCompanionToken,
  saveLlmApiKey,
} from './secrets';

describe('secrets 파일 권한·보관', () => {
  let root: string;

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'ailight-secrets-'));
  });

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  it('API 키 저장 시 파일이 생기고 hasApiKey가 true', () => {
    expect(hasLlmApiKey(root)).toBe(false);
    expect(saveLlmApiKey(root, 'test-secret-key')).toBe(true);
    expect(hasLlmApiKey(root)).toBe(true);
    expect(loadLlmApiKey(root)).toBe('test-secret-key');
    const dir = ensureSecretsDir(root);
    const st = fs.statSync(path.join(dir, 'llm-api-key'));
    // POSIX에서 0o600 (Windows는 mode 검사 생략)
    if (process.platform !== 'win32') {
      expect(st.mode & 0o777).toBe(0o600);
    }
  });

  it('빈 키는 파일을 지운다', () => {
    saveLlmApiKey(root, 'x');
    expect(saveLlmApiKey(root, '')).toBe(false);
    expect(hasLlmApiKey(root)).toBe(false);
  });

  it('Companion 토큰을 생성·재사용한다', () => {
    const a = loadOrCreateCompanionToken(root);
    const b = loadOrCreateCompanionToken(root);
    expect(a).toHaveLength(48);
    expect(a).toBe(b);
  });
});
