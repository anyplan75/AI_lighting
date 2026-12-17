/**
 * 아이패드 가로 라이브 터치.
 * 큐시트 화면과 분리되어 있고, 포인터마다 독립으로 움직인다.
 */
(function () {
  const params = new URLSearchParams(location.search);
  function isIpadLive() {
    if (params.get('ui') === 'show') return false;
    if (params.get('ui') === 'live') return true;
    return window.innerWidth >= 1000 && window.innerWidth > window.innerHeight;
  }
  if (!isIpadLive()) return;

  document.documentElement.classList.add('ipad-live');

  const STORAGE_KEY = 'ailighting.companionToken';
  const root = document.getElementById('ipad-live');
  if (!root) return;

  const canvas = document.getElementById('lt-canvas');
  const ctx = canvas.getContext('2d');
  let token = localStorage.getItem(STORAGE_KEY) || '';
  let ws = null;
  let pollTimer = null;
  let snap = null;
  let tally = null;
  const pointers = new Map();

  const $ = (id) => document.getElementById(id);

  function headers() {
    return {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + token,
      'X-Companion-Token': token,
    };
  }

  async function api(path, opts) {
    const res = await fetch(path, { ...opts, headers: { ...headers(), ...(opts && opts.headers) } });
    if (!res.ok) throw new Error('요청 실패');
    return res.json();
  }

  async function send(command) {
    if (!token) return;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'command', command }));
      return;
    }
    await api('/api/command', { method: 'POST', body: JSON.stringify(command) });
  }

  function setConn(text) {
    $('lt-conn').textContent = text;
  }

  function applySnap(next) {
    snap = next;
    renderChrome();
  }

  function renderChrome() {
    if (!snap) return;
    const artOn = Boolean((tally && tally.artnetRunning) || snap.artnetRunning);
    $('lt-artnet').textContent = artOn ? 'Art-Net 켜짐' : 'Art-Net 대기';
    $('lt-fps').textContent = 'FPS ' + String((tally && tally.fps) || snap.fps || 40);
    const lock = $('lt-lock');
    lock.textContent = snap.editLocked ? 'LOCK' : 'UNLOCK';
    lock.classList.toggle('off', !snap.editLocked);
    $('lt-bo').classList.toggle('on', Boolean((tally && tally.blackout) || snap.blackout));
    $('lt-hold').classList.toggle('on', Boolean((tally && tally.hold) || snap.hold));
    $('lt-white').classList.toggle('on', Boolean(snap.fullWhite));
    $('lt-auto').classList.toggle('on', Boolean(snap.autoFollow));
    $('lt-track').textContent = snap.trackingMaster ? '추적 ON' : '추적 OFF';
    $('lt-bpm').textContent = String(Math.round(((tally && tally.bpm) || snap.bpm || 120) * (snap.tempoMul || 1)));
    $('lt-xf').value = String(snap.crossfadeSec || 0.5);
    $('lt-xf-label').textContent = Number(snap.crossfadeSec || 0.5).toFixed(1) + 's';
    $('lt-dim').value = String(Math.round(((tally && tally.masterDimmer) || snap.masterDimmer || 1) * 100));
    document.querySelectorAll('[data-bank]').forEach((btn) => {
      btn.classList.toggle('on', btn.getAttribute('data-bank') === snap.bank);
    });
    document.querySelectorAll('[data-tempo]').forEach((btn) => {
      btn.classList.toggle('on', Number(btn.getAttribute('data-tempo')) === Number(snap.tempoMul || 1));
    });
    $('lt-beat').classList.toggle('on', Boolean(snap.beatSync));
    renderPresets();
    renderScenes();
    renderFlash();
    const editing = Boolean(snap.editingPresetId);
    $('lt-edit').classList.toggle('on', editing);
    $('lt-edit-mode').textContent = snap.editMode === 'blind' ? 'Blind' : '라이브 출력';
  }

  function renderPresets() {
    const grid = $('lt-grid');
    grid.innerHTML = '';
    const list = (snap.presets || []).filter((p) => p.bank === snap.bank);
    for (const preset of list) {
      const card = document.createElement('div');
      card.className = 'lt-preset' + (snap.activePresetId === preset.id ? ' on' : '');
      card.dataset.preset = preset.id;
      card.innerHTML =
        '<div class="name"></div><div class="sum"></div><div class="swatch"></div>';
      card.querySelector('.name').textContent = preset.label;
      card.querySelector('.sum').textContent = preset.fixtureSummary || '';
      card.querySelector('.swatch').style.background = preset.colorSummary || '#888';
      if (preset.tracking) {
        const trk = document.createElement('button');
        trk.type = 'button';
        trk.className = 'trk';
        trk.textContent = '추적';
        trk.addEventListener('pointerdown', (e) => {
          e.stopPropagation();
          void send({ op: 'liveTouchTogglePresetTracking', presetId: preset.id });
        });
        card.appendChild(trk);
      }
      let timer = null;
      let long = false;
      card.addEventListener('pointerdown', (e) => {
        long = false;
        card.setPointerCapture(e.pointerId);
        timer = setTimeout(() => {
          long = true;
          if (!snap.editLocked) showPresetMenu(preset.id);
        }, 480);
      });
      card.addEventListener('pointerup', () => {
        clearTimeout(timer);
        if (!long) void send({ op: 'liveTouchFirePreset', presetId: preset.id });
      });
      card.addEventListener('pointercancel', () => clearTimeout(timer));
      grid.appendChild(card);
    }
  }

  function showPresetMenu(presetId) {
    const edit = window.confirm('이 프리셋을 편집할까요? 취소를 누르면 초기화합니다.');
    if (edit) void send({ op: 'liveTouchBeginEdit', presetId });
    else void send({ op: 'liveTouchResetPreset', presetId });
  }

  function renderScenes() {
    const wrap = $('lt-scenes');
    wrap.innerHTML = '';
    (snap.scenes || []).forEach((scene) => {
      const el = document.createElement('div');
      el.className = 'lt-scene';
      el.dataset.scene = scene.id;
      el.innerHTML = '<button type="button" class="icon"></button><div class="mix"></div><div></div>';
      el.querySelector('.icon').textContent = scene.icon;
      el.querySelector('.mix').textContent = Math.round((scene.mix || 0) * 100) + '%';
      el.querySelector('div:last-child').textContent = scene.label;
      el.querySelector('.icon').addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        void send({ op: 'liveTouchToggleScene', sceneId: scene.id });
      });
      let startY = 0;
      let startMix = scene.mix || 0;
      el.addEventListener('pointerdown', (e) => {
        el.setPointerCapture(e.pointerId);
        startY = e.clientY;
        startMix = scene.mix || 0;
        pointers.set(e.pointerId, { kind: 'scene', id: scene.id });
      });
      el.addEventListener('pointermove', (e) => {
        if (!pointers.has(e.pointerId)) return;
        const mix = Math.min(1, Math.max(0, startMix + (startY - e.clientY) / 120));
        el.querySelector('.mix').textContent = Math.round(mix * 100) + '%';
        void send({ op: 'liveTouchSceneMix', sceneId: scene.id, mix });
      });
      el.addEventListener('pointerup', (e) => pointers.delete(e.pointerId));
      wrap.appendChild(el);
    });
  }

  function renderFlash() {
    const wrap = $('lt-flash');
    wrap.innerHTML = '';
    (snap.flashes || []).forEach((flash) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = flash.label;
      btn.classList.toggle('on', Boolean(flash.held));
      btn.addEventListener('pointerdown', (e) => {
        btn.setPointerCapture(e.pointerId);
        void send({ op: 'liveTouchFlash', flashId: flash.id, held: true });
      });
      const up = () => void send({ op: 'liveTouchFlash', flashId: flash.id, held: false });
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointercancel', up);
      wrap.appendChild(btn);
    });
  }

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function worldFromEvent(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / Math.max(1, rect.width),
      y: (e.clientY - rect.top) / Math.max(1, rect.height),
    };
  }

  function hitFixture(x, y) {
    if (!snap) return null;
    let best = null;
    let bestD = 0.08;
    for (const fx of snap.fixtures || []) {
      const d = Math.hypot(fx.x - x, fx.y - y);
      if (d < bestD) {
        bestD = d;
        best = fx;
      }
    }
    return best;
  }

  function draw() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0b1016';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(148,163,184,0.18)';
    for (let i = 1; i < 8; i++) {
      ctx.beginPath();
      ctx.moveTo((w * i) / 8, 0);
      ctx.lineTo((w * i) / 8, h);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, (h * i) / 8);
      ctx.lineTo(w, (h * i) / 8);
      ctx.stroke();
    }
    if (!snap) {
      requestAnimationFrame(draw);
      return;
    }
    for (const fx of snap.fixtures || []) {
      const x = fx.x * w;
      const y = fx.y * h;
      const ang = ((fx.pan || 128) / 255 - 0.5) * Math.PI;
      const len = 40 + (fx.tilt || 128) / 4;
      const beam = ((fx.beam || 40) * Math.PI) / 180;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      const grd = ctx.createLinearGradient(0, 0, 0, len);
      const a = Math.max(0.08, fx.dimmer || 0);
      grd.addColorStop(0, 'rgba(' + fx.r + ',' + fx.g + ',' + fx.b + ',' + a + ')');
      grd.addColorStop(1, 'rgba(' + fx.r + ',' + fx.g + ',' + fx.b + ',0)');
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.sin(beam / 2) * len, Math.cos(beam / 2) * len);
      ctx.lineTo(-Math.sin(beam / 2) * len, Math.cos(beam / 2) * len);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.beginPath();
      ctx.fillStyle = 'rgb(' + fx.r + ',' + fx.g + ',' + fx.b + ')';
      ctx.arc(x, y, fx.hasPanTilt ? 9 : 7, 0, Math.PI * 2);
      ctx.fill();
      if (snap.selectedFixtureId === fx.id) {
        ctx.strokeStyle = '#e8a317';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      if (fx.tracking) {
        ctx.strokeStyle = '#3dd6c6';
        ctx.beginPath();
        ctx.arc(x, y, 13, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    if (snap.aimX != null && snap.aimY != null) {
      ctx.strokeStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(snap.aimX * w, snap.aimY * h, 10, 0, Math.PI * 2);
      ctx.stroke();
    }
    requestAnimationFrame(draw);
  }

  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    const p = worldFromEvent(e);
    const hit = hitFixture(p.x, p.y);
    pointers.set(e.pointerId, { kind: 'stage' });
    if (snap && snap.addingTracker && snap.selectedFixtureId) {
      void send({
        op: 'liveTouchPlaceTracker',
        fixtureId: snap.selectedFixtureId,
        x: p.x,
        y: p.y,
      });
      return;
    }
    if (hit) void send({ op: 'liveTouchSelectFixture', fixtureId: hit.id });
    void send({ op: 'liveTouchAim', x: p.x, y: p.y });
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    const p = worldFromEvent(e);
    void send({ op: 'liveTouchAim', x: p.x, y: p.y });
  });
  canvas.addEventListener('pointerup', (e) => pointers.delete(e.pointerId));
  canvas.addEventListener('pointercancel', (e) => pointers.delete(e.pointerId));

  async function refresh() {
    const [live, t] = await Promise.all([api('/api/remote/live'), api('/api/tally')]);
    tally = t;
    applySnap(live);
  }

  function startWs() {
    if (ws) try { ws.close(); } catch (_) {}
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    ws = new WebSocket(proto + '//' + location.host + '/ws?token=' + encodeURIComponent(token));
    ws.onopen = () => setConn('연결됨');
    ws.onclose = () => {
      setConn('재연결 대기');
      if (!pollTimer) pollTimer = setInterval(() => void refresh().catch(() => {}), 800);
    };
    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data));
        if (msg.type === 'tally' && msg.data) {
          tally = msg.data;
          void api('/api/remote/live').then(applySnap).catch(() => {});
        }
      } catch (_) {}
    };
  }

  async function connect() {
    token = String($('lt-token').value || '').trim();
    if (!token) return;
    localStorage.setItem(STORAGE_KEY, token);
    await refresh();
    resizeCanvas();
    $('lt-auth').hidden = true;
    startWs();
    if (!pollTimer) pollTimer = setInterval(() => void refresh().catch(() => {}), 500);
  }

  $('lt-connect').addEventListener('click', () => void connect());
  $('lt-lock').addEventListener('pointerdown', () => {
    void send({ op: 'liveTouchSetLock', value: !(snap && snap.editLocked) });
  });
  $('lt-bo').addEventListener('pointerdown', () => void send({ op: 'toggleBlackout' }));
  $('lt-white').addEventListener('pointerdown', () =>
    void send({ op: 'liveTouchFullWhite', value: !(snap && snap.fullWhite) }),
  );
  $('lt-hold').addEventListener('pointerdown', () => void send({ op: 'toggleHold' }));
  $('lt-auto').addEventListener('pointerdown', () => void send({ op: 'liveTouchAuto', value: true }));
  $('lt-track').addEventListener('pointerdown', () =>
    void send({ op: 'liveTouchSetTracking', value: !(snap && snap.trackingMaster) }),
  );
  $('lt-add-track').addEventListener('pointerdown', () => void send({ op: 'liveTouchAddTracker' }));
  document.querySelectorAll('[data-bank]').forEach((btn) => {
    btn.addEventListener('pointerdown', () =>
      void send({ op: 'liveTouchSetBank', bank: btn.getAttribute('data-bank') }),
    );
  });
  $('lt-tap').addEventListener('pointerdown', () => void send({ op: 'tapTempo' }));
  document.querySelectorAll('[data-tempo]').forEach((btn) => {
    btn.addEventListener('pointerdown', () =>
      void send({ op: 'liveTouchTempoMul', tempoMul: Number(btn.getAttribute('data-tempo')) }),
    );
  });
  $('lt-beat').addEventListener('pointerdown', () =>
    void send({ op: 'liveTouchBeatSync', value: !(snap && snap.beatSync) }),
  );
  $('lt-clear').addEventListener('pointerdown', () => void send({ op: 'liveTouchClear' }));
  $('lt-xf').addEventListener('input', () => {
    $('lt-xf-label').textContent = Number($('lt-xf').value).toFixed(1) + 's';
    void send({ op: 'liveTouchSetXf', value: Number($('lt-xf').value) });
  });
  $('lt-dim').addEventListener('input', () => {
    void send({ op: 'setMasterDimmer', value: Number($('lt-dim').value) / 100 });
  });
  $('lt-edit-mode').addEventListener('pointerdown', () => {
    const live = !(snap && snap.editMode === 'live');
    void send({ op: 'liveTouchSetEditMode', value: live });
  });
  $('lt-save').addEventListener('pointerdown', () => void send({ op: 'liveTouchSaveEdit' }));
  $('lt-cancel').addEventListener('pointerdown', () => void send({ op: 'liveTouchCancelEdit' }));
  $('lt-reset').addEventListener('pointerdown', () => {
    if (snap && snap.editingPresetId) void send({ op: 'liveTouchResetPreset', presetId: snap.editingPresetId });
  });
  ['lt-r', 'lt-g', 'lt-b', 'lt-pan', 'lt-tilt', 'lt-beam'].forEach((id) => {
    $(id).addEventListener('input', () => {
      if (!snap || !snap.selectedFixtureId) return;
      void send({
        op: 'liveTouchPatchDraft',
        fixtureId: snap.selectedFixtureId,
        r: Number($('lt-r').value),
        g: Number($('lt-g').value),
        b: Number($('lt-b').value),
        pan: Number($('lt-pan').value),
        tilt: Number($('lt-tilt').value),
        beam: Number($('lt-beam').value),
      });
    });
  });

  window.addEventListener('resize', resizeCanvas);
  if (token) $('lt-token').value = token;
  resizeCanvas();
  draw();
  if (token) void connect().catch(() => setConn('연결 실패'));
})();
