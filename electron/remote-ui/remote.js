/**
 * 패드/폰 원격.
 * 평소: 행사 큐시트 순서 진행.
 * 스와이프: 수동 우선순위 조작. 타임라인·채널·패치 없음.
 */
(function () {
  if (document.documentElement.classList.contains('ipad-live')) return;
  const STORAGE_KEY = 'ailighting.companionToken';

  const el = {
    name: document.getElementById('name'),
    phone: document.getElementById('phone'),
    password: document.getElementById('password'),
    connect: document.getElementById('connect'),
    conn: document.getElementById('conn'),
    auth: document.getElementById('auth'),
    title: document.getElementById('title'),
    showCard: document.getElementById('show-card'),
    manualCard: document.getElementById('manual-card'),
    currentLabel: document.getElementById('current-label'),
    nextLabel: document.getElementById('next-label'),
    songHint: document.getElementById('song-hint'),
    btnPrev: document.getElementById('btn-prev'),
    btnNext: document.getElementById('btn-next'),
    btnGo: document.getElementById('btn-go'),
    btnRelease: document.getElementById('btn-release'),
    pads: document.getElementById('pads'),
    dimmer: document.getElementById('dimmer'),
    dimLabel: document.getElementById('dim-label'),
    colR: document.getElementById('col-r'),
    colG: document.getElementById('col-g'),
    colB: document.getElementById('col-b'),
    posPan: document.getElementById('pos-pan'),
    posTilt: document.getElementById('pos-tilt'),
  };

  /** @type {string} */
  let token = localStorage.getItem(STORAGE_KEY) || '';
  /** @type {WebSocket | null} */
  let ws = null;
  /** @type {ReturnType<typeof setInterval> | null} */
  let pollTimer = null;
  /** @type {any} */
  let lastTally = null;
  /** @type {{ id: string, label: string }[]} */
  let pads = [];
  /** 'show' | 'manual' */
  let screen = 'show';
  let touchX = 0;
  let colorTimer = null;

  if (el.name) el.name.value = localStorage.getItem('ailighting.loginName') || '';
  if (el.phone) el.phone.value = localStorage.getItem('ailighting.loginPhone') || '';

  function apiBase() {
    return window.location.origin;
  }

  function headers() {
    return {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + token,
      'X-Companion-Token': token,
    };
  }

  async function api(path, opts) {
    const res = await fetch(apiBase() + path, {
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

  function showScreen(next) {
    screen = next;
    const connected = Boolean(lastTally);
    el.showCard.hidden = !connected || screen !== 'show';
    el.manualCard.hidden = !connected || screen !== 'manual';
    el.title.textContent = screen === 'manual' ? '수동 조작' : '순서 진행';
  }

  function renderTally(t) {
    lastTally = t;
    el.currentLabel.textContent = t.showCurrentLabel || '시작 전';
    el.nextLabel.textContent = t.showNextLabel || '—';
    if (t.showSongEnded) el.songHint.textContent = '곡 끝 · 진행을 누르세요';
    else if (t.playing && t.showFollow) el.songHint.textContent = '곡 플레이 중';
    else if (t.showFollow) el.songHint.textContent = '조명 유지';
    else el.songHint.textContent = '진행을 누르면 첫 큐';

    el.dimmer.value = String(Math.round((Number(t.masterDimmer) || 0) * 100));
    el.dimLabel.textContent = el.dimmer.value + '%';
    if (typeof t.manualR === 'number') el.colR.value = String(t.manualR);
    if (typeof t.manualG === 'number') el.colG.value = String(t.manualG);
    if (typeof t.manualB === 'number') el.colB.value = String(t.manualB);
    if (typeof t.manualPan === 'number') el.posPan.value = String(t.manualPan);
    if (typeof t.manualTilt === 'number') el.posTilt.value = String(t.manualTilt);

    document.querySelectorAll('[data-op]').forEach((btn) => {
      const op = btn.getAttribute('data-op');
      const on =
        (op === 'toggleBlackout' && t.blackout) ||
        (op === 'toggleSafeLook' && t.safeLook) ||
        (op === 'toggleHold' && t.hold);
      btn.classList.toggle('active', Boolean(on));
    });
    syncPads();
    showScreen(screen);
  }

  let padSignature = '';

  function syncPads() {
    const signature = pads.map((pad) => pad.id + '\0' + pad.label).join('\n');
    if (signature !== padSignature) {
      padSignature = signature;
      renderPads();
      return;
    }
    const activeId = lastTally && lastTally.activeOverrideId;
    const buttons = el.pads.querySelectorAll('button');
    for (let i = 0; i < buttons.length; i++) {
      const pad = pads[i];
      buttons[i].classList.toggle('active', Boolean(pad && pad.id === activeId));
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
        void send({ op: 'setManualLive', value: true });
        void send({ op: 'setOverride', overrideId: on ? null : pad.id });
      });
      el.pads.appendChild(btn);
    }
  }

  async function send(command) {
    if (!token) return;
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
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url =
      proto + '//' + location.host + '/ws?token=' + encodeURIComponent(token);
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
    pads = catalog.overrides || [];
    renderTally(tally);
  }

  async function loginSession() {
    const name = String(el.name && el.name.value || '').trim();
    const phone = String(el.phone && el.phone.value || '').trim();
    const password = String(el.password && el.password.value || '').trim();
    if (!name || !phone || password.length < 4) {
      throw new Error('이름·전화번호·비밀번호를 입력하세요');
    }
    const res = await fetch(apiBase() + '/api/app-login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: name, phone: phone, password: password }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || !body.token) {
      throw new Error(body.message || '이름·전화번호·비밀번호를 확인하세요');
    }
    localStorage.setItem('ailighting.loginName', name);
    localStorage.setItem('ailighting.loginPhone', phone);
    return String(body.token);
  }

  async function connect() {
    try {
      if (!token) token = await loginSession();
    } catch (err) {
      setConn(false, err instanceof Error ? err.message : '로그인 실패');
      return;
    }
    if (!token) {
      setConn(false, '이름·전화번호·비밀번호를 입력하세요');
      return;
    }
    localStorage.setItem(STORAGE_KEY, token);
    setConn(false, '연결 중…');
    try {
      await refresh();
      el.auth.hidden = true;
      startWs();
      setConn(true, '연결됨');
      showScreen(screen);
    } catch (err) {
      stopWs();
      setConn(false, err instanceof Error ? err.message : '실패');
    }
  }

  function enterManual() {
    void send({ op: 'setManualLive', value: true });
    showScreen('manual');
  }

  function leaveManual() {
    void send({ op: 'setManualLive', value: false });
    showScreen('show');
  }

  function sendColor() {
    if (colorTimer) clearTimeout(colorTimer);
    colorTimer = setTimeout(() => {
      void send({
        op: 'setManualAdjust',
        r: Number(el.colR.value),
        g: Number(el.colG.value),
        b: Number(el.colB.value),
        pan: Number(el.posPan.value),
        tilt: Number(el.posTilt.value),
      });
    }, 60);
  }

  el.connect.addEventListener('click', () => void connect());
  el.password && el.password.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') void connect();
  });

  el.btnPrev.addEventListener('click', () => void send({ op: 'cueSheetPrev' }));
  el.btnNext.addEventListener('click', () => void send({ op: 'cueSheetNext' }));
  el.btnGo.addEventListener('click', () => void send({ op: 'cueSheetGo' }));
  el.btnRelease.addEventListener('click', () => leaveManual());

  document.querySelectorAll('[data-op]').forEach((btn) => {
    btn.addEventListener('click', () => {
      void send({ op: btn.getAttribute('data-op') });
    });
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

  [el.colR, el.colG, el.colB, el.posPan, el.posTilt].forEach((input) => {
    input.addEventListener('input', sendColor);
  });

  document.addEventListener(
    'touchstart',
    (e) => {
      touchX = e.changedTouches[0]?.clientX ?? 0;
    },
    { passive: true },
  );
  document.addEventListener(
    'touchend',
    (e) => {
      const x = e.changedTouches[0]?.clientX ?? 0;
      const dx = x - touchX;
      if (Math.abs(dx) < 60) return;
      if (!lastTally) return;
      if (dx < 0 && screen === 'show') enterManual();
      if (dx > 0 && screen === 'manual') leaveManual();
    },
    { passive: true },
  );

  // 마우스 드래그로도 스와이프 (검증·패드 트랙패드)
  let mouseX = null;
  document.addEventListener('mousedown', (e) => {
    mouseX = e.clientX;
  });
  document.addEventListener('mouseup', (e) => {
    if (mouseX == null) return;
    const dx = e.clientX - mouseX;
    mouseX = null;
    if (Math.abs(dx) < 80) return;
    if (!lastTally) return;
    if (dx < 0 && screen === 'show') enterManual();
    if (dx > 0 && screen === 'manual') leaveManual();
  });

  if (token) {
    el.auth.hidden = true;
    void connect();
  }
})();
