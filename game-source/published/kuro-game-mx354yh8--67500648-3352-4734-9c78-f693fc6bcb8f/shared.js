// LOGIC START
const EMPTY = 0, BLACK = 1, WHITE = 2;
const DIRS = [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
const opp = p => 3 - p;

function newBoard() {
  const b = new Array(64).fill(EMPTY);
  b[27] = WHITE; b[36] = WHITE; b[28] = BLACK; b[35] = BLACK;
  return b;
}

function flipsFor(b, i, p) {
  if (b[i] !== EMPTY) return [];
  const r = i >> 3, c = i & 7, out = [];
  for (const [dr, dc] of DIRS) {
    let rr = r + dr, cc = c + dc;
    const line = [];
    while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && b[rr * 8 + cc] === opp(p)) {
      line.push(rr * 8 + cc); rr += dr; cc += dc;
    }
    if (line.length && rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && b[rr * 8 + cc] === p) {
      for (const k of line) out.push(k);
    }
  }
  return out;
}

function legalMoves(b, p) {
  const m = [];
  for (let i = 0; i < 64; i++) if (b[i] === EMPTY && flipsFor(b, i, p).length) m.push(i);
  return m;
}

function applyMove(b, i, p) {
  const f = flipsFor(b, i, p);
  const nb = b.slice();
  nb[i] = p;
  for (const k of f) nb[k] = p;
  return { board: nb, flips: f };
}

function count(b) {
  const k = [0, 0, 0];
  for (const v of b) k[v]++;
  return k;
}

const W = [
  100, -20, 10,  5,  5, 10, -20, 100,
  -20, -50, -2, -2, -2, -2, -50, -20,
   10,  -2,  1,  1,  1,  1,  -2,  10,
    5,  -2,  1,  0,  0,  1,  -2,   5,
    5,  -2,  1,  0,  0,  1,  -2,   5,
   10,  -2,  1,  1,  1,  1,  -2,  10,
  -20, -50, -2, -2, -2, -2, -50, -20,
  100, -20, 10,  5,  5, 10, -20, 100
];

function evalBoard(b, me) {
  let s = 0;
  for (let i = 0; i < 64; i++) {
    if (b[i] === me) s += W[i];
    else if (b[i] === opp(me)) s -= W[i];
  }
  s += 6 * (legalMoves(b, me).length - legalMoves(b, opp(me)).length);
  return s;
}

function search(b, p, me, depth, alpha, beta) {
  const moves = legalMoves(b, p);
  if (!moves.length) {
    if (!legalMoves(b, opp(p)).length) {
      const c = count(b);
      return (c[me] - c[opp(me)]) * 1000;
    }
    return search(b, opp(p), me, depth, alpha, beta);
  }
  if (depth === 0) return evalBoard(b, me);
  moves.sort((x, y) => W[y] - W[x]);
  if (p === me) {
    let best = -Infinity;
    for (const m of moves) {
      const v = search(applyMove(b, m, p).board, opp(p), me, depth - 1, alpha, beta);
      if (v > best) best = v;
      if (best > alpha) alpha = best;
      if (alpha >= beta) break;
    }
    return best;
  }
  let best = Infinity;
  for (const m of moves) {
    const v = search(applyMove(b, m, p).board, opp(p), me, depth - 1, alpha, beta);
    if (v < best) best = v;
    if (best < beta) beta = best;
    if (alpha >= beta) break;
  }
  return best;
}

// level 0: random, 1: two moves ahead, 2: four moves ahead (exact near the end)
function chooseMove(b, p, level) {
  const moves = legalMoves(b, p);
  if (!moves.length) return -1;
  if (level === 0) return moves[Math.floor(Math.random() * moves.length)];
  const empties = count(b)[EMPTY];
  let depth = level === 1 ? 2 : 4;
  if (level === 2 && empties <= 8) depth = empties;
  let bestScore = -Infinity, best = [];
  for (const m of moves) {
    const v = search(applyMove(b, m, p).board, opp(p), p, depth - 1, -Infinity, Infinity) + Math.random() * 0.01;
    if (v > bestScore) { bestScore = v; best = [m]; }
  }
  return best[0];
}
// LOGIC END

const $ = s => document.querySelector(s);
const boardEl = $('#board');
const cells = [];
let state = null;
let timer = null;
const cfg = { level: 1, human: BLACK };

function coord(i) { return 'ABCDEFGH'[i & 7] + ((i >> 3) + 1); }
function colorName(p) { return p === BLACK ? '黒' : '白'; }

for (let i = 0; i < 64; i++) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'cell';
  btn.dataset.i = i;
  const disc = document.createElement('span');
  disc.className = 'disc';
  btn.appendChild(disc);
  btn.addEventListener('click', () => onCell(i));
  boardEl.appendChild(btn);
  cells.push({ btn, disc });
}

function newGame() {
  clearTimeout(timer);
  cfg.level = +document.querySelector('input[name=level]:checked').value;
  cfg.human = +document.querySelector('input[name=side]:checked').value;
  state = { board: newBoard(), turn: BLACK, history: [], last: -1, lastBy: 0, over: false, busy: false, note: '' };
  render(new Set(), -1);
  step();
}

function onCell(i) {
  if (!state || state.over || state.busy || state.turn !== cfg.human) return;
  if (!flipsFor(state.board, i, state.turn).length) return;
  play(i);
}

function play(i) {
  const p = state.turn;
  const res = applyMove(state.board, i, p);
  state.history.push({ board: state.board, turn: p, last: state.last, lastBy: state.lastBy });
  state.board = res.board;
  state.last = i;
  state.lastBy = p;
  const next = opp(p);
  state.note = '';
  if (legalMoves(state.board, next).length) {
    state.turn = next;
  } else if (legalMoves(state.board, p).length) {
    state.turn = p;
    state.note = (next === cfg.human ? 'あなた' : 'CPU') + 'は置ける場所がないのでパスしました。';
  } else {
    state.over = true;
  }
  render(new Set(res.flips), i);
  step();
}

function step() {
  if (state.over) { state.busy = false; return; }
  if (state.turn !== cfg.human) {
    state.busy = true;
    const mine = state;
    timer = setTimeout(() => {
      if (state !== mine) return;
      const m = chooseMove(state.board, state.turn, cfg.level);
      state.busy = false;
      play(m);
    }, 550);
  } else {
    state.busy = false;
  }
  updateControls();
}

function undo() {
  if (!state || state.busy) return;
  let idx = -1;
  for (let k = state.history.length - 1; k >= 0; k--) {
    if (state.history[k].turn === cfg.human) { idx = k; break; }
  }
  if (idx < 0) return;
  clearTimeout(timer);
  const e = state.history[idx];
  state.history.length = idx;
  state.board = e.board; state.turn = e.turn; state.last = e.last; state.lastBy = e.lastBy;
  state.over = false; state.busy = false; state.note = '';
  render(new Set(), -1);
  step();
}

function render(flipped, placed) {
  const showHint = $('#hint').checked && !state.over && state.turn === cfg.human && !state.busy;
  const legal = new Set(state.over ? [] : legalMoves(state.board, state.turn));
  for (let i = 0; i < 64; i++) {
    const { btn, disc } = cells[i];
    const v = state.board[i];
    const cls = v === BLACK ? 'b' : v === WHITE ? 'w' : '';
    disc.className = 'disc' + (cls ? ' ' + cls : '');
    if (cls && (i === placed || flipped.has(i))) {
      void disc.offsetWidth;
      disc.className += i === placed ? ' pop' : ' flip';
    }
    const humanTurn = !state.over && state.turn === cfg.human && !state.busy;
    const canPlay = humanTurn && legal.has(i);
    btn.classList.toggle('legal', canPlay);
    btn.classList.toggle('hint', canPlay && showHint);
    btn.classList.toggle('last', i === state.last);
    btn.disabled = false;
    btn.setAttribute('aria-label', coord(i) + ' ' + (v === BLACK ? '黒' : v === WHITE ? '白' : (canPlay ? '置ける' : '空')));
  }
  const c = count(state.board);
  const cpu = opp(cfg.human);
  $('#n-you').textContent = c[cfg.human];
  $('#n-cpu').textContent = c[cpu];
  $('#chip-you').className = 'chip ' + (cfg.human === BLACK ? 'b' : 'w');
  $('#chip-cpu').className = 'chip ' + (cpu === BLACK ? 'b' : 'w');
  $('#who-you').textContent = 'あなた(' + colorName(cfg.human) + ')';
  $('#who-cpu').textContent = 'CPU(' + colorName(cpu) + ')';
  $('#sc-you').classList.toggle('active', !state.over && state.turn === cfg.human);
  $('#sc-cpu').classList.toggle('active', !state.over && state.turn !== cfg.human);

  const st = $('#status');
  st.classList.toggle('over', state.over);
  let main, sub = '';
  if (state.over) {
    const a = c[cfg.human], b = c[cpu];
    main = a > b ? 'あなたの勝ちです' : a < b ? 'CPUの勝ちです' : '引き分けです';
    sub = '最終スコア ' + a + ' 対 ' + b + '。';
  } else if (state.turn === cfg.human) {
    main = 'あなたの番です(' + colorName(cfg.human) + ')';
  } else {
    main = 'CPUが考えています…';
  }
  if (!state.over && state.note) sub = state.note;
  else if (state.last >= 0) sub += (sub ? ' ' : '') + '直前の手: ' + (state.lastBy === cfg.human ? 'あなた' : 'CPU') + ' ' + coord(state.last);
  st.innerHTML = '';
  const s1 = document.createElement('strong'); s1.textContent = main;
  const s2 = document.createElement('span'); s2.textContent = sub || '黒が先に打ちます。';
  st.append(s1, s2);
  updateControls();
}

function updateControls() {
  const hasUndo = state.history.some(e => e.turn === cfg.human);
  $('#undo').disabled = !hasUndo || state.busy;
}

$('#new').addEventListener('click', newGame);
$('#undo').addEventListener('click', undo);
$('#hint').addEventListener('change', () => { render(new Set(), -1); });

newGame();