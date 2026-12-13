const __kuroSend=(level,args)=>{try{parent.postMessage({type:'kuro-studio-console',level:level,values:Array.from(args).map(v=>{try{return typeof v==='string'?v:JSON.stringify(v)}catch(_){return String(v)}})},'*')}catch(_){}};['log','info','warn','error'].forEach(level=>{const base=console[level].bind(console);console[level]=(...args)=>{base(...args);__kuroSend(level,args)}});window.addEventListener('error',function(e){try{parent.postMessage({type:'kuro-studio-error',message:e.message},'*')}catch(_){}});
// ブロックの鮮やかなカラーパレット（白背景でもくっきり見える色）
        const BLOCK_COLORS = [
            ['#06b6d4', '#0284c7'], // シアン
            ['#3b82f6', '#1d4ed8'], // ブルー
            ['#a855f7', '#7e22ce'], // パープル
            ['#ec4899', '#be185d'], // ピンク
            ['#f59e0b', '#b45309'], // アンバー
            ['#10b981', '#047857']  // エメラルド
        ];

        class SoundEngine {
            constructor() {
                this.ctx = null;
                this.muted = false;
            }
            init() {
                try {
                    if (!this.ctx) {
                        const AudioCtx = window.AudioContext || window.webkitAudioContext;
                        if (AudioCtx) this.ctx = new AudioCtx();
                    }
                    if (this.ctx && this.ctx.state === 'suspended') {
                        this.ctx.resume();
                    }
                } catch (e) {
                    console.warn('Audio init skipped:', e);
                }
            }
            playPlace() {
                if (this.muted || !this.ctx) return;
                try {
                    const osc = this.ctx.createOscillator();
                    const gain = this.ctx.createGain();
                    osc.frequency.setValueAtTime(240, this.ctx.currentTime);
                    osc.frequency.exponentialRampToValueAtTime(480, this.ctx.currentTime + 0.08);
                    gain.gain.setValueAtTime(0.25, this.ctx.currentTime);
                    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.08);
                    osc.connect(gain);
                    gain.connect(this.ctx.destination);
                    osc.start();
                    osc.stop(this.ctx.currentTime + 0.08);
                } catch (e) {}
            }
            playClear(combo = 1) {
                if (this.muted || !this.ctx) return;
                try {
                    const now = this.ctx.currentTime;
                    [261.63, 329.63, 392.00, 523.25, 659.25].forEach((freq, idx) => {
                        const osc = this.ctx.createOscillator();
                        const gain = this.ctx.createGain();
                        osc.frequency.setValueAtTime(freq * (1 + Math.min(combo, 5) * 0.08), now + idx * 0.04);
                        gain.gain.setValueAtTime(0.25, now + idx * 0.04);
                        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.04 + 0.22);
                        osc.connect(gain);
                        gain.connect(this.ctx.destination);
                        osc.start(now + idx * 0.04);
                        osc.stop(now + idx * 0.04 + 0.22);
                    });
                } catch (e) {}
            }
            playGameOver() {
                if (this.muted || !this.ctx) return;
                try {
                    const now = this.ctx.currentTime;
                    [300, 240, 180, 120].forEach((freq, idx) => {
                        const osc = this.ctx.createOscillator();
                        const gain = this.ctx.createGain();
                        osc.type = 'sawtooth';
                        osc.frequency.setValueAtTime(freq, now + idx * 0.14);
                        gain.gain.setValueAtTime(0.2, now + idx * 0.14);
                        gain.gain.exponentialRampToValueAtTime(0.01, now + idx * 0.14 + 0.22);
                        osc.connect(gain);
                        gain.connect(this.ctx.destination);
                        osc.start(now + idx * 0.14);
                        osc.stop(now + idx * 0.14 + 0.22);
                    });
                } catch (e) {}
            }
        }

        const audio = new SoundEngine();

        // パーティクル演出
        const particleCanvas = document.getElementById('particleCanvas');
        const pCtx = particleCanvas.getContext('2d');
        let particles = [];

        function resizeCanvas() {
            particleCanvas.width = window.innerWidth;
            particleCanvas.height = window.innerHeight;
        }
        window.addEventListener('resize', resizeCanvas);
        resizeCanvas();

        function createParticles(x, y, colorHex, count = 20) {
            for (let i = 0; i < count; i++) {
                const angle = Math.random() * Math.PI * 2;
                const speed = Math.random() * 10 + 3;
                particles.push({
                    x, y,
                    vx: Math.cos(angle) * speed,
                    vy: Math.sin(angle) * speed,
                    radius: Math.random() * 5 + 2,
                    color: colorHex,
                    alpha: 1,
                    decay: Math.random() * 0.025 + 0.015,
                    gravity: 0.25
                });
            }
        }

        function updateParticles() {
            pCtx.clearRect(0, 0, particleCanvas.width, particleCanvas.height);
            for (let i = particles.length - 1; i >= 0; i--) {
                const p = particles[i];
                p.x += p.vx;
                p.y += p.vy;
                p.vy += p.gravity;
                p.alpha -= p.decay;
                if (p.alpha <= 0) {
                    particles.splice(i, 1);
                    continue;
                }
                pCtx.save();
                pCtx.globalAlpha = p.alpha;
                pCtx.fillStyle = p.color;
                pCtx.beginPath();
                pCtx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
                pCtx.fill();
                pCtx.restore();
            }
            requestAnimationFrame(updateParticles);
        }
        requestAnimationFrame(updateParticles);

        // ゲーム状態変数
        const BOARD_SIZE = 8;
        let boardState = Array(BOARD_SIZE).fill(null).map(() => Array(BOARD_SIZE).fill(null));
        let score = 0;
        let comboStreak = 0;
        let feverGauge = 0;
        let isFever = false;
        let feverTimer = null;
        let shuffleLeft = 3;
        let highScore = 0;
        try {
            highScore = parseInt(localStorage.getItem('block_blast_highscore') || '0', 10) || 0;
        } catch (e) {}
        let handShapes = [null, null, null];

        const SHAPES = [
            { matrix: [[1]], colorIdx: 0 },
            { matrix: [[1, 1]], colorIdx: 1 },
            { matrix: [[1], [1]], colorIdx: 1 },
            { matrix: [[1, 1, 1]], colorIdx: 2 },
            { matrix: [[1], [1], [1]], colorIdx: 2 },
            { matrix: [[1, 1, 1, 1]], colorIdx: 3 },
            { matrix: [[1], [1], [1], [1]], colorIdx: 3 },
            { matrix: [[1, 1], [1, 1]], colorIdx: 4 },
            { matrix: [[1, 1, 1], [1, 1, 1], [1, 1, 1]], colorIdx: 5 },
            { matrix: [[1, 0], [1, 0], [1, 1]], colorIdx: 0 },
            { matrix: [[0, 1], [0, 1], [1, 1]], colorIdx: 2 },
            { matrix: [[1, 1, 1], [1, 0, 0]], colorIdx: 4 },
            { matrix: [[1, 1, 1], [0, 0, 1]], colorIdx: 3 },
            { matrix: [[1, 1, 1], [0, 1, 0]], colorIdx: 1 }
        ];

        const boardEl = document.getElementById('board');
        const boardWrapper = document.getElementById('boardWrapper');
        const comboContainer = document.getElementById('comboContainer');
        const scoreDisplay = document.getElementById('scoreDisplay');
        const highScoreDisplay = document.getElementById('highScoreDisplay');
        const feverBar = document.getElementById('feverBar');
        const feverBadge = document.getElementById('feverBadge');
        const shuffleCountEl = document.getElementById('shuffleCount');

        highScoreDisplay.textContent = highScore;

        function getTileGradient(colorIdx) {
            const pair = BLOCK_COLORS[colorIdx % BLOCK_COLORS.length];
            return `linear-gradient(135deg, ${pair[0]}, ${pair[1]})`;
        }

        function updateFeverUI() {
            feverBar.style.width = `${feverGauge}%`;
        }

        function triggerFeverMode() {
            if (isFever) return;
            isFever = true;
            feverBadge.classList.remove('hidden');
            boardEl.classList.add('fever-mode');

            let timeLeft = 10;
            if (feverTimer) clearInterval(feverTimer);
            feverTimer = setInterval(() => {
                timeLeft--;
                feverGauge = (timeLeft / 10) * 100;
                if (timeLeft <= 0) {
                    isFever = false;
                    feverBadge.classList.add('hidden');
                    boardEl.classList.remove('fever-mode');
                    clearInterval(feverTimer);
                }
                updateFeverUI();
            }, 400);
        }

        function showScorePopup(x, y, points) {
            const popup = document.createElement('div');
            popup.className = 'score-popup text-xl font-black';
            popup.style.left = `${x}px`;
            popup.style.top = `${y}px`;
            popup.textContent = `+${points}`;
            document.body.appendChild(popup);
            setTimeout(() => popup.remove(), 800);
        }

        function vibrateDevice(ms = 30) {
            if (navigator.vibrate) {
                try { navigator.vibrate(ms); } catch (e) {}
            }
        }

        document.getElementById('btnShuffle').addEventListener('click', () => {
            if (shuffleLeft > 0) {
                shuffleLeft--;
                shuffleCountEl.textContent = shuffleLeft;
                for (let i = 0; i < 3; i++) {
                    handShapes[i] = JSON.parse(JSON.stringify(SHAPES[Math.floor(Math.random() * SHAPES.length)]));
                }
                audio.init();
                vibrateDevice(40);
                renderHandArea();
                checkGameOver();
            }
        });

        // 8x8 マス目の生成
        function initBoardUI() {
            boardEl.innerHTML = '';
            for (let r = 0; r < BOARD_SIZE; r++) {
                for (let c = 0; c < BOARD_SIZE; c++) {
                    const cell = document.createElement('div');
                    cell.className = 'cell';
                    cell.dataset.row = r;
                    cell.dataset.col = c;
                    boardEl.appendChild(cell);
                }
            }
        }

        // ボード上のブロック描画
        function renderBoard() {
            for (let r = 0; r < BOARD_SIZE; r++) {
                for (let c = 0; c < BOARD_SIZE; c++) {
                    const cell = getCellEl(r, c);
                    if (!cell) continue;
                    cell.innerHTML = '';
                    if (boardState[r][c] !== null) {
                        const tile = document.createElement('div');
                        tile.className = 'tile';
                        tile.style.background = getTileGradient(boardState[r][c]);
                        cell.appendChild(tile);
                    }
                }
            }
        }

        // 手札ブロックの生成
        function spawnHandShapes() {
            if (handShapes.every(s => s === null)) {
                for (let i = 0; i < 3; i++) {
                    handShapes[i] = JSON.parse(JSON.stringify(SHAPES[Math.floor(Math.random() * SHAPES.length)]));
                }
            }
            renderHandArea();
            checkGameOver();
        }

        // 手札スロットの描画
        function renderHandArea() {
            const slots = document.querySelectorAll('.slot-container');
            slots.forEach((slot, idx) => {
                slot.innerHTML = '';
                const shapeData = handShapes[idx];
                if (shapeData) {
                    const shapeEl = createShapeDOM(shapeData, 18);
                    slot.appendChild(shapeEl);
                    attachDragListeners(shapeEl, idx);
                }
            });
        }

        // ブロック形状のDOM生成
        function createShapeDOM(shapeData, tileSize = 18, gapSize = 3) {
            const container = document.createElement('div');
            container.style.display = 'grid';
            container.style.gap = `${gapSize}px`;
            container.style.cursor = 'grab';
            const rows = shapeData.matrix.length;
            const cols = shapeData.matrix[0].length;
            container.style.gridTemplateColumns = `repeat(${cols}, ${tileSize}px)`;
            container.style.gridTemplateRows = `repeat(${rows}, ${tileSize}px)`;

            for (let r = 0; r < rows; r++) {
                for (let c = 0; c < cols; c++) {
                    const cell = document.createElement('div');
                    cell.style.width = `${tileSize}px`;
                    cell.style.height = `${tileSize}px`;
                    if (shapeData.matrix[r][c] === 1) {
                        cell.className = 'tile';
                        cell.style.background = getTileGradient(shapeData.colorIdx);
                    } else {
                        cell.style.opacity = '0';
                        cell.style.pointerEvents = 'none';
                    }
                    container.appendChild(cell);
                }
            }
            return container;
        }

        let activeDrag = null;

        function onPointerMove(e) {
            if (!activeDrag) return;
            if (e.cancelable) e.preventDefault();
            updateGhostPosition(e);
        }

        function attachDragListeners(element, slotIndex) {
            const onPointerDown = (e) => {
                if (e.cancelable) e.preventDefault();
                audio.init();
                const shapeData = handShapes[slotIndex];
                if (!shapeData) return;

                // 盤面の現在の拡大縮小率（スケール）を取得
                const boardRect = boardEl.getBoundingClientRect();
                const scaleX = boardEl.offsetWidth > 0 ? (boardRect.width / boardEl.offsetWidth) : 1;
                const scaleY = boardEl.offsetHeight > 0 ? (boardRect.height / boardEl.offsetHeight) : 1;

                // 内部ロジック用の1マスのサイズとギャップ
                const cellEl = boardEl.querySelector('.cell');
                const cellSize = cellEl ? cellEl.offsetWidth : 34;
                const boardGap = 5;

                const ghost = createShapeDOM(shapeData, cellSize, boardGap);
                ghost.classList.add('dragging-ghost');
                // bodyではなくboardWrapper内に配置することで環境ごとのスケールズレを完全に防ぐ
                boardWrapper.appendChild(ghost);
                element.style.opacity = '0.2';

                const isTouch = e.type.startsWith('touch') || (e.pointerType === 'touch');
                const startX = (e.touches && e.touches.length > 0) ? e.touches[0].clientX : e.clientX;
                const startY = (e.touches && e.touches.length > 0) ? e.touches[0].clientY : e.clientY;

                const rows = shapeData.matrix.length;
                const cols = shapeData.matrix[0].length;
                const exactWidth = cols * cellSize + (cols - 1) * boardGap;
                const exactHeight = rows * cellSize + (rows - 1) * boardGap;

                const dynamicTouchOffset = isTouch ? (exactHeight / 2 + cellSize * 1.5) : 0;

                activeDrag = {
                    slotIndex,
                    shapeData,
                    ghost,
                    sourceEl: element,
                    exactWidth,
                    exactHeight,
                    scaleX,
                    scaleY,
                    touchOffset: dynamicTouchOffset,
                    lastClientX: startX,
                    lastClientY: startY
                };

                updateGhostPosition(e);

                window.addEventListener('mousemove', onPointerMove, { passive: false });
                window.addEventListener('mouseup', onPointerUp);
                window.addEventListener('touchmove', onPointerMove, { passive: false });
                window.addEventListener('touchend', onPointerUp);
                window.addEventListener('touchcancel', onPointerUp);
            };

            element.addEventListener('mousedown', onPointerDown);
            element.addEventListener('touchstart', onPointerDown, { passive: false });
        }

        function getBoardCellSize() {
            const cell = boardEl.querySelector('.cell');
            if (cell && cell.offsetWidth > 0) return cell.offsetWidth;
            return 34;
        }

        function updateGhostPosition(e) {
            if (!activeDrag) return;
            let clientX = e.clientX;
            let clientY = e.clientY;
            if (e.touches && e.touches.length > 0) {
                clientX = e.touches[0].clientX;
                clientY = e.touches[0].clientY;
            } else if (clientX === undefined) {
                clientX = activeDrag.lastClientX;
                clientY = activeDrag.lastClientY;
            }
            activeDrag.lastClientX = clientX;
            activeDrag.lastClientY = clientY;

            // boardWrapper基準のローカル座標に変換（スケール補正込み）
            const wrapperRect = boardWrapper.getBoundingClientRect();
            const localX = (clientX - wrapperRect.left) / activeDrag.scaleX;
            const localY = (clientY - wrapperRect.top) / activeDrag.scaleY;

            const targetY = localY - activeDrag.touchOffset;
            const ghostLeft = localX - activeDrag.exactWidth / 2;
            const ghostTop = targetY - activeDrag.exactHeight / 2;

            activeDrag.ghost.style.left = `${ghostLeft}px`;
            activeDrag.ghost.style.top = `${ghostTop}px`;

            highlightGridHover(ghostLeft, ghostTop);
        }

        function highlightGridHover(ghostLeft, ghostTop) {
            clearHighlights();
            const { matrix } = activeDrag.shapeData;

            // boardElのローカルサイズ（パディング8px・ボーダー3px）を基準に判定
            const padLeft = 8;
            const padTop = 8;
            const borderLeft = 3;
            const borderTop = 3;

            const innerLeft = borderLeft + padLeft;
            const innerTop = borderTop + padTop;
            const innerWidth = boardEl.offsetWidth - (borderLeft * 2) - (padLeft * 2);
            const innerHeight = boardEl.offsetHeight - (borderTop * 2) - (padTop * 2);

            const stepX = innerWidth / BOARD_SIZE;
            const stepY = innerHeight / BOARD_SIZE;

            const startCol = Math.round((ghostLeft - innerLeft) / stepX);
            const startRow = Math.round((ghostTop - innerTop) / stepY);
            const canPlace = canPlaceShape(matrix, startRow, startCol);

            activeDrag.targetRow = canPlace ? startRow : null;
            activeDrag.targetCol = canPlace ? startCol : null;

            for (let r = 0; r < matrix.length; r++) {
                for (let c = 0; c < matrix[0].length; c++) {
                    if (matrix[r][c] === 1) {
                        const tr = startRow + r;
                        const tc = startCol + c;
                        if (tr >= 0 && tr < BOARD_SIZE && tc >= 0 && tc < BOARD_SIZE) {
                            const cell = getCellEl(tr, tc);
                            if (cell) cell.classList.add(canPlace ? 'highlight' : 'highlight-invalid');
                        }
                    }
                }
            }
        }

        function clearHighlights() {
            document.querySelectorAll('.cell').forEach(c => c.classList.remove('highlight', 'highlight-invalid'));
        }

        function getCellEl(r, c) {
            return boardEl.querySelector(`[data-row="${r}"][data-col="${c}"]`);
        }

        function canPlaceShape(matrix, startRow, startCol) {
            for (let r = 0; r < matrix.length; r++) {
                for (let c = 0; c < matrix[0].length; c++) {
                    if (matrix[r][c] === 1) {
                        const tr = startRow + r;
                        const tc = startCol + c;
                        if (tr < 0 || tr >= BOARD_SIZE || tc < 0 || tc >= BOARD_SIZE) return false;
                        if (boardState[tr][tc] !== null) return false;
                    }
                }
            }
            return true;
        }

        function placeShape(shapeData, startRow, startCol) {
            const { matrix, colorIdx } = shapeData;
            let placedCount = 0;
            for (let r = 0; r < matrix.length; r++) {
                for (let c = 0; c < matrix[0].length; c++) {
                    if (matrix[r][c] === 1) {
                        boardState[startRow + r][startCol + c] = colorIdx;
                        placedCount++;
                    }
                }
            }

            audio.playPlace();
            vibrateDevice(30);
            renderBoard();

            const boardRect = boardEl.getBoundingClientRect();
            const cellSize = getBoardCellSize();
            const basePts = placedCount * 10 * (isFever ? 2 : 1);
            score += basePts;
            scoreDisplay.textContent = score;
            showScorePopup(boardRect.left + startCol * cellSize + 20, boardRect.top + startRow * cellSize, basePts);

            checkAndClearLines();
        }

        function triggerComboPopup(lines, combo) {
            const popup = document.createElement('div');
            popup.className = 'combo-popup text-3xl font-black tracking-wider text-pink-600';
            popup.textContent = lines > 1 ? `⚡ MULTI CLEAR x${lines} ⚡` : `✨ ${combo} COMBO! ✨`;
            comboContainer.appendChild(popup);
            setTimeout(() => popup.remove(), 1000);
        }

        function onPointerUp() {
            if (!activeDrag) return;
            if (activeDrag.targetRow !== null && activeDrag.targetCol !== null && activeDrag.targetRow !== undefined) {
                placeShape(activeDrag.shapeData, activeDrag.targetRow, activeDrag.targetCol);
                handShapes[activeDrag.slotIndex] = null;
                spawnHandShapes();
            }

            clearHighlights();
            if (activeDrag.ghost && activeDrag.ghost.parentNode) {
                activeDrag.ghost.parentNode.removeChild(activeDrag.ghost);
            }
            if (activeDrag.sourceEl) {
                activeDrag.sourceEl.style.opacity = '1';
            }

            window.removeEventListener('mousemove', onPointerMove);
            window.removeEventListener('mouseup', onPointerUp);
            window.removeEventListener('touchmove', onPointerMove);
            window.removeEventListener('touchend', onPointerUp);
            window.removeEventListener('touchcancel', onPointerUp);

            activeDrag = null;
            renderHandArea();
        }

        function checkAndClearLines() {
            let rowsToClear = [];
            let colsToClear = [];
            for (let r = 0; r < BOARD_SIZE; r++) {
                if (boardState[r].every(c => c !== null)) rowsToClear.push(r);
            }
            for (let c = 0; c < BOARD_SIZE; c++) {
                if (boardState.every(row => row[c] !== null)) colsToClear.push(c);
            }

            const totalLines = rowsToClear.length + colsToClear.length;
            if (totalLines > 0) {
                comboStreak++;

                if (!isFever) {
                    feverGauge = Math.min(100, feverGauge + totalLines * 35 + comboStreak * 15);
                    updateFeverUI();
                    if (feverGauge >= 100) triggerFeverMode();
                }

                const cleared = new Set();
                rowsToClear.forEach(r => {
                    for (let c = 0; c < BOARD_SIZE; c++) cleared.add(`${r},${c}`);
                });
                colsToClear.forEach(c => {
                    for (let r = 0; r < BOARD_SIZE; r++) cleared.add(`${r},${c}`);
                });

                cleared.forEach(coord => {
                    const [r, c] = coord.split(',').map(Number);
                    const cell = getCellEl(r, c);
                    if (cell) {
                        const rect = cell.getBoundingClientRect();
                        const colorHex = BLOCK_COLORS[boardState[r][c] % BLOCK_COLORS.length][0];
                        createParticles(rect.left + rect.width / 2, rect.top + rect.height / 2, colorHex, 18);
                    }
                    boardState[r][c] = null;
                });

                renderBoard();

                const added = (totalLines * 150 + (comboStreak * 100)) * (isFever ? 2 : 1);
                score += added;
                scoreDisplay.textContent = score;

                if (score > highScore) {
                    highScore = score;
                    highScoreDisplay.textContent = highScore;
                    try { localStorage.setItem('block_blast_highscore', highScore); } catch (e) {}
                }

                audio.playClear(comboStreak);
                vibrateDevice([40, 30, 80]);
                triggerComboPopup(totalLines, comboStreak);
                boardEl.classList.remove('shake');
                void boardEl.offsetWidth;
                boardEl.classList.add('shake');
            } else {
                comboStreak = 0;
            }
        }

        function checkGameOver() {
            let canMoveAny = false;
            for (let i = 0; i < 3; i++) {
                const s = handShapes[i];
                if (!s) continue;
                for (let r = 0; r < BOARD_SIZE; r++) {
                    for (let c = 0; c < BOARD_SIZE; c++) {
                        if (canPlaceShape(s.matrix, r, c)) {
                            canMoveAny = true;
                            break;
                        }
                    }
                    if (canMoveAny) break;
                }
                if (canMoveAny) break;
            }

            if (!canMoveAny && handShapes.some(s => s !== null)) {
                audio.playGameOver();
                document.getElementById('finalScoreDisplay').textContent = score;
                document.getElementById('gameOverModal').classList.remove('hidden');
            }
        }

        function restartGame() {
            boardState = Array(BOARD_SIZE).fill(null).map(() => Array(BOARD_SIZE).fill(null));
            score = 0;
            comboStreak = 0;
            feverGauge = 0;
            isFever = false;
            shuffleLeft = 3;
            shuffleCountEl.textContent = 3;
            if (feverTimer) clearInterval(feverTimer);
            updateFeverUI();
            feverBadge.classList.add('hidden');
            boardEl.classList.remove('fever-mode');
            scoreDisplay.textContent = score;
            handShapes = [null, null, null];
            document.getElementById('gameOverModal').classList.add('hidden');
            renderBoard();
            spawnHandShapes();
        }

        document.getElementById('btnRestart').addEventListener('click', restartGame);
        document.getElementById('btnAudio').addEventListener('click', () => {
            audio.muted = !audio.muted;
            document.getElementById('audioIcon').className = audio.muted
                ? 'fa-solid fa-volume-xmark text-rose-500'
                : 'fa-solid fa-volume-high text-amber-500';
        });

        // 確実にDOM読み込み完了後に初期化を実行
        window.addEventListener('DOMContentLoaded', () => {
            initBoardUI();
            renderBoard();
            spawnHandShapes();
        });

(function(){function fit(){try{var meta=document.querySelector('meta[name=\"kuro-game-frame\"]'),m=meta&&meta.content.match(/(\d+)x(\d+)/),tw=m?+m[1]:960,th=m?+m[2]:540,b=document.body,d=document.documentElement;if(!b)return;b.style.transform='none';b.style.width='auto';b.style.height='auto';var cw=Math.max(tw,b.scrollWidth,d.scrollWidth),ch=Math.max(th,b.scrollHeight,d.scrollHeight),scale=Math.min(1,tw/Math.max(1,cw),th/Math.max(1,ch));if(scale<.999){b.style.width=cw+'px';b.style.height=ch+'px';b.style.transformOrigin='top left';b.style.transform='scale('+scale+')';d.style.overflow='hidden';b.dataset.kuroAutoFit='1';}else{b.style.transform='';b.style.width='';b.style.height='';d.style.overflow='';delete b.dataset.kuroAutoFit;}}catch(e){console.warn('KURO auto-fit:',e);}}if(document.readyState==='complete')setTimeout(fit,60);else window.addEventListener('load',function(){setTimeout(fit,60)});window.addEventListener('resize',function(){setTimeout(fit,80)});})();