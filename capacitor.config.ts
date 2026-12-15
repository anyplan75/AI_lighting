import type { CapacitorConfig } from '@capacitor/cli';

/**
 * iOS 조작 전용 셸. webDir=mobile-remote 정적 파일만 사용.
 * server.url 금지 — Companion 호스트는 앱 설정에서 입력.
 */
const config: CapacitorConfig = {
  appId: 'com.anyplan75.ailighting.remote',
  appName: 'AI Lighting Remote',
  webDir: 'mobile-remote',
  server: {
    androidScheme: 'https',
    iosScheme: 'capacitor',
    cleartext: true,
  },
  ios: {
    contentInset: 'automatic',
    allowsLinkPreview: false,
    scrollEnabled: true,
    backgroundColor: '#0b0f14',
  },
};

if ('url' in (config.server ?? {})) {
  throw new Error(
    'capacitor.config: server.url 은 사용할 수 없습니다. Companion 호스트는 앱 설정에서 입력하세요.',
  );
}

export default config;
