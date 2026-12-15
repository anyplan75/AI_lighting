import { useEffect, useState } from 'react';

/**
 * Companion 로컬 토큰 표시 (Setup 전용).
 * 토큰은 main secrets에만 보관. 렌더러는 존재·값 조회만(로컬 IPC).
 */
export default function CompanionTokenPanel() {
  const [token, setToken] = useState('');
  const [port, setPort] = useState(3920);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    void (async () => {
      const r = await window.aiLighting?.getCompanionToken?.();
      if (r?.token) {
        setToken(r.token);
        setPort(r.port);
      }
    })();
  }, []);

  const copy = async () => {
    if (!token) return;
    try {
      await navigator.clipboard.writeText(token);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* ignore */
    }
  };

  return (
    <section className="rounded-xl border border-stage-line bg-stage-panel/70 p-5">
      <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-stage-accent">
        Companion 인증
      </h2>
      <p className="mt-1 text-xs text-stage-mute">
        REST/WS는 Bearer 또는 X-Companion-Token 필수 · 127.0.0.1:{port}
      </p>
      {token ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <code className="max-w-full truncate rounded bg-black/40 px-2 py-1 text-[11px] text-white/80">
            {token.slice(0, 8)}…{token.slice(-4)}
          </code>
          <button
            type="button"
            className="rounded border border-stage-line px-3 py-1.5 text-xs text-white/80"
            onClick={() => void copy()}
          >
            {copied ? '복사됨' : '토큰 복사'}
          </button>
        </div>
      ) : (
        <p className="mt-3 text-xs text-stage-mute">
          Electron에서만 토큰을 읽을 수 있습니다
        </p>
      )}
      <p className="mt-2 text-[11px] text-stage-mute">
        예: curl -H &quot;Authorization: Bearer &lt;token&gt;&quot;
        http://127.0.0.1:{port}/api/tally
      </p>
    </section>
  );
}
