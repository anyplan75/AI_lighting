import type { CapacitorConfig } from '@capacitor/cli';

/**
 * iOS 조작 전용 셸. 연결 화면은 mobile-remote.
 * 연결 뒤에는 맥 Companion /remote/ 를 앱 안에서 연다.
 * server.url 로 특정 맥 주소를 고정하지 않는다.
 */
const config: CapacitorConfig = {
  appId: 'com.anyplan75.ailighting.remote',
  appName: 'AI Lighting Remote',
  webDir: 'mobile-remote',
  server: {
    androidScheme: 'https',
    iosScheme: 'capacitor',
    cleartext: true,
    allowNavigation: [
      'localhost',
      '127.0.0.1',
      '192.168.*.*',
      '10.*.*.*',
      '172.16.*.*',
      '172.17.*.*',
      '172.18.*.*',
      '172.19.*.*',
      '172.20.*.*',
      '172.21.*.*',
      '172.22.*.*',
      '172.23.*.*',
      '172.24.*.*',
      '172.25.*.*',
      '172.26.*.*',
      '172.27.*.*',
      '172.28.*.*',
      '172.29.*.*',
      '172.30.*.*',
      '172.31.*.*',
    ],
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
    'capacitor.config: server.url 은 사용할 수 없습니다. Companion 호스트는 앱에서 찾거나 입력합니다.',
  );
}

export default config;
