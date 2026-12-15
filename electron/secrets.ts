/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
/**
 * userData secrets 디렉터리 — 모드 0o700 / 파일 0o600.
 * API 키·Companion 토큰 등 평문은 렌더러에 전달하지 않는다.
 */
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';

const FILE_MODE = 0o600;
const DIR_MODE = 0o700;

export function ensureSecretsDir(dataRoot: string): string {
  const dir = path.join(dataRoot, 'secrets');
  fs.mkdirSync(dir, { recursive: true, mode: DIR_MODE });
  try {
    fs.chmodSync(dir, DIR_MODE);
  } catch {
    /* Windows 등 chmod 미지원 환경은 무시 */
  }
  return dir;
}

export function writeSecretFile(filePath: string, contents: string): void {
  fs.writeFileSync(filePath, contents, { encoding: 'utf8', mode: FILE_MODE });
  try {
    fs.chmodSync(filePath, FILE_MODE);
  } catch {
    /* ignore */
  }
}

export function readSecretFile(filePath: string): string | null {
  if (!fs.existsSync(filePath)) return null;
  const v = fs.readFileSync(filePath, 'utf8').trim();
  return v || null;
}

export function deleteSecretFile(filePath: string): void {
  if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
}

export function llmApiKeyPath(dataRoot: string): string {
  return path.join(ensureSecretsDir(dataRoot), 'llm-api-key');
}

export function companionTokenPath(dataRoot: string): string {
  return path.join(ensureSecretsDir(dataRoot), 'companion-token');
}

/** 없으면 생성·저장. 환경변수 COMPANION_TOKEN 우선. */
export function loadOrCreateCompanionToken(dataRoot: string): string {
  const fromEnv = process.env.COMPANION_TOKEN?.trim();
  if (fromEnv) return fromEnv;
  const target = companionTokenPath(dataRoot);
  const existing = readSecretFile(target);
  if (existing) return existing;
  const token = randomBytes(24).toString('hex');
  writeSecretFile(target, token);
  return token;
}

export function loadLlmApiKey(dataRoot: string): string | null {
  const fromFile = readSecretFile(llmApiKeyPath(dataRoot));
  if (fromFile) return fromFile;
  return process.env.LLM_API_KEY?.trim() || null;
}

export function saveLlmApiKey(dataRoot: string, key: string): boolean {
  const target = llmApiKeyPath(dataRoot);
  const trimmed = (key ?? '').trim();
  if (!trimmed) {
    deleteSecretFile(target);
    return false;
  }
  writeSecretFile(target, trimmed);
  return true;
}

export function hasLlmApiKey(dataRoot: string): boolean {
  return Boolean(loadLlmApiKey(dataRoot));
}
