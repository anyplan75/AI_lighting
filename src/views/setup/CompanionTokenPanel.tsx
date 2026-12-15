import { useEffect, useState } from 'react';

/**
 * Companion 로컬 토큰·원격 UI URL (Setup 전용).
 * 토큰은 main secrets에만 보관. 렌더러는 존재·값 조회만(로컬 IPC).
 */
export default function CompanionTokenPanel() {
  const [token, setToken] = useState('');
  const [port, setPort] = useState(3920);
  const [bindHost, setBindHost] = useState('0.0.0.0');
  const [localUrl, setLocalUrl] = useState('http://127.0.0.1:3920/remote/');
  const [lanUrls, setLanUrls] = useState<string[]>([]);
  const [copied, setCopied] = useState<'token' | 'url' | null>(null);

  useEffect(() => {
    void (async () => {
      const r = await window.aiLighting?.getCompanionToken?.();
      if (!r?.token) return;
      setToken(r.token);
      setPort(r.port);
      if (r.bindHost) setBindHost(r.bindHost);
      if (r.localUrl) setLocalUrl(r.localUrl);
      if (Array.isArray(r.lanUrls)) setLanUrls(r.lanUrls);
    })();
  }, []);

  const copy = async (value: string, kind: 'token' | 'url') => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(kind);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      /* ignore */
    }
  };

  const primaryLan = lanUrls[0] ?? localUrl;

  return (
    <section className="rounded-xl border border-stage-line bg-stage-panel/70 p-5">
      <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-stage-accent">
        Companion 인증 · 원격
      </h2>
      <p className="mt-1 text-xs text-stage-mute">
        REST/WS는 Bearer 또는 X-Companion-Token 필수 · bind {bindHost}:{port}
      </p>
      {token ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <code className="max-w-full truncate rounded bg-black/40 px-2 py-1 text-[11px] text-white/80">
            {token.slice(0, 8)}…{token.slice(-4)}
          </code>
          <button
            type="button"
            className="rounded border border-stage-line px-3 py-1.5 text-xs text-white/80"
            onClick={() => void copy(token, 'token')}
          >
            {copied === 'token' ? '복사됨' : '토큰 복사'}
          </button>
        </div>
      ) : (
        <p className="mt-3 text-xs text-stage-mute">
          Electron에서만 토큰을 읽을 수 있습니다
        </p>
      )}
      <div className="mt-3 rounded-lg border border-stage-line/70 bg-black/25 p-3">
        <p className="text-[11px] uppercase tracking-[0.14em] text-stage-mute">
          패드/폰 원격 UI
        </p>
        <p className="mt-1 break-all font-mono text-xs text-white/90">
          {primaryLan}
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          <button
            type="button"
            className="rounded border border-stage-line px-3 py-1.5 text-xs text-white/80"
            onClick={() => void copy(primaryLan, 'url')}
          >
            {copied === 'url' ? 'URL 복사됨' : '원격 URL 복사'}
          </button>
        </div>
        <p className="mt-2 text-[11px] text-stage-mute">
          같은 Wi‑Fi에서 브라우저로 열고 토큰을 붙여 넣습니다. Setup/패치/채널은
          노출되지 않습니다. 로컬만:{' '}
          <span className="font-mono text-white/70">{localUrl}</span>
        </p>
      </div>
      <p className="mt-2 text-[11px] text-stage-mute">
        예: curl -H &quot;Authorization: Bearer &lt;token&gt;&quot;
        http://127.0.0.1:{port}/api/tally
      </p>
    </section>
  );
}
