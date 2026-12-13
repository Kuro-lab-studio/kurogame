(function () {
  var W = 480, H = 480, R = 13, SPEED = 3.1, DAY = 600, GRACE = 60, HIT = 21, PICK = 22;
  var WD = ['月', '火', '水', '木', '金', '土', '日'];
  var DISPLAY = '"Dela Gothic One", "Hiragino Maru Gothic ProN", sans-serif';
  var canvas = document.getElementById('cv');
  var ctx = canvas.getContext('2d');
  var dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = W * dpr; canvas.height = H * dpr;

  var root = getComputedStyle(document.documentElement);
  function tok(n) { return root.getPropertyValue(n).trim(); }
  var C = { paper: tok('--paper'), line: tok('--line'), ink: tok('--ink'), me: tok('--me'), ghost: tok('--ghost'), rice: tok('--rice'), sub: tok('--sub') };

  var el = {
    day: document.getElementById('day'), score: document.getElementById('score'), best: document.getElementById('best'),
    bar: document.getElementById('bar'), ov: document.getElementById('ov'), ovTitle: document.getElementById('ovTitle'),
    ovBody: document.getElementById('ovBody'), ovStats: document.getElementById('ovStats'), ovBtn: document.getElementById('ovBtn'),
    ovNote: document.getElementById('ovNote')
  };

  var best = 0;
  try { best = parseInt(localStorage.getItem('kinou-best') || '0', 10) || 0; } catch (e) { best = 0; }

  var state = 'title', day = 1, score = 0, frame = 0;
  var ghosts = [], rec = [], items = [], parts = [];
  var player = { x: W / 2, y: H / 2, fx: 0, fy: 1 };
  var canStart = true;

  function dayLabel(n) {
    var wk = Math.floor((n - 1) / 7) + 1;
    return WD[(n - 1) % 7] + '曜日' + (wk > 1 ? '・第' + wk + '週' : '');
  }

  /* ---------- input ---------- */
  var stick = { x: 0, y: 0 }, ptr = null, keys = {};
  canvas.addEventListener('pointerdown', function (e) {
    ptr = { id: e.pointerId, ox: e.clientX, oy: e.clientY };
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    stick.x = 0; stick.y = 0;
  });
  canvas.addEventListener('pointermove', function (e) {
    if (!ptr || e.pointerId !== ptr.id) return;
    var dx = e.clientX - ptr.ox, dy = e.clientY - ptr.oy, l = Math.hypot(dx, dy), max = 36;
    if (l > max) { ptr.ox += dx / l * (l - max); ptr.oy += dy / l * (l - max); dx = dx / l * max; dy = dy / l * max; l = max; }
    if (l < 6) { stick.x = 0; stick.y = 0; } else { stick.x = dx / max; stick.y = dy / max; }
  });
  function release(e) { if (ptr && e.pointerId === ptr.id) { ptr = null; stick.x = 0; stick.y = 0; } }
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  window.addEventListener('keydown', function (e) {
    var k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].indexOf(k) >= 0) e.preventDefault();
    keys[k] = true;
    if (state !== 'play' && (k === 'enter' || k === ' ') && canStart) startGame();
  });
  window.addEventListener('keyup', function (e) { keys[e.key.toLowerCase()] = false; });
  window.addEventListener('blur', function () { keys = {}; });

  /* ---------- game ---------- */
  function spawnItem() {
    var x, y, ok = false, tries = 0;
    if (ghosts.length && Math.random() < 0.6) {
      var lo = frame + 80;
      if (lo < DAY - 1) {
        var g = ghosts[Math.floor(Math.random() * ghosts.length)];
        var f = lo + Math.floor(Math.random() * (DAY - lo));
        x = g.rec[2 * f]; y = g.rec[2 * f + 1];
        ok = Math.hypot(x - player.x, y - player.y) > 70;
      }
    }
    while (!ok && tries < 40) {
      tries++;
      x = 30 + Math.random() * (W - 60); y = 30 + Math.random() * (H - 60);
      ok = Math.hypot(x - player.x, y - player.y) > 90;
    }
    items.push({ x: x, y: y, ph: Math.random() * 6.28 });
  }

  function resetDay() {
    player = { x: W / 2, y: H / 2, fx: 0, fy: 1 };
    rec = []; frame = 0; items = []; parts = [];
    for (var i = 0; i < 5; i++) spawnItem();
  }

  function startGame() {
    day = 1; score = 0; ghosts = [];
    resetDay();
    state = 'play';
    el.ov.hidden = true;
  }

  function endDay() {
    ghosts.push({ rec: rec, day: day });
    day++;
    resetDay();
  }

  function gameOver(g) {
    state = 'over';
    var done = day - 1;
    var isBest = score > best;
    if (isBest) { best = score; try { localStorage.setItem('kinou-best', String(best)); } catch (e) {} }
    var lines = ['', '昨日のオレは、思ったより足が速い。', '過去のオレが、今のオレを完全に把握している。', '同じ道を通ったのが運の尽き。', 'もはや満員電車のようなオレ。', '一週間分のオレに囲まれた。', '来週のオレに期待しよう。'];
    el.ovTitle.textContent = '捕まった';
    el.ovBody.textContent = WD[(g.day - 1) % 7] + '曜日のオレに追いつかれた。' + lines[Math.min(done, lines.length - 1)];
    el.ovStats.hidden = false;
    el.ovStats.textContent = 'おにぎり ' + score + '個 ・ 生き延びた日 ' + done + '日' + (isBest ? ' ・ ベスト更新' : '');
    el.ovBtn.textContent = 'もう一回起きる';
    el.ovNote.textContent = 'Enter キーでも再開できる';
    el.ov.hidden = false;
    canStart = false; el.ovBtn.disabled = true;
    setTimeout(function () { canStart = true; el.ovBtn.disabled = false; el.ovBtn.focus(); }, 700);
  }
  el.ovBtn.addEventListener('click', function () { if (state !== 'play' && canStart) startGame(); });

  function step() {
    var ax = stick.x + ((keys['arrowright'] || keys['d']) ? 1 : 0) - ((keys['arrowleft'] || keys['a']) ? 1 : 0);
    var ay = stick.y + ((keys['arrowdown'] || keys['s']) ? 1 : 0) - ((keys['arrowup'] || keys['w']) ? 1 : 0);
    var l = Math.hypot(ax, ay);
    if (l > 1) { ax /= l; ay /= l; l = 1; }
    player.x = Math.max(R, Math.min(W - R, player.x + ax * SPEED));
    player.y = Math.max(R, Math.min(H - R, player.y + ay * SPEED));
    if (l > 0.05) { player.fx += (ax / l - player.fx) * 0.3; player.fy += (ay / l - player.fy) * 0.3; }
    rec.push(player.x, player.y);

    if (frame >= GRACE) {
      for (var i = 0; i < ghosts.length; i++) {
        var g = ghosts[i];
        if (Math.hypot(g.rec[2 * frame] - player.x, g.rec[2 * frame + 1] - player.y) < HIT) { gameOver(g); return; }
      }
    }
    for (var j = 0; j < items.length; j++) {
      var it = items[j];
      if (Math.hypot(it.x - player.x, it.y - player.y) < PICK) {
        score++;
        for (var k = 0; k < 9; k++) {
          var a = Math.random() * 6.28, s = 1 + Math.random() * 2.2;
          parts.push({ x: it.x, y: it.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 24 });
        }
        items.splice(j, 1); j--;
        spawnItem();
      }
    }
    for (var p = parts.length - 1; p >= 0; p--) {
      var q = parts[p]; q.x += q.vx; q.y += q.vy; q.vx *= 0.92; q.vy *= 0.92; q.life--;
      if (q.life <= 0) parts.splice(p, 1);
    }
    frame++;
    if (frame >= DAY) endDay();
  }

  /* ---------- drawing ---------- */
  function blob(x, y, fill, alpha, sleepy) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.beginPath(); ctx.arc(x, y, R, 0, 6.2832);
    ctx.fillStyle = fill; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = C.ink; ctx.stroke();
    ctx.fillStyle = C.ink; ctx.strokeStyle = C.ink;
    if (sleepy) {
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x - 7, y - 2); ctx.lineTo(x - 2, y - 2); ctx.moveTo(x + 2, y - 2); ctx.lineTo(x + 7, y - 2); ctx.stroke();
    } else {
      var ex = player.fx * 2, ey = player.fy * 2;
      ctx.beginPath(); ctx.arc(x - 4.5 + ex, y - 2 + ey, 2.2, 0, 6.2832); ctx.arc(x + 4.5 + ex, y - 2 + ey, 2.2, 0, 6.2832); ctx.fill();
    }
    ctx.restore();
  }

  function onigiri(x, y) {
    ctx.save(); ctx.translate(x, y);
    ctx.beginPath(); ctx.moveTo(0, -13); ctx.lineTo(13, 9); ctx.quadraticCurveTo(13, 13, 9, 13);
    ctx.lineTo(-9, 13); ctx.quadraticCurveTo(-13, 13, -13, 9); ctx.closePath();
    ctx.fillStyle = C.rice; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = C.ink; ctx.stroke();
    ctx.fillStyle = C.ink; ctx.fillRect(-6, 4, 12, 8);
    ctx.restore();
  }

  function draw(t) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = C.paper; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = C.line; ctx.lineWidth = 1; ctx.beginPath();
    for (var gx = 40; gx < W; gx += 40) { ctx.moveTo(gx + .5, 0); ctx.lineTo(gx + .5, H); }
    for (var gy = 40; gy < H; gy += 40) { ctx.moveTo(0, gy + .5); ctx.lineTo(W, gy + .5); }
    ctx.stroke();
    // bed (spawn point)
    ctx.strokeStyle = C.sub; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.arc(W / 2, H / 2, 24, 0, 6.2832); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = C.sub; ctx.font = '500 11px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('起床', W / 2, H / 2 + 40);

    var f = Math.max(0, frame - 1);
    for (var i = 0; i < items.length; i++) onigiri(items[i].x, items[i].y + Math.sin(t / 220 + items[i].ph) * 2);
    for (var p = 0; p < parts.length; p++) {
      ctx.globalAlpha = parts[p].life / 24; ctx.fillStyle = C.me;
      ctx.beginPath(); ctx.arc(parts[p].x, parts[p].y, 3, 0, 6.2832); ctx.fill();
    }
    ctx.globalAlpha = 1;

    var harmless = frame < GRACE && state === 'play';
    for (var g = 0; g < ghosts.length; g++) {
      var gr = ghosts[g].rec;
      for (var k = 8; k >= 1; k--) {
        var tf = f - k * 5;
        if (tf < 0) continue;
        ctx.globalAlpha = 0.28 - k * 0.028; ctx.fillStyle = C.ghost;
        ctx.beginPath(); ctx.arc(gr[2 * tf], gr[2 * tf + 1], R - k * 0.8, 0, 6.2832); ctx.fill();
      }
      ctx.globalAlpha = 1;
      var alpha = harmless ? (Math.floor(t / 120) % 2 ? 0.25 : 0.6) : 0.85;
      var gxp = gr[2 * f], gyp = gr[2 * f + 1];
      blob(gxp, gyp, C.ghost, alpha, true);
      ctx.save(); ctx.globalAlpha = 0.9; ctx.fillStyle = C.ink; ctx.font = '700 11px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(WD[(ghosts[g].day - 1) % 7], gxp, gyp - R - 5); ctx.restore();
    }

    if (rec.length) {
      for (var m = 1; m <= 6; m++) {
        var pf = f - m * 4; if (pf < 0) continue;
        ctx.globalAlpha = 0.3 - m * 0.04; ctx.fillStyle = C.me;
        ctx.beginPath(); ctx.arc(rec[2 * pf], rec[2 * pf + 1], 4, 0, 6.2832); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    blob(player.x, player.y, C.me, 1, false);

    if (state === 'play' && frame < GRACE) {
      ctx.save();
      ctx.globalAlpha = 1 - frame / GRACE;
      ctx.textAlign = 'center'; ctx.fillStyle = C.ink;
      ctx.font = '34px ' + DISPLAY; ctx.fillText(dayLabel(day), W / 2, 96);
      ctx.font = '700 14px sans-serif';
      ctx.fillText(ghosts.length ? '過去の' + ghosts.length + '人のオレが追ってくる' : 'まずは一人。のんびり集めよう', W / 2, 124);
      ctx.restore();
    }
  }

  function hud() {
    el.day.innerHTML = '';
    el.day.appendChild(document.createTextNode(dayLabel(day).split('・')[0]));
    var sp = document.createElement('span');
    sp.textContent = (dayLabel(day).split('・')[1] || '') + (ghosts.length ? ' 追手 ' + ghosts.length + '人' : '');
    el.day.appendChild(sp);
    el.score.textContent = String(score);
    el.best.textContent = 'ベスト ' + best + '個';
    el.bar.style.transform = 'scaleX(' + (state === 'title' ? 1 : Math.max(0, 1 - frame / DAY)) + ')';
  }

  var last = 0, acc = 0, STEP = 1000 / 60, lastHud = '';
  function loop(t) {
    if (!last) last = t;
    acc += Math.min(100, t - last); last = t;
    if (state === 'play') {
      while (acc >= STEP) { step(); acc -= STEP; if (state !== 'play') break; }
    } else { acc = 0; }
    draw(t);
    var key = state + day + score + ghosts.length + Math.floor(frame / 6) + best;
    if (key !== lastHud) { lastHud = key; hud(); }
    requestAnimationFrame(loop);
  }
  document.addEventListener('visibilitychange', function () { last = 0; });

  resetDay(); hud();
  requestAnimationFrame(loop);
  el.ovBtn.focus();
})();