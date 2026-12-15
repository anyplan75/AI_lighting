/**
 * iOS/패드 조작 전용 원격 UI.
 * Companion REST/WS + 호스트·Bearer 토큰. Setup/패치/채널/인벤토리 비노출.
 */
(function () {
  const HOST_KEY = 'ailighting.companionHost';
  const TOKEN_KEY = 'ailighting.companionToken';

  const el = {
    host: document.getElementById('host'),
    token: document.getElementById('token'),
    connect: document.getElementById('connect'),
    openSettings: document.getElementById('open-settings'),
    conn: document.getElementById('conn'),
    auth: document.getElementById('auth'),
    tallyCard: document.getElementById('tally-card'),
    controls: document.getElementById('controls'),
    mode: document.getElementById('t-mode'),
    bpm: document.getElementById('t-bpm'),
    dim: document.getElementById('t-dim'),
    art: document.getElementById('t-art'),
    flags: document.getElementById('t-flags'),
    sections: document.getElementById('sections'),
    presets: document.getElementById('presets'),
    pads: document.getElementById('pads'),
    dimmer: document.getElementById('dimmer'),
    dimLabel: document.getElementById('dim-label'),
    tap: document.getElementById('tap'),
    loopToggle: document.getElementById('loop-toggle'),
  };

  /** @type {string} */
  let host = localStorage.getItem(HOST_KEY) || '';
  /** @type {string} */
  let token = localStorage.getItem(TOKEN_KEY) || '';
  /** @type {WebSocket | null} */
  let ws = null;
  /** @type {ReturnType<typeof setInterval> | null} */
  let pollTimer = null;
  /** @type {any} */
  let lastTally = null;
  /** @type {{ id: string, label: string }[]} */
  let sections = [];
  /** @type {{ id: string, label: string }[]} */
  let presets = [];
  /** @type {{ id: string, label: string }[]} */
  let pads = [];

  if (host) el.host.value = host;
  if (token) el.token.value = token;

  function normalizeHost(raw) {
    let h = String(raw || '').trim();
    if (!h) return '';
    if (!/^https?:\/\//i.test(h)) h = 'http://' + h;
    // 끝 슬래시·/remote 경로 제거 → origin만
    try {
      const u = new URL(h);
      if (!u.port) u.port = '3920';
      return u.origin;
    } catch (_) {
      return h.replace(/\/+$/, '').replace(/\/remote\/?$/i, '');
    }
  }

  function apiBase() {
    return normalizeHost(host);
  }

  function headers() {
    return {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + token,
      'X-Companion-Token': token,
    };
  }

  async function api(path, opts) {
    const base = apiBase();
    if (!base) throw new Error('호스트 필요');
    const res = await fetch(base + path, {
      ...opts,
      headers: { ...headers(), ...(opts && opts.headers) },
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || res.status + ' ' + res.statusText);
    }
    return res.json();
  }

  function setConn(online, text) {
    el.conn.classList.toggle('online', online);
    el.conn.classList.toggle('offline', !online);
    el.conn.textContent = text;
  }

  function showSettings(show) {
    el.auth.hidden = !show;
    if (show) {
      el.host.focus();
    }
  }

  function modeLabel(m) {
    if (m === 'timeline' || m === 1) return '1 Timeline';
    if (m === 'section' || m === 2) return '2 Section';
    if (m === 'reactive' || m === 3) return '3 Reactive';
    return String(m || '—');
  }

  function renderTally(t) {
    lastTally = t;
    el.mode.textContent = modeLabel(t.activeMode);
    el.bpm.textContent = String(Math.round(Number(t.bpm) || 0));
    el.dim.textContent = Math.round((Number(t.masterDimmer) || 0) * 100) + '%';
    el.art.textContent = t.artnetRunning ? 'ON' : 'OFF';
    const flags = [];
    if (t.blackout) flags.push('BLACKOUT');
    if (t.safeLook) flags.push('SAFE');
    if (t.hold) flags.push('HOLD');
    if (t.loopEnabled) flags.push('LOOP');
    if (t.failoverActive) flags.push('FAILOVER');
    if (t.activeOverrideId) flags.push('OV:' + t.activeOverrideId);
    el.flags.textContent = flags.join(' · ') || '정상';

    el.dimmer.value = String(Math.round((Number(t.masterDimmer) || 0) * 100));
    el.dimLabel.textContent = el.dimmer.value + '%';

    document.querySelectorAll('.btn.mode').forEach((btn) => {
      const mode = btn.getAttribute('data-mode');
      const active =
        (mode === '1' && t.activeMode === 'timeline') ||
        (mode === '2' && t.activeMode === 'section') ||
        (mode === '3' && t.activeMode === 'reactive');
      btn.classList.toggle('active', Boolean(active));
    });

    el.loopToggle.classList.toggle('active', Boolean(t.loopEnabled));
    renderSections();
    renderPresets();
    renderPads();
  }

  function renderSections() {
    el.sections.innerHTML = '';
    if (!sections.length) {
      el.sections.innerHTML =
        '<p class="hint">데스크톱에서 음원 분석 후 구간이 나타납니다.</p>';
      return;
    }
    for (const sec of sections) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn';
      const active = lastTally && lastTally.activeSectionId === sec.id;
      const looping =
        lastTally &&
        lastTally.loopEnabled &&
        lastTally.loopSectionId === sec.id;
      if (active) btn.classList.add('active');
      btn.textContent = sec.label + (looping ? ' ↻' : '');
      btn.addEventListener('click', () => {
        void send({ op: 'sectionJump', sectionId: sec.id });
      });
      btn.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        void send({
          op: 'sectionLoop',
          sectionId: sec.id,
          loopEnabled: !(
            lastTally &&
            lastTally.loopEnabled &&
            lastTally.loopSectionId === sec.id
          ),
        });
      });
      el.sections.appendChild(btn);
    }
  }

  function renderPresets() {
    el.presets.innerHTML = '';
    for (const p of presets) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn';
      if (lastTally && lastTally.reactivePresetId === p.id) {
        btn.classList.add('active');
      }
      btn.textContent = p.label;
      btn.addEventListener('click', () => {
        void send({ op: 'setPreset', presetId: p.id });
      });
      el.presets.appendChild(btn);
    }
  }

  function renderPads() {
    el.pads.innerHTML = '';
    for (const pad of pads) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn';
      if (lastTally && lastTally.activeOverrideId === pad.id) {
        btn.classList.add('active');
      }
      btn.textContent = pad.label;
      btn.addEventListener('click', () => {
        const on = lastTally && lastTally.activeOverrideId === pad.id;
        void send({ op: 'setOverride', overrideId: on ? null : pad.id });
      });
      el.pads.appendChild(btn);
    }
  }

  async function send(command) {
    if (!token || !apiBase()) return;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'command', command }));
      return;
    }
    await api('/api/command', {
      method: 'POST',
      body: JSON.stringify(command),
    });
  }

  function stopWs() {
    if (ws) {
      try {
        ws.close();
      } catch (_) {
        /* ignore */
      }
      ws = null;
    }
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  function startWs() {
    stopWs();
    const base = apiBase();
    if (!base) return;
    let url;
    try {
      const u = new URL(base);
      u.protocol = u.protocol === 'https:' ? 'wss:' : 'ws:';
      u.pathname = '/ws';
      u.search = '?token=' + encodeURIComponent(token);
      url = u.toString();
    } catch (_) {
      return;
    }
    ws = new WebSocket(url);
    ws.onopen = () => setConn(true, 'WS 연결');
    ws.onclose = () => {
      setConn(false, '재연결 대기');
      if (!pollTimer) {
        pollTimer = setInterval(() => {
          void refresh().catch(() => {});
        }, 2000);
      }
    };
    ws.onerror = () => setConn(false, 'WS 오류');
    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data));
        if (msg.type === 'tally' && msg.data) renderTally(msg.data);
      } catch (_) {
        /* ignore */
      }
    };
  }

  async function refresh() {
    const [tally, catalog] = await Promise.all([
      api('/api/tally'),
      api('/api/remote'),
    ]);
    sections = catalog.sections || [];
    presets = catalog.presets || [];
    pads = catalog.overrides || [];
    renderTally(tally);
  }

  async function connect() {
    host = normalizeHost(el.host.value);
    token = String(el.token.value || '').trim();
    el.host.value = host;
    if (!host) {
      setConn(false, '호스트 필요');
      showSettings(true);
      return;
    }
    if (!token) {
      setConn(false, '토큰 필요');
      showSettings(true);
      return;
    }
    localStorage.setItem(HOST_KEY, host);
    localStorage.setItem(TOKEN_KEY, token);
    setConn(false, '연결 중…');
    try {
      await refresh();
      el.tallyCard.hidden = false;
      el.controls.hidden = false;
      showSettings(false);
      startWs();
      setConn(true, '연결됨');
    } catch (err) {
      stopWs();
      showSettings(true);
      setConn(false, err instanceof Error ? err.message : '실패');
    }
  }

  el.connect.addEventListener('click', () => void connect());
  el.openSettings.addEventListener('click', () => {
    showSettings(true);
  });
  el.token.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') void connect();
  });
  el.host.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') void connect();
  });

  document.querySelectorAll('.btn.mode').forEach((btn) => {
    btn.addEventListener('click', () => {
      void send({ op: 'setMode', mode: Number(btn.getAttribute('data-mode')) });
    });
  });

  document.querySelectorAll('[data-op]').forEach((btn) => {
    btn.addEventListener('click', () => {
      void send({ op: btn.getAttribute('data-op') });
    });
  });

  el.tap.addEventListener('click', () => {
    el.tap.classList.add('flash');
    setTimeout(() => el.tap.classList.remove('flash'), 120);
    void send({ op: 'tapTempo' });
  });

  el.loopToggle.addEventListener('click', () => {
    const enabled = !(lastTally && lastTally.loopEnabled);
    const sectionId =
      (lastTally && lastTally.activeSectionId) ||
      (sections[0] && sections[0].id) ||
      undefined;
    void send({ op: 'sectionLoop', loopEnabled: enabled, sectionId });
  });

  let dimTimer = null;
  el.dimmer.addEventListener('input', () => {
    el.dimLabel.textContent = el.dimmer.value + '%';
    if (dimTimer) clearTimeout(dimTimer);
    dimTimer = setTimeout(() => {
      void send({
        op: 'setMasterDimmer',
        value: Number(el.dimmer.value) / 100,
      });
    }, 80);
  });

  if (host && token) {
    void connect();
  } else {
    showSettings(true);
  }
})();
