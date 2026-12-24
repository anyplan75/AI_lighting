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
  let sceneDragId = null;
  let lastPaint = null;
  let lastScreens = [];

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
    $('lt-bpm').textContent = String(Math.round(((tally && tally.audioSyncBpm) || (tally && tally.bpm) || snap.bpm || 120) * (snap.tempoMul || 1)));
    const audioConn = (tally && tally.audioSyncConnection) || 'disconnected';
    $('lt-audio').textContent = audioConn === 'connected' ? '음향 연결' : '음향 끊김';
    $('lt-music').textContent = (tally && tally.audioSyncMusicState) || 'OFF';
    $('lt-audio-toggle').classList.toggle('on', Boolean(tally && tally.audioSyncEnabled));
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
    document.querySelector('.lt-stage-wrap').classList.toggle('editing', editing);
    const liveOn = snap.editMode !== 'blind';
    $('lt-edit-live').classList.toggle('on', liveOn);
    $('lt-edit-blind').classList.toggle('on', !liveOn);
    if (!editing) $('lt-color-pop').hidden = true;
    if (editing && !wheelDrag) syncWheelFromFixture();
    else updateColorButton();
  }

  const wheel = $('lt-wheel');
  const wheelCtx = wheel.getContext('2d');
  let wheelHue = 28;
  let wheelSat = 0.7;
  let wheelVal = 1;
  let wheelDrag = false;

  function hsvToRgb(h, s, v) {
    const c = v * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = v - c;
    let rp = 0;
    let gp = 0;
    let bp = 0;
    if (h < 60) {
      rp = c;
      gp = x;
    } else if (h < 120) {
      rp = x;
      gp = c;
    } else if (h < 180) {
      gp = c;
      bp = x;
    } else if (h < 240) {
      gp = x;
      bp = c;
    } else if (h < 300) {
      rp = x;
      bp = c;
    } else {
      rp = c;
      bp = x;
    }
    return [
      Math.round((rp + m) * 255),
      Math.round((gp + m) * 255),
      Math.round((bp + m) * 255),
    ];
  }

  function rgbToHsv(r, g, b) {
    const rn = r / 255;
    const gn = g / 255;
    const bn = b / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    const d = max - min;
    let h = 0;
    if (d > 0.0001) {
      if (max === rn) h = 60 * (((gn - bn) / d) % 6);
      else if (max === gn) h = 60 * ((bn - rn) / d + 2);
      else h = 60 * ((rn - gn) / d + 4);
    }
    if (h < 0) h += 360;
    return { h, s: max === 0 ? 0 : d / max, v: max };
  }

  function drawWheel() {
    const size = wheel.width;
    const img = wheelCtx.createImageData(size, size);
    const cx = size / 2;
    const cy = size / 2;
    const rad = size / 2 - 1;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = x - cx;
        const dy = y - cy;
        const dist = Math.hypot(dx, dy);
        const i = (y * size + x) * 4;
        if (dist > rad) {
          img.data[i + 3] = 0;
          continue;
        }
        let ang = (Math.atan2(dy, dx) * 180) / Math.PI;
        if (ang < 0) ang += 360;
        const rgb = hsvToRgb(ang, dist / rad, wheelVal);
        img.data[i] = rgb[0];
        img.data[i + 1] = rgb[1];
        img.data[i + 2] = rgb[2];
        img.data[i + 3] = 255;
      }
    }
    wheelCtx.putImageData(img, 0, 0);
    const markR = wheelSat * rad;
    const markA = (wheelHue * Math.PI) / 180;
    const mx = cx + Math.cos(markA) * markR;
    const my = cy + Math.sin(markA) * markR;
    wheelCtx.beginPath();
    wheelCtx.arc(mx, my, 6, 0, Math.PI * 2);
    wheelCtx.strokeStyle = '#fff';
    wheelCtx.lineWidth = 2;
    wheelCtx.stroke();
    updateColorButton();
  }

  function updateColorButton() {
    const rgb = hsvToRgb(wheelHue, wheelSat, wheelVal);
    const btn = $('lt-color');
    if (!btn) return;
    btn.style.background = 'rgb(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ')';
    const luma = rgb[0] * 0.3 + rgb[1] * 0.59 + rgb[2] * 0.11;
    btn.style.color = luma > 150 ? '#1a1204' : '#f8fafc';
  }

  function targetFixtureId() {
    if (snap && snap.selectedFixtureId) return snap.selectedFixtureId;
    const first = snap && snap.fixtures && snap.fixtures[0];
    return first ? first.id : null;
  }

  function applyWheelColor() {
    const fixtureId = targetFixtureId();
    if (!fixtureId) return;
    if (snap && snap.selectedFixtureId !== fixtureId) {
      void send({ op: 'liveTouchSelectFixture', fixtureId });
    }
    const rgb = hsvToRgb(wheelHue, wheelSat, wheelVal);
    void send({
      op: 'liveTouchPatchDraft',
      fixtureId,
      r: rgb[0],
      g: rgb[1],
      b: rgb[2],
      pan: Number($('lt-pan').value),
      tilt: Number($('lt-tilt').value),
      beam: Number($('lt-beam').value),
    });
  }

  function syncWheelFromFixture() {
    const id = targetFixtureId();
    const fx = snap && (snap.fixtures || []).find((item) => item.id === id);
    if (!fx) {
      drawWheel();
      return;
    }
    const hsv = rgbToHsv(fx.r || 0, fx.g || 0, fx.b || 0);
    wheelHue = hsv.h;
    wheelSat = hsv.s;
    wheelVal = hsv.v || wheelVal;
    $('lt-val').value = String(Math.round(wheelVal * 100));
    drawWheel();
  }

  function pickWheel(e) {
    const rect = wheel.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * wheel.width;
    const y = ((e.clientY - rect.top) / Math.max(1, rect.height)) * wheel.height;
    const cx = wheel.width / 2;
    const cy = wheel.height / 2;
    const rad = wheel.width / 2 - 1;
    const dx = x - cx;
    const dy = y - cy;
    let ang = (Math.atan2(dy, dx) * 180) / Math.PI;
    if (ang < 0) ang += 360;
    wheelHue = ang;
    wheelSat = Math.min(1, Math.hypot(dx, dy) / rad);
    drawWheel();
    applyWheelColor();
  }

  wheel.addEventListener('pointerdown', (e) => {
    wheel.setPointerCapture(e.pointerId);
    wheelDrag = true;
    pickWheel(e);
  });
  wheel.addEventListener('pointermove', (e) => {
    if (!wheelDrag) return;
    pickWheel(e);
  });
  wheel.addEventListener('pointerup', () => {
    wheelDrag = false;
  });
  wheel.addEventListener('pointercancel', () => {
    wheelDrag = false;
  });
  $('lt-val').addEventListener('input', () => {
    wheelVal = Number($('lt-val').value) / 100;
    drawWheel();
    applyWheelColor();
  });
  drawWheel();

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

  function paintSceneCard(el, mix, label, color) {
    const pct = Math.round(Math.min(1, Math.max(0, mix)) * 100);
    const fill = el.querySelector('.fill');
    fill.style.height = pct + '%';
    fill.style.background = color || '#e8a317';
    fill.style.opacity = '0.45';
    el.querySelector('.mix').textContent = pct + '%';
    el.querySelector('.label').textContent = label;
    el.classList.toggle('on', pct > 0);
  }

  function renderScenes() {
    const wrap = $('lt-scenes');
    if (sceneDragId) {
      (snap.scenes || []).forEach((scene) => {
        const el = wrap.querySelector('[data-scene="' + scene.id + '"]');
        if (el && scene.id !== sceneDragId) paintSceneCard(el, scene.mix || 0, scene.label, scene.color);
      });
      return;
    }
    wrap.innerHTML = '';
    (snap.scenes || []).forEach((scene) => {
      const el = document.createElement('div');
      el.className = 'lt-scene';
      el.dataset.scene = scene.id;
      el.innerHTML =
        '<div class="fill"></div><button type="button" class="icon"></button><div class="label"></div><div class="mix"></div>';
      el.querySelector('.icon').textContent = scene.icon;
      paintSceneCard(el, scene.mix || 0, scene.label, scene.color);
      el.querySelector('.icon').addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        void send({ op: 'liveTouchToggleScene', sceneId: scene.id });
      });
      let startY = 0;
      let startMix = scene.mix || 0;
      el.addEventListener('pointerdown', (e) => {
        if (e.target.closest('.icon')) return;
        el.setPointerCapture(e.pointerId);
        startY = e.clientY;
        startMix = scene.mix || 0;
        sceneDragId = scene.id;
        pointers.set(e.pointerId, { kind: 'scene', id: scene.id });
      });
      el.addEventListener('pointermove', (e) => {
        if (!pointers.has(e.pointerId)) return;
        const height = Math.max(40, el.getBoundingClientRect().height);
        const mix = Math.min(1, Math.max(0, startMix + (startY - e.clientY) / height));
        paintSceneCard(el, mix, scene.label, scene.color);
        void send({ op: 'liveTouchSceneMix', sceneId: scene.id, mix });
      });
      const endScene = (e) => {
        pointers.delete(e.pointerId);
        sceneDragId = null;
      };
      el.addEventListener('pointerup', endScene);
      el.addEventListener('pointercancel', endScene);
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

  function looksFromSnap() {
    if (snap && Array.isArray(snap.looks) && snap.looks.length) return snap.looks;
    return (snap && snap.fixtures ? snap.fixtures : []).map((fx) => ({
      fixtureId: fx.id,
      name: fx.name,
      kind: fx.kind || (fx.hasPanTilt ? 'moving' : 'wash'),
      filter: fx.kind === 'bar' ? 'bar' : fx.hasPanTilt ? 'moving' : 'wash',
      typeLabel: fx.name,
      x: fx.x,
      y: fx.y,
      dimmer: fx.dimmer || 0,
      r: fx.r || 0,
      g: fx.g || 0,
      b: fx.b || 0,
      w: 0,
      a: 0,
      pan: fx.pan || 128,
      tilt: fx.tilt || 128,
      zoom: 0.4,
      strobe: 0,
      beamAngleDeg: fx.beam || 180,
      hasPanTilt: Boolean(fx.hasPanTilt),
      gobo: false,
      prism: false,
      pixelCount: fx.kind === 'bar' ? 8 : 1,
      pixels: [],
      lampCount: 1,
      rotationDeg: fx.beam || 180,
    }));
  }

  function worldFromEvent(e) {
    const api = window.AiIpadStage;
    if (api && lastPaint) {
      return api.remoteEventToWorld(canvas, e.clientX, e.clientY, lastPaint.stage, lastPaint.camera);
    }
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / Math.max(1, rect.width),
      y: (e.clientY - rect.top) / Math.max(1, rect.height),
    };
  }

  function hitFixture(x, y, screenX, screenY) {
    if (!snap) return null;
    if (lastScreens.length && screenX != null) {
      let best = null;
      let bestD = Infinity;
      for (const s of lastScreens) {
        const d = Math.hypot(s.x - screenX, s.y - screenY);
        if (d < s.r + 8 && d < bestD) {
          bestD = d;
          best = (snap.fixtures || []).find((fx) => fx.id === s.id) || { id: s.id };
        }
      }
      return best;
    }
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

  function shortFixtureName(fx, list) {
    const kind = fx.kind || (fx.hasPanTilt ? 'moving' : 'wash');
    const same = list.filter((item) => (item.kind || (item.hasPanTilt ? 'moving' : 'wash')) === kind);
    const n = Math.max(1, same.findIndex((item) => item.id === fx.id) + 1);
    if (kind === 'moving') return 'Beam ' + n;
    if (kind === 'wash') return 'Wash ' + n;
    if (kind === 'bar') return 'Bar ' + n;
    if (kind === 'blinder') return 'Blinder ' + n;
    return (fx.name || 'Light').split(' ')[0] + ' ' + n;
  }

  function drawStageLabels(w, h) {
    if (!lastPaint) return;
    const st = lastPaint.stage;
    ctx.save();
    ctx.font = '12px "Apple SD Gothic Neo", sans-serif';
    ctx.fillStyle = 'rgba(226, 232, 240, 0.88)';
    ctx.textAlign = 'center';
    ctx.fillText('무대 뒤 / 트러스', st.x + st.w / 2, Math.max(14, st.y - 6));
    ctx.fillText('객석 방향', st.x + st.w / 2, Math.min(h - 6, st.y + st.h + 14));
    ctx.restore();
  }

  function drawFixtureNames() {
    const list = snap.fixtures || [];
    ctx.save();
    ctx.font = '11px "Apple SD Gothic Neo", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(226, 232, 240, 0.92)';
    for (const fx of list) {
      const s = lastScreens.find((item) => item.id === fx.id);
      if (!s) continue;
      ctx.fillText(shortFixtureName(fx, list), s.x, s.y + s.r + 14);
    }
    ctx.restore();
  }

  function drawTrackers(w, h) {
    const api = window.AiIpadStage;
    if (!api || !api.remoteWorldToScreen || !lastPaint) return;
    for (const tr of snap.trackers || []) {
      if (!tr.enabled && !snap.trackingMaster && !snap.addingTracker) continue;
      const start = api.remoteWorldToScreen(tr.startX, tr.startY, lastPaint.stage, lastPaint.camera, w, h);
      const fixture = lastScreens.find((item) => item.id === tr.fixtureId);
      if (fixture) {
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = 'rgba(61, 214, 198, 0.85)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(fixture.x, fixture.y);
        ctx.lineTo(start.x, start.y);
        ctx.stroke();
        ctx.restore();
      }
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(start.x - 10, start.y);
      ctx.lineTo(start.x + 10, start.y);
      ctx.moveTo(start.x, start.y - 10);
      ctx.lineTo(start.x, start.y + 10);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(start.x, start.y, 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.font = '11px "Apple SD Gothic Neo", sans-serif';
      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'left';
      ctx.fillText('추적 시작점', start.x + 12, start.y - 8);
    }
    if (snap.aimX != null && snap.aimY != null) {
      const p = api.remoteWorldToScreen(snap.aimX, snap.aimY, lastPaint.stage, lastPaint.camera, w, h);
      ctx.strokeStyle = 'rgba(248,250,252,0.7)';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 10, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function draw() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const api = window.AiIpadStage;
    if (api && snap) {
      lastPaint = api.paintRemoteStage(ctx, w, h, looksFromSnap(), {
        selectedId: snap.selectedFixtureId,
        widthM: snap.widthM || 12,
        depthM: snap.depthM || 8,
        timeSec: performance.now() / 1000,
      });
      lastScreens = lastPaint.screens || [];
      drawStageLabels(w, h);
      drawFixtureNames();
      drawTrackers(w, h);
    } else {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#0b1016';
      ctx.fillRect(0, 0, w, h);
    }
    requestAnimationFrame(draw);
  }

  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    const p = worldFromEvent(e);
    const rect = canvas.getBoundingClientRect();
    const hit = hitFixture(p.x, p.y, e.clientX - rect.left, e.clientY - rect.top);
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

  async function loginSession() {
    const name = String(($('lt-name') && $('lt-name').value) || '').trim();
    const phone = String(($('lt-phone') && $('lt-phone').value) || '').trim();
    const password = String(($('lt-password') && $('lt-password').value) || '').trim();
    if (!name || !phone || password.length < 4) {
      throw new Error('이름·전화번호·비밀번호를 입력하세요');
    }
    const res = await fetch(window.location.origin + '/api/app-login', {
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
    if (!token) token = await loginSession();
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
  $('lt-audio-toggle').addEventListener('pointerdown', () => {
    const on = !(tally && tally.audioSyncEnabled);
    void send({ op: 'setAudioSyncEnabled', value: on });
  });
  $('lt-audio-resume').addEventListener('pointerdown', () => {
    void send({ op: 'resumeAudioSync' });
  });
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
  $('lt-edit-live').addEventListener('pointerdown', () => {
    void send({ op: 'liveTouchSetEditMode', value: true });
  });
  $('lt-edit-blind').addEventListener('pointerdown', () => {
    void send({ op: 'liveTouchSetEditMode', value: false });
  });
  $('lt-save').addEventListener('pointerdown', () => void send({ op: 'liveTouchSaveEdit' }));
  $('lt-cancel').addEventListener('pointerdown', () => void send({ op: 'liveTouchCancelEdit' }));
  $('lt-reset').addEventListener('pointerdown', () => {
    if (snap && snap.editingPresetId) void send({ op: 'liveTouchResetPreset', presetId: snap.editingPresetId });
  });
  const SWATCHES = [
    { label: '웜 3200K', r: 255, g: 177, b: 110 },
    { label: '쿨 5600K', r: 214, g: 232, b: 255 },
    { label: '앰버', r: 255, g: 160, b: 40 },
    { label: '레드', r: 255, g: 40, b: 40 },
    { label: '블루', r: 40, g: 80, b: 255 },
    { label: '시안', r: 40, g: 220, b: 255 },
    { label: '마젠타', r: 255, g: 40, b: 200 },
    { label: '퍼플', r: 160, g: 60, b: 255 },
    { label: '그린', r: 40, g: 220, b: 80 },
    { label: '화이트', r: 255, g: 255, b: 255 },
  ];
  const swatchWrap = $('lt-swatches');
  SWATCHES.forEach((sw) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = sw.label;
    btn.style.background = 'rgb(' + sw.r + ',' + sw.g + ',' + sw.b + ')';
    btn.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      const hsv = rgbToHsv(sw.r, sw.g, sw.b);
      wheelHue = hsv.h;
      wheelSat = hsv.s;
      wheelVal = hsv.v;
      $('lt-val').value = String(Math.round(wheelVal * 100));
      drawWheel();
      applyWheelColor();
    });
    swatchWrap.appendChild(btn);
  });
  $('lt-color').addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    const pop = $('lt-color-pop');
    pop.hidden = !pop.hidden;
    if (!pop.hidden) drawWheel();
  });
  ['lt-pan', 'lt-tilt', 'lt-beam'].forEach((id) => {
    $(id).addEventListener('input', () => {
      const fixtureId = targetFixtureId();
      if (!fixtureId) return;
      const rgb = hsvToRgb(wheelHue, wheelSat, wheelVal);
      void send({
        op: 'liveTouchPatchDraft',
        fixtureId,
        r: rgb[0],
        g: rgb[1],
        b: rgb[2],
        pan: Number($('lt-pan').value),
        tilt: Number($('lt-tilt').value),
        beam: Number($('lt-beam').value),
      });
    });
  });

  window.addEventListener('resize', resizeCanvas);
  if ($('lt-name')) $('lt-name').value = localStorage.getItem('ailighting.loginName') || '';
  if ($('lt-phone')) $('lt-phone').value = localStorage.getItem('ailighting.loginPhone') || '';
  resizeCanvas();
  draw();
  if (token) {
    $('lt-auth').hidden = true;
    void connect().catch(() => {
      $('lt-auth').hidden = false;
      setConn('연결 실패');
    });
  }
})();
