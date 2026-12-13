(function () {
  'use strict';
  var W = 360, H = 560, GRAV = 1500, MAXC = 1.8, MINC = 0.3;
  var cv = document.getElementById('c');
  var cx = cv.getContext('2d');
  var ov = document.getElementById('ov');
  var ovTitle = document.getElementById('ovTitle');
  var ovOver = document.getElementById('ovOver');
  var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var inp = { kl: false, kr: false, kh: false, bl: false, br: false, bh: false };
  var holdLock = false;
  var state = 'title';
  var best = 0;
  try { best = +localStorage.getItem('hicNinjaBest') || 0; } catch (e) {}
  var G = null, last = 0, audio = null, soundOn = true;
  var DEAD = ['熱っ! ほうじ茶になりました', 'お茶の底に沈んだ…', '茶柱が立った。縁起は悪い', 'しゃっくりが止まらないまま煮えた'];

  function rnd(a, b) { return a + Math.random() * (b - a); }
  function approach(v, t, d) { return v < t ? Math.min(v + d, t) : Math.max(v - d, t); }

  var stars = [];
  for (var si = 0; si < 70; si++) stars.push({ x: Math.random() * W, y: Math.random() * H, r: rnd(0.6, 1.6), z: rnd(0.3, 1), tw: rnd(0, 6) });

  /* ---------- sound ---------- */
  function beep(kind, f) {
    if (!soundOn) return;
    try {
      if (!audio) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        audio = new AC();
      }
      if (audio.state === 'suspended') audio.resume();
      var t = audio.currentTime, o = audio.createOscillator(), gn = audio.createGain();
      var f0 = 520 + (f || 0) * 160, f1 = 190, dur = 0.14, vol = 0.05;
      o.type = 'square';
      if (kind === 'boing') { o.type = 'sine'; f0 = 240; f1 = 640; dur = 0.2; vol = 0.09; }
      else if (kind === 'ding') { o.type = 'sine'; f0 = 880; f1 = 1320; dur = 0.12; vol = 0.07; }
      else if (kind === 'splash') { o.type = 'sawtooth'; f0 = 300; f1 = 60; dur = 0.45; vol = 0.07; }
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      gn.gain.setValueAtTime(vol, t);
      gn.gain.exponentialRampToValueAtTime(0.001, t + dur + 0.02);
      o.connect(gn); gn.connect(audio.destination);
      o.start(t); o.stop(t + dur + 0.04);
    } catch (e) {}
  }

  /* ---------- game state ---------- */
  function newGame() {
    G = {
      t: 0, camY: 0, maxH: 0, dango: 0, shake: 0, hics: 0, deadT: 0,
      plats: [], items: [], parts: [], pops: [], topY: 500, lastX: W / 2, tea: H + 220,
      n: { x: W / 2, y: 500, vx: 0, vy: 0, ground: true, plat: null, charge: 0, timer: rnd(1.4, 2.2), sq: 1, face: 1, tele: 0 }
    };
    var floor = { x: 0, y: 500, w: W, type: 'floor', vx: 0, fall: 0, cr: -1, sq: 0 };
    G.plats.push(floor);
    G.n.plat = floor;
    fill();
  }

  function fill() {
    var g = G;
    while (g.topY > g.camY - 140) {
      var h = 500 - g.topY;
      var gap = rnd(72, Math.min(120, 90 + h * 0.006));
      g.topY -= gap;
      var w = rnd(Math.max(52, 100 - h * 0.012), Math.max(72, 118 - h * 0.012));
      var x = Math.min(W - w - 14, Math.max(14, g.lastX + rnd(-150, 150) - w / 2));
      g.lastX = x + w / 2;
      var type = 'wood', r = Math.random();
      if (h > 250 && r < 0.06) type = 'mochi';
      else if (h > 500 && r < 0.28) type = 'move';
      else if (h > 1000 && r < 0.5) type = 'crumb';
      var p = { x: x, y: g.topY, w: w, type: type, vx: type === 'move' ? (Math.random() < 0.5 ? -1 : 1) * rnd(50, 90) : 0, fall: 0, cr: -1, sq: 0 };
      g.plats.push(p);
      if (Math.random() < 0.2 && type !== 'crumb') g.items.push({ x: x + w / 2, y: g.topY - 30, ph: Math.random() * 6 });
    }
  }

  function puff(x, y, count, col) {
    for (var i = 0; i < count; i++) {
      var a = rnd(0, Math.PI * 2), s = rnd(30, 150);
      G.parts.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40, life: rnd(0.3, 0.7), max: 0.7, col: col || '#f4eddc', r: rnd(1.5, 3.5) });
    }
  }
  function pop(x, y, text, size, col) {
    G.pops.push({ x: Math.min(W - 44, Math.max(44, x)), y: y, t: 0, life: 0.9, text: text, size: size, col: col || '#ffd166' });
  }

  function hiccup(c, forced) {
    var n = G.n, f = c / MAXC;
    n.vy = -(610 + f * 330);
    n.vx += rnd(-70, 70);
    n.ground = false; n.plat = null;
    n.sq = 1.35; n.charge = 0; n.timer = rnd(1.2, 2.4);
    G.shake = Math.max(G.shake, 3 + f * 7);
    G.hics++;
    var txt = forced ? 'ヒックゥゥ!!!' : f > 0.6 ? 'ヒックゥ!!' : f > 0.2 ? 'ヒック!' : 'ひっく';
    pop(n.x, n.y - 48, txt, 17 + f * 14, forced ? '#ff5d4a' : '#ffd166');
    puff(n.x, n.y, 8 + Math.floor(f * 10));
    beep('hic', f);
  }

  function land(p) {
    var n = G.n;
    n.y = p.y; n.vy = 0; n.sq = 0.65;
    puff(n.x, n.y, 5, '#cbbfa0');
    if (p.type === 'mochi') {
      n.vy = -1000; n.ground = false; n.plat = null; p.sq = 1;
      pop(n.x, n.y - 48, 'ぽよん!', 20, '#ffb3c8');
      G.shake = Math.max(G.shake, 4);
      beep('boing');
      return;
    }
    n.ground = true; n.plat = p; n.charge = 0; n.timer = rnd(1.2, 2.4);
    if (p.type === 'crumb' && p.cr < 0) p.cr = 0.8;
  }

  function die() {
    var g = G, n = g.n;
    state = 'dying';
    g.deadT = 0; g.shake = 9;
    for (var i = 0; i < 26; i++) g.parts.push({ x: n.x + rnd(-14, 14), y: g.tea, vx: rnd(-110, 110), vy: rnd(-420, -120), life: rnd(0.5, 1), max: 1, col: i % 2 ? '#e08a2e' : '#ffd28a', r: rnd(2, 5) });
    pop(n.x, g.tea - 40 - g.camY + g.camY, 'あっつ!!', 24, '#ff5d4a');
    beep('splash');
  }

  /* ---------- update ---------- */
  function updateFx(dt) {
    var g = G, i;
    for (i = g.parts.length - 1; i >= 0; i--) {
      var q = g.parts[i];
      q.life -= dt; q.vy += 600 * dt; q.x += q.vx * dt; q.y += q.vy * dt;
      if (q.life <= 0) g.parts.splice(i, 1);
    }
    for (i = g.pops.length - 1; i >= 0; i--) {
      var o = g.pops[i];
      o.t += dt; o.y -= 38 * dt;
      if (o.t >= o.life) g.pops.splice(i, 1);
    }
    g.shake = Math.max(0, g.shake - dt * 30);
  }

  function update(dt) {
    var g = G, n = g.n, i, p;
    g.t += dt;
    var L = inp.kl || inp.bl, R = inp.kr || inp.br, Hd = inp.kh || inp.bh;
    var d = (R ? 1 : 0) - (L ? 1 : 0);
    if (d) n.face = d;

    for (i = g.plats.length - 1; i >= 0; i--) {
      p = g.plats[i];
      if (p.type === 'move') {
        p.x += p.vx * dt;
        if (p.x < 14) { p.x = 14; p.vx = Math.abs(p.vx); }
        if (p.x + p.w > W - 14) { p.x = W - 14 - p.w; p.vx = -Math.abs(p.vx); }
      }
      if (p.cr >= 0) { p.cr -= dt; if (p.cr < 0) { p.cr = -1; p.fall = 1; } }
      if (p.fall) { p.y += p.fall * dt; p.fall += 900 * dt; }
      if (p.sq > 0) p.sq = Math.max(0, p.sq - dt * 4);
      if (p.y > g.camY + H + 120) g.plats.splice(i, 1);
    }

    if (n.ground) {
      var pl = n.plat;
      if (pl && pl.type === 'move') n.x += pl.vx * dt;
      n.vx = approach(n.vx, d * 110, 1400 * dt);
      n.x += n.vx * dt;
      n.x = Math.min(W - 16, Math.max(16, n.x));
      if (pl && (pl.fall || n.x + 8 < pl.x || n.x - 8 > pl.x + pl.w)) { n.ground = false; n.plat = null; }
      if (n.ground) {
        if (Hd) {
          n.charge = Math.min(MAXC, n.charge + dt);
          if (n.charge >= MAXC) hiccup(MAXC, true);
        } else if (n.charge > 0) {
          var c = n.charge; n.charge = 0;
          if (c >= MINC) hiccup(c, false);
        } else {
          n.timer -= dt;
          if (n.timer <= 0) hiccup(0, false);
        }
        n.tele = (!Hd && n.charge === 0 && n.timer < 0.45) ? 1 : 0;
      }
    }
    if (!n.ground) {
      n.tele = 0;
      n.vx = approach(n.vx, d * 190, (d ? 1000 : 300) * dt);
      n.x += n.vx * dt;
      if (n.x < -6) n.x += W + 12; else if (n.x > W + 6) n.x -= W + 12;
      var prevY = n.y;
      n.vy = Math.min(1100, n.vy + GRAV * dt);
      n.y += n.vy * dt;
      if (n.vy > 0) {
        for (i = 0; i < g.plats.length; i++) {
          p = g.plats[i];
          if (p.fall) continue;
          if (prevY <= p.y + 1 && n.y >= p.y && n.x + 8 > p.x && n.x - 8 < p.x + p.w) { land(p); break; }
        }
      }
    }
    n.sq += (1 - n.sq) * Math.min(1, dt * 10);

    for (i = g.items.length - 1; i >= 0; i--) {
      var it = g.items[i];
      if (it.y > g.camY + H + 80) { g.items.splice(i, 1); continue; }
      if (Math.abs(n.x - it.x) < 17 && Math.abs((n.y - 16) - it.y) < 24) {
        g.items.splice(i, 1); g.dango++;
        pop(it.x, it.y - 10, '+50', 17, '#ffd166');
        puff(it.x, it.y, 6, '#ff9ebd');
        beep('ding');
      }
    }

    g.maxH = Math.max(g.maxH, 500 - n.y);
    var target = n.y - H * 0.42;
    if (target < g.camY) g.camY += (target - g.camY) * Math.min(1, dt * 8);
    fill();

    var speed = Math.min(62, 20 + g.maxH * 0.01);
    g.tea -= speed * dt;
    var margin = Math.max(-30, 200 - g.t * 6);
    var cap = g.camY + H + margin;
    if (g.tea > cap) g.tea = cap;

    updateFx(dt);
    if (n.y > g.tea) die();
  }

  function updateDying(dt) {
    var g = G;
    g.t += dt; g.deadT += dt;
    g.n.y += 40 * dt;
    g.tea -= 10 * dt;
    updateFx(dt);
    if (g.deadT > 0.9) showOver();
  }

  function score() { return Math.floor(G.maxH / 30) * 10 + G.dango * 50; }

  function showOver() {
    state = 'over';
    var sc = score(), isNew = sc > best;
    if (isNew) { best = sc; try { localStorage.setItem('hicNinjaBest', String(best)); } catch (e) {} }
    G.overAt = (window.performance && performance.now) ? performance.now() : Date.now();
    document.getElementById('deadMsg').textContent = DEAD[Math.floor(Math.random() * DEAD.length)];
    document.getElementById('scoreBig').textContent = String(sc);
    document.getElementById('scoreDetail').textContent = '高さ ' + Math.floor(G.maxH / 30) + 'm ・ 団子 ' + G.dango + ' 個 ・ ヒック ' + G.hics + ' 回';
    document.getElementById('newBest').hidden = !isNew;
    document.getElementById('bestLine').textContent = 'ベスト ' + best;
    ovTitle.hidden = true; ovOver.hidden = false; ov.hidden = false;
  }

  function startGame(fromKey) {
    if (state === 'play' || state === 'dying') return;
    var now = (window.performance && performance.now) ? performance.now() : Date.now();
    if (state === 'over' && G && G.overAt && now - G.overAt < 500) return;
    newGame();
    state = 'play';
    inp.kh = false;
    holdLock = !!fromKey;
    ov.hidden = true;
    beep('ding');
  }

  /* ---------- drawing ---------- */
  function rr(x, y, w, h, r) {
    cx.beginPath();
    cx.moveTo(x + r, y);
    cx.arcTo(x + w, y, x + w, y + h, r);
    cx.arcTo(x + w, y + h, x, y + h, r);
    cx.arcTo(x, y + h, x, y, r);
    cx.arcTo(x, y, x + w, y, r);
    cx.closePath();
    cx.fill();
  }
  function txt(s, x, y, size, fill, align, dela) {
    cx.font = dela ? size + 'px "Dela Gothic One","Zen Maru Gothic",sans-serif' : '900 ' + size + 'px "Zen Maru Gothic","Hiragino Maru Gothic ProN","Yu Gothic",sans-serif';
    cx.textAlign = align || 'center';
    cx.textBaseline = 'middle';
    cx.lineJoin = 'round';
    cx.lineWidth = Math.max(3, size / 5);
    cx.strokeStyle = 'rgba(10,12,32,.9)';
    cx.strokeText(s, x, y);
    cx.fillStyle = fill;
    cx.fillText(s, x, y);
  }
  function pagoda(x, b, sc) {
    cx.fillStyle = '#14172f';
    for (var i = 0; i < 4; i++) {
      var w = (46 - i * 8) * sc, y = b - i * 22 * sc;
      cx.fillRect(x - w * 0.3, y - 16 * sc, w * 0.6, 16 * sc);
      cx.beginPath();
      cx.moveTo(x - w * 0.75, y - 14 * sc); cx.lineTo(x + w * 0.75, y - 14 * sc);
      cx.lineTo(x + w * 0.5, y - 22 * sc); cx.lineTo(x - w * 0.5, y - 22 * sc);
      cx.closePath(); cx.fill();
    }
    cx.fillRect(x - sc, b - 110 * sc, 2 * sc, 22 * sc);
  }

  function drawBG() {
    var g = G, cam = g.camY, t = g.t, i;
    var sky = cx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#090c20'); sky.addColorStop(1, '#2d1c46');
    cx.fillStyle = sky; cx.fillRect(-12, -12, W + 24, H + 24);
    for (i = 0; i < stars.length; i++) {
      var s = stars[i];
      var sy = (((s.y + (-cam) * 0.1 * s.z) % H) + H) % H;
      cx.globalAlpha = 0.45 + 0.5 * Math.sin(t * 2 + s.tw);
      cx.fillStyle = '#fff6e0';
      cx.fillRect(s.x, sy, s.r, s.r);
    }
    cx.globalAlpha = 1;
    var my = 92 + Math.min(230, -cam * 0.03);
    var mg = cx.createRadialGradient(270, my, 10, 270, my, 80);
    mg.addColorStop(0, 'rgba(255,238,190,.35)'); mg.addColorStop(1, 'rgba(255,238,190,0)');
    cx.fillStyle = mg; cx.fillRect(170, my - 100, 200, 200);
    cx.fillStyle = '#fff0c8'; cx.beginPath(); cx.arc(270, my, 30, 0, Math.PI * 2); cx.fill();
    cx.fillStyle = 'rgba(210,190,140,.35)';
    cx.beginPath(); cx.arc(260, my - 6, 6, 0, 7); cx.fill();
    cx.beginPath(); cx.arc(282, my + 9, 4, 0, 7); cx.fill();
    var rb = 520 + (-cam) * 0.25;
    if (rb - 130 < H) {
      cx.fillStyle = '#131630';
      cx.beginPath(); cx.moveTo(0, H + 30);
      for (var x = 0; x <= W; x += 20) cx.lineTo(x, rb - 40 - Math.sin(x * 0.02 + 1) * 22 - Math.sin(x * 0.05) * 10);
      cx.lineTo(W, H + 30); cx.closePath(); cx.fill();
      pagoda(78, rb - 38, 0.9);
      pagoda(292, rb - 44, 0.6);
    }
  }

  function drawWalls() {
    var cam = G.camY, wy, k;
    cx.fillStyle = '#241b2f';
    cx.fillRect(0, 0, 11, H); cx.fillRect(W - 11, 0, 11, H);
    cx.fillStyle = '#3a2c44';
    for (wy = Math.floor(cam / 64) * 64; wy < cam + H + 64; wy += 64) {
      var yy = wy - cam;
      cx.fillRect(0, yy, 11, 3); cx.fillRect(W - 11, yy, 11, 3);
    }
    for (k = Math.floor((cam - 30) / 280); k <= Math.floor((cam + H + 30) / 280); k++) {
      var ly = k * 280 - cam, lx = (k & 1) ? 22 : W - 22;
      var lg = cx.createRadialGradient(lx, ly, 2, lx, ly, 48);
      lg.addColorStop(0, 'rgba(255,150,80,.38)'); lg.addColorStop(1, 'rgba(255,150,80,0)');
      cx.fillStyle = lg; cx.fillRect(lx - 50, ly - 50, 100, 100);
      cx.strokeStyle = '#3a2c44'; cx.lineWidth = 2;
      cx.beginPath(); cx.moveTo(lx, ly - 22); cx.lineTo(lx, ly - 11); cx.stroke();
      cx.fillStyle = '#e8453a'; cx.beginPath(); cx.ellipse(lx, ly, 8, 11, 0, 0, Math.PI * 2); cx.fill();
      cx.fillStyle = '#ffb36b'; cx.fillRect(lx - 6, ly - 1, 12, 1.5); cx.fillRect(lx - 7, ly + 4, 14, 1.5);
      cx.fillStyle = '#2b2030'; cx.fillRect(lx - 4, ly - 12, 8, 3); cx.fillRect(lx - 4, ly + 10, 8, 3);
    }
  }

  function drawPlat(p) {
    var cam = G.camY, sy = p.y - cam, x = p.x, w = p.w, i;
    if (sy < -24 || sy > H + 24) return;
    if (p.type === 'floor') {
      cx.fillStyle = '#2d2438'; cx.fillRect(0, sy, W, H + 20 - sy);
      cx.fillStyle = '#4d3b5a'; cx.fillRect(0, sy, W, 4);
      cx.fillStyle = '#3a2d47';
      for (i = 0; i < W; i += 36) cx.fillRect(i, sy + 14, 2, 16);
      return;
    }
    if (p.type === 'mochi') {
      var sqz = p.sq, ry = 8 * (1 - 0.45 * sqz), rx = w / 2 * (1 + 0.1 * sqz);
      var mx = x + w / 2, my = sy + 8 - (8 - ry) * 0.0;
      cx.fillStyle = '#fff6f2';
      cx.beginPath(); cx.ellipse(mx, sy + ry, rx, ry + 2, 0, 0, Math.PI * 2); cx.fill();
      cx.fillStyle = '#ffc2d2';
      cx.beginPath(); cx.arc(mx - 10, sy + ry + 1, 3, 0, 7); cx.fill();
      cx.beginPath(); cx.arc(mx + 10, sy + ry + 1, 3, 0, 7); cx.fill();
      cx.fillStyle = '#3b2a3a';
      cx.fillRect(mx - 6, sy + ry - 2, 2, 3); cx.fillRect(mx + 4, sy + ry - 2, 2, 3);
      return;
    }
    var ox = 0;
    if (p.cr >= 0) ox = Math.sin(G.t * 70) * 1.6;
    x += ox;
    var top, mid, bot;
    if (p.type === 'move') { top = '#6fd3cb'; mid = '#2f8f8a'; bot = '#1f5f5c'; }
    else if (p.type === 'crumb') { top = p.cr >= 0 ? '#e9a587' : '#d8c79f'; mid = p.cr >= 0 ? '#b26a4e' : '#a69063'; bot = '#6f5c3c'; }
    else { top = '#d49a5c'; mid = '#9b6a3a'; bot = '#5f3f22'; }
    cx.fillStyle = bot; rr(x, sy + 3, w, 10, 3);
    cx.fillStyle = mid; rr(x, sy, w, 10, 3);
    cx.fillStyle = top; rr(x + 1, sy, w - 2, 4, 2);
    cx.fillStyle = 'rgba(0,0,0,.22)';
    for (i = x + 14; i < x + w - 6; i += 14) cx.fillRect(i, sy + 5, 1.5, 6);
    if (p.type === 'move') {
      cx.fillStyle = '#d9fffb';
      cx.beginPath(); cx.moveTo(x + 6, sy + 5); cx.lineTo(x + 11, sy + 2); cx.lineTo(x + 11, sy + 8); cx.fill();
      cx.beginPath(); cx.moveTo(x + w - 6, sy + 5); cx.lineTo(x + w - 11, sy + 2); cx.lineTo(x + w - 11, sy + 8); cx.fill();
    }
    if (p.type === 'crumb') {
      cx.strokeStyle = 'rgba(60,40,20,.7)'; cx.lineWidth = 1.4;
      cx.beginPath();
      cx.moveTo(x + w * 0.3, sy); cx.lineTo(x + w * 0.38, sy + 5); cx.lineTo(x + w * 0.33, sy + 10);
      cx.moveTo(x + w * 0.68, sy); cx.lineTo(x + w * 0.62, sy + 6); cx.lineTo(x + w * 0.7, sy + 10);
      cx.stroke();
    }
  }

  function drawItem(it) {
    var sy = it.y - G.camY + Math.sin(G.t * 3 + it.ph) * 3;
    if (sy < -20 || sy > H + 20) return;
    cx.strokeStyle = '#c9a56a'; cx.lineWidth = 2;
    cx.beginPath(); cx.moveTo(it.x, sy - 14); cx.lineTo(it.x, sy + 14); cx.stroke();
    var cols = ['#ff9ebd', '#fff4e6', '#9ed48a'];
    for (var i = 0; i < 3; i++) {
      cx.fillStyle = cols[i];
      cx.beginPath(); cx.arc(it.x, sy - 8 + i * 8, 5.5, 0, Math.PI * 2); cx.fill();
    }
  }

  function drawNinja() {
    var g = G, n = g.n, sx = n.x, sy = n.y - g.camY, f = n.face || 1, ch = n.charge / MAXC;
    if (sy > H + 60) return;
    cx.save();
    var jit = n.tele ? Math.sin(g.t * 90) * 1.6 : 0;
    cx.translate(sx + jit, sy);
    var sq = n.sq;
    cx.scale(1 / Math.sqrt(sq), sq);
    var fl = Math.sin(g.t * 14) * 3 - n.vy * 0.01;
    cx.strokeStyle = '#ff5d4a'; cx.lineWidth = 3; cx.lineCap = 'round';
    cx.beginPath(); cx.moveTo(-f * 10, -33); cx.quadraticCurveTo(-f * 18, -33 + fl, -f * 25, -30 + fl * 1.6); cx.stroke();
    cx.beginPath(); cx.moveTo(-f * 10, -31); cx.quadraticCurveTo(-f * 17, -29 + fl * 0.6, -f * 23, -25 + fl * 1.3); cx.stroke();
    cx.fillStyle = '#1b2040'; rr(-9, -19, 18, 19, 6);
    cx.fillStyle = '#ff5d4a'; cx.fillRect(-9, -10, 18, 3);
    cx.fillStyle = '#10132b'; cx.fillRect(-9, -3, 7, 3); cx.fillRect(2, -3, 7, 3);
    var hr = 11 * (1 + ch * 0.12);
    cx.fillStyle = '#252c5a'; cx.beginPath(); cx.arc(0, -27, hr, 0, Math.PI * 2); cx.fill();
    if (ch > 0) {
      cx.fillStyle = 'rgba(255,120,100,' + (0.35 + ch * 0.5) + ')';
      cx.beginPath(); cx.arc(-9 - ch * 2, -24, 3 + ch * 3, 0, 7); cx.fill();
      cx.beginPath(); cx.arc(9 + ch * 2, -24, 3 + ch * 3, 0, 7); cx.fill();
    }
    cx.fillStyle = '#f2cfa5'; rr(-8, -31, 16, 8, 3);
    var ex = f * 1.5;
    cx.fillStyle = '#1b1b2a'; cx.strokeStyle = '#1b1b2a'; cx.lineWidth = 1.8; cx.lineCap = 'round';
    if (ch > 0) {
      cx.beginPath(); cx.moveTo(-5 + ex, -29.5); cx.lineTo(-2 + ex, -27.5); cx.lineTo(-5 + ex, -25.5); cx.stroke();
      cx.beginPath(); cx.moveTo(5 + ex, -29.5); cx.lineTo(2 + ex, -27.5); cx.lineTo(5 + ex, -25.5); cx.stroke();
    } else {
      var er = n.tele ? 2.6 : 1.8;
      cx.beginPath(); cx.arc(-3.5 + ex, -27.5, er, 0, 7); cx.fill();
      cx.beginPath(); cx.arc(3.5 + ex, -27.5, er, 0, 7); cx.fill();
    }
    cx.fillStyle = '#ff5d4a'; cx.fillRect(-11, -35, 22, 3);
    cx.restore();
    if (n.charge > 0) {
      var bx = sx - 17, by = sy - 58;
      cx.fillStyle = 'rgba(8,10,28,.85)'; cx.fillRect(bx - 2, by - 2, 38, 10);
      cx.fillStyle = 'hsl(' + Math.round(48 - ch * 48) + ',95%,58%)';
      cx.fillRect(bx, by, 34 * ch, 6);
      cx.fillStyle = '#fff'; cx.fillRect(bx + 34 * (MINC / MAXC) - 0.5, by - 2, 1.5, 10);
      if (ch > 0.85 && Math.floor(g.t * 10) % 2 === 0) txt('暴発注意!', sx, by - 12, 12, '#ff5d4a');
    } else if (n.tele) {
      cx.globalAlpha = 0.6 + 0.4 * Math.sin(g.t * 40);
      txt('ヒ…', sx, sy - 52, 15, '#ffd166');
      cx.globalAlpha = 1;
    }
  }

  function drawTea() {
    var g = G, sy = g.tea - g.camY, t = g.t, i, x;
    if (sy > H + 12) return;
    var gr = cx.createLinearGradient(0, sy, 0, sy + 280);
    gr.addColorStop(0, 'rgba(240,160,60,.94)'); gr.addColorStop(1, 'rgba(120,58,16,.97)');
    cx.fillStyle = gr;
    cx.beginPath(); cx.moveTo(0, H + 14); cx.lineTo(0, sy);
    for (x = 0; x <= W; x += 6) cx.lineTo(x, sy + Math.sin(x * 0.04 + t * 2) * 3 + Math.sin(x * 0.09 - t * 3) * 2);
    cx.lineTo(W, H + 14); cx.closePath(); cx.fill();
    cx.strokeStyle = '#ffd28a'; cx.lineWidth = 2;
    cx.beginPath();
    for (x = 0; x <= W; x += 6) {
      var yy = sy + Math.sin(x * 0.04 + t * 2) * 3 + Math.sin(x * 0.09 - t * 3) * 2;
      if (x === 0) cx.moveTo(x, yy); else cx.lineTo(x, yy);
    }
    cx.stroke();
    cx.fillStyle = 'rgba(255,225,170,.45)';
    for (i = 0; i < 14; i++) {
      var bx = (i * 53) % W, by = sy + 18 + ((i * 37 + t * 30 * (1 + (i % 3) * 0.3)) % 200);
      if (by < H) { cx.beginPath(); cx.arc(bx, by, 2 + (i % 3), 0, 7); cx.fill(); }
    }
    var cxp = W * 0.3 + Math.sin(t * 0.5) * 40, bob = Math.sin(t * 2) * 2;
    cx.fillStyle = '#7ea641'; cx.fillRect(cxp - 2, sy - 14 + bob, 4, 18);
    for (i = 0; i < 8; i++) {
      var ph = (t * 25 + i * 30) % 90;
      cx.fillStyle = 'rgba(255,255,255,' + (0.14 * (1 - ph / 90)) + ')';
      cx.beginPath(); cx.arc((i * 47 + 30) % W + Math.sin(ph * 0.08 + i) * 8, sy - ph, 6 + ph * 0.08, 0, 7); cx.fill();
    }
  }

  function drawFx() {
    var g = G, i;
    for (i = 0; i < g.parts.length; i++) {
      var q = g.parts[i];
      cx.globalAlpha = Math.max(0, q.life / q.max);
      cx.fillStyle = q.col;
      cx.beginPath(); cx.arc(q.x, q.y - g.camY, q.r, 0, 7); cx.fill();
    }
    cx.globalAlpha = 1;
    for (i = 0; i < g.pops.length; i++) {
      var o = g.pops[i], k = o.t / o.life;
      cx.globalAlpha = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
      var sc = k < 0.15 ? 0.6 + k / 0.15 * 0.6 : 1.2 - Math.min(0.2, (k - 0.15) * 0.4);
      txt(o.text, o.x, o.y - g.camY, o.size * sc, o.col, 'center', true);
    }
    cx.globalAlpha = 1;
  }

  function drawHUD() {
    var g = G;
    txt('高さ ' + Math.floor(g.maxH / 30) + 'm', 14, 20, 17, '#f4eddc', 'left');
    txt('団子 ×' + g.dango, W - 14, 20, 17, '#ffd166', 'right');
    txt('BEST ' + best, W / 2, 20, 12, '#a3aacd', 'center');
    if (state === 'play' && g.t < 6 && g.hics < 3) {
      cx.globalAlpha = Math.min(1, (6 - g.t));
      txt('息を止めて力をためよう', W / 2, 58, 14, '#f4eddc', 'center');
      txt('ヒックは待てば勝手に来る', W / 2, 80, 12, '#a3aacd', 'center');
      cx.globalAlpha = 1;
    }
    var near = g.tea - g.n.y;
    if (state === 'play' && near < 150) {
      var a = 0.25 + 0.2 * Math.sin(g.t * 10);
      var wg = cx.createLinearGradient(0, H - 120, 0, H);
      wg.addColorStop(0, 'rgba(255,93,74,0)'); wg.addColorStop(1, 'rgba(255,93,74,' + a + ')');
      cx.fillStyle = wg; cx.fillRect(0, H - 120, W, 120);
    }
  }

  function render() {
    var g = G, i;
    cx.save();
    var s = g.shake * (reduce ? 0.25 : 1);
    if (s > 0) cx.translate((Math.random() - 0.5) * s * 2, (Math.random() - 0.5) * s * 2);
    drawBG();
    drawWalls();
    for (i = 0; i < g.plats.length; i++) drawPlat(g.plats[i]);
    for (i = 0; i < g.items.length; i++) drawItem(g.items[i]);
    drawNinja();
    drawTea();
    drawFx();
    cx.restore();
    drawHUD();
  }

  /* ---------- loop ---------- */
  function frame(ts) {
    var dt = Math.min(0.033, (ts - last) / 1000 || 0);
    last = ts;
    if (state === 'play') update(dt);
    else if (state === 'dying') updateDying(dt);
    else G.t += dt;
    render();
    requestAnimationFrame(frame);
  }

  /* ---------- input ---------- */
  window.addEventListener('keydown', function (e) {
    var k = e.key;
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') { inp.kl = true; e.preventDefault(); }
    else if (k === 'ArrowRight' || k === 'd' || k === 'D') { inp.kr = true; e.preventDefault(); }
    else if (k === ' ' || k === 'Spacebar' || k === 'ArrowDown' || k === 's' || k === 'S') {
      e.preventDefault();
      if (state === 'play') { if (!holdLock) inp.kh = true; }
      else if (!e.repeat) startGame(true);
    } else if (k === 'Enter' && state !== 'play' && !e.repeat) {
      startGame(false);
    }
  });
  window.addEventListener('keyup', function (e) {
    var k = e.key;
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') inp.kl = false;
    else if (k === 'ArrowRight' || k === 'd' || k === 'D') inp.kr = false;
    else if (k === ' ' || k === 'Spacebar' || k === 'ArrowDown' || k === 's' || k === 'S') { inp.kh = false; holdLock = false; }
  });
  window.addEventListener('blur', function () {
    inp.kl = inp.kr = inp.kh = inp.bl = inp.br = inp.bh = false; holdLock = false;
  });

  function bindPad(id, key) {
    var el = document.getElementById(id);
    function on(e) {
      e.preventDefault();
      try { el.setPointerCapture(e.pointerId); } catch (_) {}
      inp[key] = true; el.classList.add('on');
      if (audio && audio.state === 'suspended') { try { audio.resume(); } catch (_) {} }
    }
    function off() { inp[key] = false; el.classList.remove('on'); }
    el.addEventListener('pointerdown', on);
    el.addEventListener('pointerup', off);
    el.addEventListener('pointercancel', off);
    el.addEventListener('lostpointercapture', off);
    el.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }
  bindPad('bL', 'bl'); bindPad('bR', 'br'); bindPad('bH', 'bh');

  document.getElementById('goStart').addEventListener('click', function () { startGame(false); this.blur(); });
  document.getElementById('goRetry').addEventListener('click', function () { startGame(false); this.blur(); });
  var sndBtn = document.getElementById('snd');
  sndBtn.addEventListener('click', function () {
    soundOn = !soundOn;
    sndBtn.setAttribute('aria-pressed', soundOn ? 'true' : 'false');
    sndBtn.blur();
  });

  try { if (document.fonts && document.fonts.load) { document.fonts.load('20px "Dela Gothic One"', 'ヒック'); document.fonts.load('900 16px "Zen Maru Gothic"', '高さ団子'); } } catch (e) {}

  newGame();
  requestAnimationFrame(frame);
})();