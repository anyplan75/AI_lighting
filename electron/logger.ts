/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
/**
 * 배포(패키지) 빌드에서는 디버그 로그를 남기지 않는다.
 * IP·키·프롬프트는 절대 로그하지 말 것.
 */
import { app } from 'electron';

function isQuiet(): boolean {
  try {
    return Boolean(app?.isPackaged) || process.env.NODE_ENV === 'production';
  } catch {
    return process.env.NODE_ENV === 'production';
  }
}

export const log = {
  info(...args: unknown[]) {
    if (!isQuiet()) console.log(...args);
  },
  warn(...args: unknown[]) {
    if (!isQuiet()) console.warn(...args);
  },
  error(...args: unknown[]) {
    // 오류는 개발에서만 상세. 배포에서는 최소 메시지
    if (!isQuiet()) console.error(...args);
  },
};
