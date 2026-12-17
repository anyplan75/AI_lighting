import { describe, expect, it } from 'vitest';
import { originAllowed } from './companionOrigin';

describe('Companion CORS Origin', () => {
  it('Capacitor 앱 Origin을 허용한다', () => {
    expect(originAllowed('capacitor://localhost')).toBe(true);
    expect(originAllowed('ionic://localhost')).toBe(true);
  });

  it('사설 LAN과 로컬 Vite를 허용한다', () => {
    expect(originAllowed('http://192.168.10.59:3920')).toBe(true);
    expect(originAllowed('http://127.0.0.1:5173')).toBe(true);
    expect(originAllowed(undefined)).toBe(true);
  });

  it('바깥 Origin은 거부한다', () => {
    expect(originAllowed('https://example.com')).toBe(false);
    expect(originAllowed('capacitor://evil.example')).toBe(false);
  });
});
