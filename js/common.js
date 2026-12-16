// Tiện ích dùng chung cho vote / stage / admin
(function () {
  var G = window.GALA = {};
  G.cfg = window.GALA_CONFIG || {};
  G.eventName = G.cfg.EVENT_NAME || 'Year End Gala 2026';
  G.$ = function (s, r) { return (r || document).querySelector(s); };
  G.esc = function (s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };

  // ---------- Định danh thiết bị (localStorage + cookie, khôi phục lẫn nhau) ----------
  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    var b = new Uint8Array(16);
    (window.crypto || window.msCrypto).getRandomValues(b);
    return Array.prototype.map.call(b, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
  }
  G.deviceId = function () {
    var ls = null, ck = null;
    try { ls = localStorage.getItem('gala_device'); } catch (e) {}
    var m = document.cookie.match(/(?:^|; )gala_device=([^;]+)/);
    if (m) ck = decodeURIComponent(m[1]);
    var id = ls || ck || uuid();
    try { localStorage.setItem('gala_device', id); } catch (e) {}
    document.cookie = 'gala_device=' + encodeURIComponent(id) + '; max-age=31536000; path=/; SameSite=Lax';
    return id;
  };

  // Dấu vân tay trình duyệt: CHỈ để gắn cờ phiếu nghi trùng, không dùng để chặn.
  G.fingerprint = async function () {
    var s = [navigator.userAgent, screen.width + 'x' + screen.height + 'x' + screen.colorDepth, window.devicePixelRatio,
      (Intl.DateTimeFormat().resolvedOptions() || {}).timeZone, (navigator.languages || [navigator.language]).join(','),
      navigator.hardwareConcurrency, navigator.platform].join('|');
    try {
      var buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
      return Array.prototype.slice.call(new Uint8Array(buf), 0, 8)
        .map(function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
    } catch (e) {
      var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
      return 'x' + (h >>> 0).toString(16);
    }
  };

  // ---------- Đồng hồ theo giờ server ----------
  var offset = 0;
  G.clock = {
    sync: function (st) { var t = Date.parse(st && st.server_now); if (!isNaN(t)) offset = t - Date.now(); },
    now: function () { return Date.now() + offset; }
  };
  G.fmtTime = function (ms) {
    var s = Math.max(0, Math.ceil(ms / 1000));
    return ('0' + Math.floor(s / 60)).slice(-2) + ':' + ('0' + (s % 60)).slice(-2);
  };

  // ---------- Địa chỉ trang vote + QR ----------
  G.voteUrl = function (code) {
    var base = G.cfg.PUBLIC_BASE_URL ? G.cfg.PUBLIC_BASE_URL.replace(/\/+$/, '') + '/' : new URL('./', location.href).href;
    return base + 'vote.html?s=' + encodeURIComponent(code);
  };
  G.qrSvg = function (text) {
    var qr = qrcode(0, 'M'); qr.addData(text); qr.make();
    var n = qr.getModuleCount(), q = 4, d = '';
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (qr.isDark(r, c)) d += 'M' + (c + q) + ',' + (r + q) + 'h1v1h-1z';
    var size = n + q * 2;
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + size + ' ' + size + '" shape-rendering="crispEdges">' +
      '<rect width="100%" height="100%" fill="#fff"/><path d="' + d + '" fill="#000"/></svg>';
  };

  // ---------- Thông báo lỗi dễ hiểu ----------
  G.errText = function (e) {
    var m = (e && e.message) || '';
    if (m.indexOf('bad_pin') >= 0) return 'Sai mật khẩu';
    if (m.indexOf('not_closed') >= 0) return 'Chỉ công bố được sau khi đóng vote';
    if (m.indexOf('has_votes') >= 0) return 'Đã có phiếu. Hãy Reset trước khi đổi tên đội';
    if (m.indexOf('bad_input') >= 0) return 'Dữ liệu không hợp lệ (2–20 đội, mỗi tên tối đa 40 ký tự)';
    return 'Không kết nối được máy chủ';
  };

  G.toast = function (msg) {
    var t = document.createElement('div');
    t.className = 'toast'; t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(function () { t.classList.add('out'); }, 2800);
    setTimeout(function () { t.remove(); }, 3300);
  };

  G.demoBanner = function () {
    if (window.API && !API.live) {
      var d = document.createElement('div');
      d.className = 'demo-ribbon';
      d.textContent = 'CHẾ ĐỘ DEMO · dữ liệu chỉ lưu trong trình duyệt này · mật khẩu admin: demo';
      document.body.appendChild(d);
    }
  };

  // ---------- Cổng mật khẩu cho trang sân khấu / admin ----------
  G.gate = function () {
    return new Promise(async function (resolve) {
      var saved = null;
      try { saved = sessionStorage.getItem('gala_pin'); } catch (e) {}
      if (saved) {
        try { await API.adminState(saved); return resolve(saved); }
        catch (e) { try { sessionStorage.removeItem('gala_pin'); } catch (x) {} }
      }
      var o = document.createElement('div');
      o.className = 'gate';
      o.innerHTML = '<form class="gate-box"><div class="brand">GALA VOTE</div><h2>Đăng nhập quản trị</h2>' +
        '<input type="password" id="pin" placeholder="Mật khẩu" autocomplete="current-password" autofocus>' +
        '<button class="btn-primary" type="submit">Vào</button><div class="gate-err" id="gerr"></div></form>';
      document.body.appendChild(o);
      var f = o.querySelector('form'), inp = o.querySelector('#pin'), err = o.querySelector('#gerr');
      inp.focus();
      f.addEventListener('submit', async function (ev) {
        ev.preventDefault();
        var v = inp.value; if (!v) return;
        err.textContent = 'Đang kiểm tra…';
        try {
          await API.adminState(v);
          try { sessionStorage.setItem('gala_pin', v); } catch (e) {}
          o.remove(); resolve(v);
        } catch (e) { err.textContent = G.errText(e); inp.select(); }
      });
    });
  };

  // ---------- Đồng hạng ----------
  // sorted: mảng đã sắp xếp giảm dần theo phiếu. Trả về các vị trí i (0..2) mà sorted[i] và sorted[i+1] bằng phiếu.
  G.ties = function (sorted) {
    var out = [];
    for (var i = 0; i < 3 && i + 1 < sorted.length; i++) if (sorted[i].votes === sorted[i + 1].votes) out.push(i);
    return out;
  };
  // swaps: danh sách [idA, idB] do người điều khiển chọn để quyết định đồng hạng
  G.applySwaps = function (sorted, swaps) {
    var a = sorted.slice();
    (swaps || []).forEach(function (p) {
      var i = a.findIndex(function (t) { return t.id === p[0]; });
      var j = a.findIndex(function (t) { return t.id === p[1]; });
      if (i >= 0 && j >= 0 && a[i].votes === a[j].votes) { var x = a[i]; a[i] = a[j]; a[j] = x; }
    });
    return a;
  };
})();
