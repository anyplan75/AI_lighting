/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
import { FormEvent, ReactNode, useState } from 'react';

/** 앱을 열 때 이름·전화번호·비밀번호로 들어간다. */
export default function LoginGate({ children }: { children: ReactNode }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [ready, setReady] = useState(() => sessionStorage.getItem('ailighting.login') === '1');

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    const api = window.aiLighting;
    if (!api?.appLogin) {
      setError('앱 로그인을 쓸 수 없습니다');
      return;
    }
    const result = await api.appLogin({ name, phone, password });
    if (!result.ok) {
      setError(result.message || '이름·전화번호·비밀번호를 확인하세요');
      return;
    }
    sessionStorage.setItem('ailighting.login', '1');
    setReady(true);
  }

  if (ready) return <>{children}</>;

  return (
    <div className="flex h-full w-full items-center justify-center bg-[var(--stage-bg)] p-6 text-white">
      <form onSubmit={(e) => void onSubmit(e)} className="w-full max-w-sm rounded-xl border border-[var(--stage-line)] bg-[var(--stage-panel)] p-5">
        <h1 className="mb-1 text-lg font-semibold">AI Lighting 로그인</h1>
        <p className="mb-4 text-sm text-white/60">이름·전화번호·비밀번호를 넣습니다. 처음이면 이 맥에 계정이 만들어집니다.</p>
        <label className="mb-3 block text-sm">
          이름
          <input className="mt-1 w-full rounded border border-white/15 bg-black/30 px-3 py-2" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
        </label>
        <label className="mb-3 block text-sm">
          전화번호
          <input className="mt-1 w-full rounded border border-white/15 bg-black/30 px-3 py-2" value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" autoComplete="tel" />
        </label>
        <label className="mb-4 block text-sm">
          비밀번호
          <input className="mt-1 w-full rounded border border-white/15 bg-black/30 px-3 py-2" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
        </label>
        {error ? <p className="mb-3 text-sm text-rose-400">{error}</p> : null}
        <button type="submit" className="w-full rounded bg-[var(--stage-accent)] px-3 py-2 font-semibold text-black">
          로그인
        </button>
      </form>
    </div>
  );
}
