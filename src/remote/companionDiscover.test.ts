import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  companionRemoteUrl,
  isCompanionHealth,
  isPrivateLanIPv4,
  normalizeCompanionHost,
  subnetHostCandidates,
} from './companionDiscover';

describe('Companion 앱 탐색', () => {
  it('health 응답으로 Companion을 가린다', () => {
    expect(isCompanionHealth({ ok: true, companion: true, port: 3920 })).toBe(true);
    expect(isCompanionHealth({ ok: true })).toBe(false);
    expect(isCompanionHealth(null)).toBe(false);
  });

  it('호스트를 3920 origin으로 맞춘다', () => {
    expect(normalizeCompanionHost('192.168.10.59')).toBe('http://192.168.10.59:3920');
    expect(normalizeCompanionHost('http://192.168.10.59:3920/remote/')).toBe(
      'http://192.168.10.59:3920',
    );
  });

  it('원격 UI 주소에 토큰을 넣지 않는다', () => {
    const url = companionRemoteUrl('192.168.10.59');
    expect(url).toBe('http://192.168.10.59:3920/remote/');
    expect(url.includes('token')).toBe(false);
  });

  it('같은 /24 후보를 만들고 자기 자신은 뺀다', () => {
    const hosts = subnetHostCandidates('192.168.10.59');
    expect(hosts).toHaveLength(253);
    expect(hosts).toContain('192.168.10.1');
    expect(hosts).not.toContain('192.168.10.59');
  });

  it('사설 LAN만 허용한다', () => {
    expect(isPrivateLanIPv4('192.168.0.2')).toBe(true);
    expect(isPrivateLanIPv4('8.8.8.8')).toBe(false);
  });
});

describe('Remote 앱 소스에 토큰이 없다', () => {
  it('연결 화면과 iOS 플러그인에 Companion 토큰 값이 없다', () => {
    const files = [
      'mobile-remote/remote.js',
      'mobile-remote/index.html',
      'ios/App/App/CompanionLanPlugin.swift',
    ];
    for (const rel of files) {
      const text = readFileSync(resolve(rel), 'utf8');
      expect(text).not.toMatch(/Bearer [A-Za-z0-9+/=]{16,}/);
      expect(text).not.toMatch(/companion-token['"]\s*[:=]\s*['"][^'"]+['"]/);
    }
  });
});
