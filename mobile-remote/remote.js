/**
 * AI Lighting Remote 연결 화면.
 * 같은 Wi-Fi Companion을 찾고, 이름·전화번호·비밀번호로 로그인한다.
 * 연결되면 맥이 주는 /remote/ 최신 UI를 앱 안에서 연다.
 */
(function () {
  const HOST_KEY = 'ailighting.companionHost';
  const TOKEN_KEY = 'ailighting.companionToken';
  const PORT = 3920;

  const el = {
    host: document.getElementById('host'),
    name: document.getElementById('name'),
    phone: document.getElementById('phone'),
    password: document.getElementById('password'),
    connect: document.getElementById('connect'),
    conn: document.getElementById('conn'),
    discover: document.getElementById('discover'),
  };

  let host = localStorage.getItem(HOST_KEY) || '';
  let token = localStorage.getItem(TOKEN_KEY) || '';

  if (host) el.host.value = host;
  const savedName = localStorage.getItem('ailighting.loginName') || '';
  const savedPhone = localStorage.getItem('ailighting.loginPhone') || '';
  if (savedName) el.name.value = savedName;
  if (savedPhone) el.phone.value = savedPhone;

  function nativePlugin() {
    const cap = window.Capacitor;
    if (!cap) return null;
    if (cap.Plugins && cap.Plugins.CompanionLan) return cap.Plugins.CompanionLan;
    if (typeof cap.registerPlugin === 'function') {
      try {
        return cap.registerPlugin('CompanionLan');
      } catch (_) {
        return null;
      }
    }
    return null;
  }

  function setConn(online, text) {
    el.conn.classList.toggle('online', online);
    el.conn.classList.toggle('offline', !online);
    el.conn.textContent = text;
  }

  function setDiscover(text) {
    el.discover.textContent = text;
  }

  function normalizeHost(raw) {
    let h = String(raw || '').trim();
    if (!h) return '';
    if (!/^https?:\/\//i.test(h)) h = 'http://' + h;
    try {
      const u = new URL(h);
      if (!u.port) u.port = String(PORT);
      return u.origin;
    } catch (_) {
      return h.replace(/\/+$/, '').replace(/\/remote\/?$/i, '');
    }
  }

  function isCompanionHealth(body) {
    return Boolean(body && body.ok === true && body.companion === true);
  }

  async function probe(origin) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 800);
    try {
      const res = await fetch(origin + '/api/health', { signal: ctrl.signal });
      if (!res.ok) return false;
      const body = await res.json();
      return isCompanionHealth(body);
    } catch (_) {
      return false;
    } finally {
      clearTimeout(timer);
    }
  }

  async function discoverWithJs() {
    const saved = normalizeHost(host);
    if (saved && (await probe(saved))) return saved;
    const loop = 'http://127.0.0.1:' + PORT;
    if (await probe(loop)) return loop;
    return '';
  }

  async function discover() {
    setConn(false, '찾는 중');
    setDiscover('같은 Wi-Fi에서 Companion을 찾는 중…');
    const plugin = nativePlugin();
    if (plugin && typeof plugin.discover === 'function') {
      try {
        const result = await plugin.discover();
        const found = result && (result.host || (result.hosts && result.hosts[0]));
        if (found) {
          host = normalizeHost(found);
          el.host.value = host;
          localStorage.setItem(HOST_KEY, host);
          setConn(true, '맥 찾음');
          setDiscover('같은 Wi-Fi의 Companion을 찾았습니다. 이름·전화번호·비밀번호를 넣고 로그인하세요.');
          return;
        }
      } catch (_) {
        /* JS 예비 탐색 */
      }
    }
    const jsFound = await discoverWithJs();
    if (jsFound) {
      host = jsFound;
      el.host.value = host;
      localStorage.setItem(HOST_KEY, host);
      setConn(true, '맥 찾음');
      setDiscover('Companion을 찾았습니다. 이름·전화번호·비밀번호를 넣고 로그인하세요.');
      return;
    }
    setConn(false, '못 찾음');
    setDiscover('Companion을 찾지 못했습니다. 맥 주소를 직접 넣고 로그인하세요.');
  }

  async function verifyToken(origin, value) {
    const res = await fetch(origin + '/api/tally', {
      headers: {
        Authorization: 'Bearer ' + value,
        'X-Companion-Token': value,
      },
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || '토큰이 맞지 않습니다');
    }
  }

  async function openRemote(origin, value) {
    const plugin = nativePlugin();
    if (plugin && typeof plugin.openRemote === 'function') {
      await plugin.openRemote({ host: origin, token: value });
      return;
    }
    localStorage.setItem(TOKEN_KEY, value);
    location.replace(origin.replace(/\/+$/, '') + '/remote/?app=1');
  }

  async function loginSession(origin) {
    const name = String(el.name.value || '').trim();
    const phone = String(el.phone.value || '').trim();
    const password = String(el.password.value || '').trim();
    if (!name || !phone || password.length < 4) {
      throw new Error('이름·전화번호·비밀번호를 입력하세요');
    }
    const res = await fetch(origin + '/api/app-login', {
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
    host = normalizeHost(el.host.value);
    el.host.value = host;
    if (!host) {
      setConn(false, '호스트 필요');
      setDiscover('맥 Companion 주소를 넣거나 다시 찾기를 기다리세요.');
      return;
    }
    setConn(false, '로그인 중…');
    try {
      if (!(await probe(host))) throw new Error('Companion에 닿지 않습니다');
      if (!token) token = await loginSession(host);
      else {
        try {
          await verifyToken(host, token);
        } catch (_) {
          token = await loginSession(host);
        }
      }
      const plugin = nativePlugin();
      if (plugin && typeof plugin.connect === 'function') {
        await plugin.connect({ host: host, token: token });
      } else {
        await verifyToken(host, token);
        await openRemote(host, token);
      }
      localStorage.setItem(HOST_KEY, host);
      localStorage.setItem(TOKEN_KEY, token);
      setConn(true, '연결됨');
    } catch (err) {
      const msg =
        (err && err.message) ||
        (typeof err === 'string' ? err : '') ||
        '실패';
      setConn(false, msg);
    }
  }

  el.connect.addEventListener('click', () => void connect());
  el.password.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') void connect();
  });
  el.host.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') void connect();
  });

  void discover().then(() => {
    if (host && token) void connect();
  });
})();
