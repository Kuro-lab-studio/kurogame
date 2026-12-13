(function(){function unlock(){var tone=window.Tone;if(!tone||typeof tone.start!=="function")return;try{var promise=tone.start();if(promise&&typeof promise.then==="function")promise.then(function(){document.removeEventListener("pointerdown",unlock,true);document.removeEventListener("keydown",unlock,true);}).catch(function(){});else{document.removeEventListener("pointerdown",unlock,true);document.removeEventListener("keydown",unlock,true);}}catch(_){}}document.addEventListener("pointerdown",unlock,true);document.addEventListener("keydown",unlock,true);})();

/**
         * 丸×ゲーム (Tic-Tac-Toe) ゲームロジック
         */
        document.addEventListener('DOMContentLoaded', () => {
            // --- 状態管理 ---
            let board = Array(9).fill(null); // 通常・消える・あべこべは 'O'|'X'|null、サイズ対戦は {player, size}|null
            let moveHistory = { O: [], X: [] }; // 消えるルール用：置いた順番を記録
            let pieceStock = { O: { 1: 2, 2: 2, 3: 2 }, X: { 1: 2, 2: 2, 3: 2 } }; // サイズ対戦用：持ちコマ数
            let selectedSize = 2; // サイズ対戦用：選択中のサイズ (1:小, 2:中, 3:大)
            let currentPlayer = 'O';
            let gameActive = true;
            let gameRule = 'normal'; // 'normal' | 'vanish' | 'gobble' | 'reverse'
            let gameMode = 'cpu';
            let difficulty = 'normal';
            let isCpuThinking = false;
            let soundEnabled = true;

            let scores = { O: 0, X: 0, draw: 0 };

            const RULE_INFO = {
                normal: { label: 'ふつう', desc: '縦・横・ななめに3つ並べたら勝ち。' },
                vanish: { label: '消える', desc: '盤面に置けるのは3個まで。4個目を置くと一番古いマークが消えます。' },
                gobble: { label: 'サイズ対戦', desc: '小・中・大の各2個を使用。小さいコマの上に大きいコマを被せて上書きできます。' },
                reverse: { label: 'あべこべ', desc: '先に縦・横・ななめに3つ並べてしまった方が「負け」になります。' }
            };

            const WIN_PATTERNS = [
                [0, 1, 2], [3, 4, 5], [6, 7, 8],
                [0, 3, 6], [1, 4, 7], [2, 5, 8],
                [0, 4, 8], [2, 4, 6]
            ];

            // --- DOM要素の取得 ---
            const startScreen = document.getElementById('startScreen');
            const gameScreen = document.getElementById('gameScreen');
            const startGameBtn = document.getElementById('startGameBtn');
            const backToStartBtn = document.getElementById('backToStartBtn');
            const currentSettingBadge = document.getElementById('currentSettingBadge');
            const ruleDesc = document.getElementById('ruleDesc');

            const boardEl = document.getElementById('board');
            const statusBanner = document.getElementById('statusBanner');
            const scoreOEl = document.getElementById('scoreO');
            const scoreXEl = document.getElementById('scoreX');
            const scoreDrawEl = document.getElementById('scoreDraw');
            const labelOEl = document.getElementById('labelO');
            const labelXEl = document.getElementById('labelX');
            
            const ruleBtns = document.querySelectorAll('.rule-btn');
            const modeCpuBtn = document.getElementById('modeCpuBtn');
            const modePvpBtn = document.getElementById('modePvpBtn');
            const difficultyContainer = document.getElementById('difficultyContainer');
            const diffBtns = document.querySelectorAll('.diff-btn');
            const sizeSelectorContainer = document.getElementById('sizeSelectorContainer');
            const sizeBtns = document.querySelectorAll('.size-btn');
            
            const restartBtn = document.getElementById('restartBtn');
            const resetScoreBtn = document.getElementById('resetScoreBtn');
            const soundToggle = document.getElementById('soundToggle');
            const soundOnIcon = document.getElementById('soundOnIcon');
            const soundOffIcon = document.getElementById('soundOffIcon');

            // --- 効果音設定 (Tone.js) ---
            let synth = null;
            function initAudio() {
                if (!synth && typeof Tone !== 'undefined') {
                    synth = new Tone.PolySynth(Tone.Synth, {
                        oscillator: { type: "sine" },
                        envelope: { attack: 0.01, decay: 0.08, sustain: 0.05, release: 0.2 }
                    }).toDestination();
                    synth.volume.value = -10;
                }
            }

            function playSound(type) {
                if (!soundEnabled) return;
                try {
                    initAudio();
                    if (Tone.context.state !== 'running') {
                        Tone.start();
                    }
                    const now = Tone.now();
                    if (type === 'O') {
                        synth.triggerAttackRelease("C5", "16n", now);
                    } else if (type === 'X') {
                        synth.triggerAttackRelease("G4", "16n", now);
                    } else if (type === 'vanish') {
                        synth.triggerAttackRelease("D4", "32n", now);
                    } else if (type === 'win') {
                        synth.triggerAttackRelease(["C5", "E5", "G5"], "8n", now);
                    } else if (type === 'lose') {
                        synth.triggerAttackRelease(["E4", "D4", "C4"], "8n", now);
                    } else if (type === 'draw') {
                        synth.triggerAttackRelease(["A4", "E4"], "8n", now);
                    } else if (type === 'click') {
                        synth.triggerAttackRelease("E5", "32n", now);
                    }
                } catch (e) {}
            }

            // --- SVGマーク生成 ---
            function getMarkSVG(player, size = null) {
                const sizeClass = size ? ` size-${size}` : '';
                if (player === 'O') {
                    return `
                        <svg class="mark-svg${sizeClass}" viewBox="0 0 100 100">
                            <circle class="circle-path" cx="50" cy="50" r="38" />
                        </svg>
                    `;
                } else {
                    return `
                        <svg class="mark-svg${sizeClass}" viewBox="0 0 100 100">
                            <line class="cross-path-1" x1="22" y1="22" x2="78" y2="78" />
                            <line class="cross-path-2" x1="78" y1="22" x2="22" y2="78" />
                        </svg>
                    `;
                }
            }

            // --- 盤面の初期化・描画 ---
            function createBoard() {
                boardEl.innerHTML = '';
                for (let i = 0; i < 9; i++) {
                    const cell = document.createElement('button');
                    cell.className = 'cell flex items-center justify-center cursor-pointer focus:outline-none';
                    cell.dataset.index = i;
                    cell.setAttribute('aria-label', `マス ${i + 1}`);
                    cell.addEventListener('click', () => handleCellClick(i));
                    boardEl.appendChild(cell);
                }
            }

            // --- サイズ対戦：持ちコマUIの更新 ---
            function updateSizeSelectorUI() {
                if (gameRule !== 'gobble') {
                    sizeSelectorContainer.classList.add('hidden');
                    sizeSelectorContainer.classList.remove('flex');
                    return;
                }
                sizeSelectorContainer.classList.remove('hidden');
                sizeSelectorContainer.classList.add('flex');

                const stock = pieceStock[currentPlayer];
                // 現在選択中のサイズの在庫が0なら、残っている別のサイズを自動選択
                if (stock[selectedSize] <= 0) {
                    const avail = [3, 2, 1].find(s => stock[s] > 0);
                    if (avail) selectedSize = avail;
                }

                sizeBtns.forEach(btn => {
                    const s = Number(btn.dataset.size);
                    const count = stock[s];
                    btn.querySelector('.size-count').textContent = `×${count}`;
                    
                    if (count <= 0) {
                        btn.disabled = true;
                        btn.className = 'size-btn py-1.5 px-2 rounded-xl border-2 border-gray-100 bg-gray-50 flex items-center justify-center gap-1.5 text-xs font-extrabold text-gray-300 cursor-not-allowed';
                    } else if (s === selectedSize) {
                        btn.disabled = false;
                        btn.className = 'size-btn py-1.5 px-2 rounded-xl border-2 border-yellow-400 bg-yellow-400 text-amber-950 flex items-center justify-center gap-1.5 text-xs font-extrabold transition';
                        btn.querySelector('.size-count').className = 'size-count text-[11px] text-amber-800';
                    } else {
                        btn.disabled = false;
                        btn.className = 'size-btn py-1.5 px-2 rounded-xl border-2 border-sky-200 bg-white hover:bg-sky-50 flex items-center justify-center gap-1.5 text-xs font-extrabold text-sky-800 transition';
                        btn.querySelector('.size-count').className = 'size-count text-[11px] text-sky-500';
                    }
                });
            }

            // --- 消えるルール：次に消えるマークの視覚的予告を更新 ---
            function updateFadingPreview() {
                Array.from(boardEl.children).forEach(c => c.classList.remove('fading-mark'));
                if (gameRule !== 'vanish' || !gameActive) return;

                const nextHistory = moveHistory[currentPlayer];
                if (nextHistory.length >= 3) {
                    const oldestIdx = nextHistory[0];
                    boardEl.children[oldestIdx].classList.add('fading-mark');
                }
            }

            // --- マスが置けるか判定 ---
            function canPlaceAt(index, player, size = selectedSize) {
                const cellData = board[index];
                if (gameRule === 'gobble') {
                    if (pieceStock[player][size] <= 0) return false;
                    if (cellData === null) return true;
                    // 自分のコマには被せられない（相手の小さいコマのみ上書き可）
                    return cellData.player !== player && cellData.size < size;
                }
                return cellData === null;
            }

            // --- マスがクリックされた時の処理 ---
            function handleCellClick(index) {
                if (!gameActive || isCpuThinking) return;
                if (!canPlaceAt(index, currentPlayer, selectedSize)) return;

                if (gameMode === 'cpu' && !window.KURO_GUEST_MODE &&
                    typeof window.kuroTicTacToeHasSession === 'function' &&
                    window.kuroTicTacToeHasSession() &&
                    typeof window.kuroTicTacToeServerMove === 'function') {
                    isCpuThinking = true;
                    updateStatus();
                    window.kuroTicTacToeServerMove({ index: index, size: selectedSize })
                        .then(function (result) {
                            const moves = Array.isArray(result.moves) ? result.moves : [];
                            moves.forEach(function (move) {
                                if (gameActive) makeMove(move.index, move.player, move.size);
                            });
                            isCpuThinking = false;
                            updateStatus();
                        })
                        .catch(function (error) {
                            isCpuThinking = false;
                            console.warn('KURO verified tic-tac-toe move failed:', error);
                            updateStatus();
                            statusBanner.textContent = '通信を確認できませんでした。盤面を同期できないため、対戦をリセットしてやり直してください。'
                        });
                    return;
                }

                makeMove(index, currentPlayer, selectedSize);

                if (gameActive && gameMode === 'cpu' && currentPlayer === 'X') {
                    isCpuThinking = true;
                    updateStatus();
                    setTimeout(() => {
                        const cpuMove = getCpuMove();
                        if (cpuMove !== null) {
                            if (gameRule === 'gobble') {
                                makeMove(cpuMove.index, 'X', cpuMove.size);
                            } else {
                                makeMove(cpuMove, 'X');
                            }
                        }
                        isCpuThinking = false;
                    }, 400);
                }
            }

            // --- 手を打つ共通処理 ---
            function makeMove(index, player, size = 2) {
                if (gameRule === 'vanish' && moveHistory[player].length >= 3) {
                    const oldestIndex = moveHistory[player].shift();
                    board[oldestIndex] = null;
                    const oldCell = boardEl.children[oldestIndex];
                    oldCell.innerHTML = '';
                    oldCell.classList.remove('taken', 'fading-mark');
                    playSound('vanish');
                }

                if (gameRule === 'gobble') {
                    pieceStock[player][size]--;
                    board[index] = { player, size };
                } else {
                    board[index] = player;
                }

                moveHistory[player].push(index);
                playSound(player);

                const cell = boardEl.children[index];
                cell.innerHTML = getMarkSVG(player, gameRule === 'gobble' ? size : null);
                if (gameRule !== 'gobble' || size === 3) {
                    cell.classList.add('taken');
                }

                const lineCombo = checkWin(board, player);
                if (lineCombo) {
                    // あべこべルールなら揃えたプレイヤーの負け
                    const winner = gameRule === 'reverse' ? (player === 'O' ? 'X' : 'O') : player;
                    endGame(winner, lineCombo, gameRule === 'reverse');
                    return;
                }

                // 引き分け判定
                if (gameRule === 'gobble') {
                    const nextP = player === 'O' ? 'X' : 'O';
                    if (!hasAnyValidMoveGobble(nextP)) {
                        endGame('draw', null);
                        return;
                    }
                } else if (gameRule !== 'vanish' && !board.includes(null)) {
                    endGame('draw', null);
                    return;
                }

                currentPlayer = currentPlayer === 'O' ? 'X' : 'O';
                updateStatus();
                updateFadingPreview();
                updateSizeSelectorUI();
            }

            function hasAnyValidMoveGobble(player) {
                for (let s of [1, 2, 3]) {
                    if (pieceStock[player][s] > 0) {
                        for (let i = 0; i < 9; i++) {
                            if (canPlaceAt(i, player, s)) return true;
                        }
                    }
                }
                return false;
            }

            // --- 勝敗チェック ---
            function checkWin(currentBoard, player) {
                for (let combo of WIN_PATTERNS) {
                    const matched = combo.every(index => {
                        const cell = currentBoard[index];
                        if (!cell) return false;
                        return typeof cell === 'object' ? cell.player === player : cell === player;
                    });
                    if (matched) return combo;
                }
                return null;
            }

            // --- ゲーム終了処理 ---
            function endGame(result, winCombo, isReverseLoss = false) {
                gameActive = false;
                // 結果は最終手でサーバーが検証・記録する。ランキング表示中なら画面だけ更新する。
                try {
                    if (typeof window.kuroTicTacToeRecordResult === 'function') {
                        window.kuroTicTacToeRecordResult({ result: result, rule: gameRule, mode: gameMode });
                    }
                } catch (rankingError) {
                    console.warn('KURO tic-tac-toe ranking refresh skipped:', rankingError);
                }
                Array.from(boardEl.children).forEach(c => {
                    c.classList.add('game-over');
                    c.classList.remove('fading-mark');
                });

                if (result === 'draw') {
                    scores.draw++;
                    scoreDrawEl.textContent = scores.draw;
                    statusBanner.innerHTML = `<span class="text-amber-800">引き分け！いい勝負！</span>`;
                    statusBanner.className = 'w-full py-1.5 px-3 mb-2.5 rounded-xl bg-yellow-200 border-2 border-yellow-400 text-center font-extrabold text-xs sm:text-sm';
                    playSound('draw');
                } else {
                    scores[result]++;
                    const suffix = isReverseLoss ? '（相手が揃えた！）' : '';
                    if (result === 'O') {
                        scoreOEl.textContent = scores.O;
                        const winnerName = gameMode === 'cpu' ? 'あなたの勝ち！！' : '◯ の勝ち！！';
                        statusBanner.innerHTML = `<span class="text-blue-700">${winnerName}${suffix}</span>`;
                        statusBanner.className = 'w-full py-1.5 px-3 mb-2.5 rounded-xl bg-yellow-300 border-2 border-yellow-400 text-center font-extrabold text-xs sm:text-sm';
                        playSound('win');
                    } else {
                        scoreXEl.textContent = scores.X;
                        const winnerName = gameMode === 'cpu' ? 'CPUの勝ち！' : '× の勝ち！！';
                        statusBanner.innerHTML = `<span class="text-orange-700">${winnerName}${suffix}</span>`;
                        statusBanner.className = 'w-full py-1.5 px-3 mb-2.5 rounded-xl bg-orange-100 border-2 border-orange-300 text-center font-extrabold text-xs sm:text-sm';
                        playSound(gameMode === 'cpu' ? 'lose' : 'win');
                    }

                    const lineOwner = isReverseLoss ? (result === 'O' ? 'X' : 'O') : result;
                    winCombo.forEach(idx => {
                        boardEl.children[idx].classList.add(lineOwner === 'O' ? 'win-o' : 'win-x');
                    });
                }
            }

            // --- ステータス表示の更新 ---
            function updateStatus() {
                if (!gameActive) return;

                statusBanner.className = 'w-full py-1.5 px-3 mb-2.5 rounded-xl bg-sky-100 border-2 border-sky-200 text-center font-extrabold text-xs sm:text-sm text-sky-900';
                
                if (gameMode === 'cpu') {
                    if (currentPlayer === 'O') {
                        statusBanner.innerHTML = `<span class="text-blue-600">◯ あなた</span> の番です`;
                    } else {
                        statusBanner.innerHTML = `<span class="text-orange-600">× CPU</span> が考え中...`;
                    }
                } else {
                    if (currentPlayer === 'O') {
                        statusBanner.innerHTML = `<span class="text-blue-600">◯ プレイヤー1</span> の番です`;
                    } else {
                        statusBanner.innerHTML = `<span class="text-orange-600">× プレイヤー2</span> の番です`;
                    }
                }
            }

            // --- CPUの思考ロジック ---
            function getCpuMove() {
                // サイズ対戦モードのCPU思考
                if (gameRule === 'gobble') {
                    return getCpuMoveGobble();
                }

                // あべこべルールのCPU思考
                if (gameRule === 'reverse') {
                    return getCpuMoveReverse();
                }

                const emptyIndices = board.map((val, idx) => val === null ? idx : null).filter(val => val !== null);
                
                if (difficulty === 'easy') {
                    return emptyIndices[Math.floor(Math.random() * emptyIndices.length)];
                }

                if (gameRule === 'vanish') {
                    if (difficulty === 'normal' && Math.random() < 0.4) {
                        return emptyIndices[Math.floor(Math.random() * emptyIndices.length)];
                    }
                    return getBestMoveVanish();
                }

                if (difficulty === 'normal') {
                    if (Math.random() < 0.6) {
                        return getBestMoveMinimax();
                    } else {
                        return emptyIndices[Math.floor(Math.random() * emptyIndices.length)];
                    }
                }

                return getBestMoveMinimax();
            }

            // サイズ対戦用CPU
            function getCpuMoveGobble() {
                const validMoves = [];
                for (let s of [1, 2, 3]) {
                    if (pieceStock.X[s] > 0) {
                        for (let i = 0; i < 9; i++) {
                            if (canPlaceAt(i, 'X', s)) validMoves.push({ index: i, size: s });
                        }
                    }
                }
                if (validMoves.length === 0) return null;
                if (difficulty === 'easy') {
                    return validMoves[Math.floor(Math.random() * validMoves.length)];
                }

                // 1. 自分が即勝ちできる手があれば打つ
                for (let m of validMoves) {
                    const sim = board.map(c => c ? { ...c } : null);
                    sim[m.index] = { player: 'X', size: m.size };
                    if (checkWin(sim, 'X')) return m;
                }

                // 2. 相手のリーチを潰せる手（空マスまたは上書き）があれば優先
                if (difficulty === 'hard' || Math.random() < 0.7) {
                    for (let m of validMoves) {
                        // 相手のリーチライン上のマスに被せる・置く手を探す
                        for (let combo of WIN_PATTERNS) {
                            if (!combo.includes(m.index)) continue;
                            const oCount = combo.filter(idx => board[idx] && board[idx].player === 'O').length;
                            if (oCount === 2) {
                                // まだOが2つ揃っているラインを妨害できるか確認
                                const sim = board.map(c => c ? { ...c } : null);
                                sim[m.index] = { player: 'X', size: m.size };
                                const stillTwo = combo.filter(idx => sim[idx] && sim[idx].player === 'O').length === 2;
                                if (!stillTwo) return m;
                            }
                        }
                    }
                }

                // 3. 中央や角を優先しつつ、無駄に大きいコマを使いすぎない
                validMoves.sort((a, b) => {
                    const posScore = idx => (idx === 4 ? 3 : [0, 2, 6, 8].includes(idx) ? 2 : 1);
                    return (posScore(b.index) - b.size * 0.3) - (posScore(a.index) - a.size * 0.3);
                });
                const topPool = validMoves.slice(0, Math.min(3, validMoves.length));
                return topPool[Math.floor(Math.random() * topPool.length)];
            }

            // あべこべルール用CPU（自分が揃わない手を優先、強い場合はミニマックス）
            function getCpuMoveReverse() {
                const emptyIndices = board.map((val, idx) => val === null ? idx : null).filter(val => val !== null);
                if (difficulty === 'easy') {
                    return emptyIndices[Math.floor(Math.random() * emptyIndices.length)];
                }
                if (difficulty === 'normal') {
                    const safeMoves = emptyIndices.filter(idx => {
                        board[idx] = 'X';
                        const loses = checkWin(board, 'X') !== null;
                        board[idx] = null;
                        return !loses;
                    });
                    const pool = safeMoves.length > 0 ? safeMoves : emptyIndices;
                    return pool[Math.floor(Math.random() * pool.length)];
                }

                // hard: 逆転ミニマックス
                let bestScore = -Infinity;
                let bestMoves = [];
                for (let idx of emptyIndices) {
                    board[idx] = 'X';
                    const score = minimaxReverse(board, 0, false);
                    board[idx] = null;
                    if (score > bestScore) {
                        bestScore = score;
                        bestMoves = [idx];
                    } else if (score === bestScore) {
                        bestMoves.push(idx);
                    }
                }
                return bestMoves[Math.floor(Math.random() * bestMoves.length)];
            }

            function minimaxReverse(tempBoard, depth, isMaximizing) {
                if (checkWin(tempBoard, 'X')) return depth - 10; // Xが揃えたらXの負け
                if (checkWin(tempBoard, 'O')) return 10 - depth; // Oが揃えたらXの勝ち
                if (!tempBoard.includes(null)) return 0;

                let bestScore = isMaximizing ? -Infinity : Infinity;
                for (let i = 0; i < 9; i++) {
                    if (tempBoard[i] === null) {
                        tempBoard[i] = isMaximizing ? 'X' : 'O';
                        const score = minimaxReverse(tempBoard, depth + 1, !isMaximizing);
                        tempBoard[i] = null;
                        bestScore = isMaximizing ? Math.max(score, bestScore) : Math.min(score, bestScore);
                    }
                }
                return bestScore;
            }

            // 消えるルール用：先読みミニマックス（無限ループ防止のため深さ6まで探索）
            function getBestMoveVanish() {
                let bestScore = -Infinity;
                let bestMoves = [];
                const emptyIndices = board.map((val, idx) => val === null ? idx : null).filter(val => val !== null);

                for (let idx of emptyIndices) {
                    const nextBoard = [...board];
                    const nextHist = { O: [...moveHistory.O], X: [...moveHistory.X] };

                    if (nextHist.X.length >= 3) {
                        const old = nextHist.X.shift();
                        nextBoard[old] = null;
                    }
                    nextBoard[idx] = 'X';
                    nextHist.X.push(idx);

                    let score = minimaxVanish(nextBoard, nextHist, 0, false);
                    if (score > bestScore) {
                        bestScore = score;
                        bestMoves = [idx];
                    } else if (score === bestScore) {
                        bestMoves.push(idx);
                    }
                }
                return bestMoves[Math.floor(Math.random() * bestMoves.length)];
            }

            function minimaxVanish(tempBoard, tempHist, depth, isMaximizing) {
                if (checkWin(tempBoard, 'X')) return 100 - depth;
                if (checkWin(tempBoard, 'O')) return depth - 100;
                if (depth >= 5) return 0; // 探索深さ制限

                const emptyIndices = tempBoard.map((val, idx) => val === null ? idx : null).filter(val => val !== null);
                const player = isMaximizing ? 'X' : 'O';
                let bestScore = isMaximizing ? -Infinity : Infinity;

                for (let idx of emptyIndices) {
                    const nextBoard = [...tempBoard];
                    const nextHist = { O: [...tempHist.O], X: [...tempHist.X] };

                    if (nextHist[player].length >= 3) {
                        const old = nextHist[player].shift();
                        nextBoard[old] = null;
                    }
                    nextBoard[idx] = player;
                    nextHist[player].push(idx);

                    const score = minimaxVanish(nextBoard, nextHist, depth + 1, !isMaximizing);
                    bestScore = isMaximizing ? Math.max(score, bestScore) : Math.min(score, bestScore);
                }
                return bestScore;
            }

            function getBestMoveMinimax() {
                const emptyCount = board.filter(v => v === null).length;
                if (emptyCount === 8 && board[4] === null) return 4;

                let bestScore = -Infinity;
                let bestMoves = [];

                for (let i = 0; i < 9; i++) {
                    if (board[i] === null) {
                        board[i] = 'X';
                        let score = minimax(board, 0, false);
                        board[i] = null;

                        if (score > bestScore) {
                            bestScore = score;
                            bestMoves = [i];
                        } else if (score === bestScore) {
                            bestMoves.push(i);
                        }
                    }
                }
                return bestMoves[Math.floor(Math.random() * bestMoves.length)];
            }

            function minimax(tempBoard, depth, isMaximizing) {
                if (checkWin(tempBoard, 'X')) return 10 - depth;
                if (checkWin(tempBoard, 'O')) return depth - 10;
                if (!tempBoard.includes(null)) return 0;

                if (isMaximizing) {
                    let bestScore = -Infinity;
                    for (let i = 0; i < 9; i++) {
                        if (tempBoard[i] === null) {
                            tempBoard[i] = 'X';
                            let score = minimax(tempBoard, depth + 1, false);
                            tempBoard[i] = null;
                            bestScore = Math.max(score, bestScore);
                        }
                    }
                    return bestScore;
                } else {
                    let bestScore = Infinity;
                    for (let i = 0; i < 9; i++) {
                        if (tempBoard[i] === null) {
                            tempBoard[i] = 'O';
                            let score = minimax(tempBoard, depth + 1, true);
                            tempBoard[i] = null;
                            bestScore = Math.min(score, bestScore);
                        }
                    }
                    return bestScore;
                }
            }

            // --- リセット処理 ---
            function resetGame() {
                board = Array(9).fill(null);
                moveHistory = { O: [], X: [] };
                pieceStock = { O: { 1: 2, 2: 2, 3: 2 }, X: { 1: 2, 2: 2, 3: 2 } };
                selectedSize = 2;
                currentPlayer = 'O';
                gameActive = true;
                isCpuThinking = false;
                createBoard();
                updateStatus();
                updateSizeSelectorUI();
            }

            function startVerifiedSession() {
                if (gameMode !== 'cpu' || window.KURO_GUEST_MODE ||
                    typeof window.kuroTicTacToeStartSession !== 'function') return;
                isCpuThinking = true;
                updateStatus();
                window.kuroTicTacToeStartSession({ rule: gameRule, difficulty: difficulty })
                    .then(function (ok) {
                        isCpuThinking = false;
                        updateStatus();
                        if (!ok) {
                            console.warn('KURO tic-tac-toe will continue without ranking verification.');
                            statusBanner.textContent = 'サーバー認証に接続できなかったため、今回はランキング対象外です。';
                        }
                    })
                    .catch(function (error) {
                        isCpuThinking = false;
                        console.warn('KURO tic-tac-toe session start failed:', error);
                        updateStatus();
                        statusBanner.textContent = '対戦認証に失敗しました。今回はランキング対象外です。';
                    });
            }

            function resetScores() {
                scores = { O: 0, X: 0, draw: 0 };
                scoreOEl.textContent = '0';
                scoreXEl.textContent = '0';
                scoreDrawEl.textContent = '0';
                resetGame();
                startVerifiedSession();
            }

            // --- 画面遷移・設定反映 ---
            function startGame() {
                playSound('click');
                const ruleText = RULE_INFO[gameRule].label;
                const diffMap = { easy: 'よわい', normal: 'ふつう', hard: 'つよい' };
                const modeText = gameMode === 'cpu' ? `CPU (${diffMap[difficulty]})` : '2人対戦';
                currentSettingBadge.textContent = `${ruleText} / ${modeText}`;

                if (gameMode === 'cpu') {
                    labelOEl.textContent = 'あなた (◯)';
                    labelXEl.textContent = 'CPU (×)';
                } else {
                    labelOEl.textContent = 'プレイヤー1 (◯)';
                    labelXEl.textContent = 'プレイヤー2 (×)';
                }

                startScreen.classList.add('hidden');
                gameScreen.classList.remove('hidden');
                gameScreen.classList.add('flex');
                resetScores();
            }

            function backToStart() {
                playSound('click');
                gameScreen.classList.add('hidden');
                gameScreen.classList.remove('flex');
                startScreen.classList.remove('hidden');
            }

            // --- イベントリスナー ---
            startGameBtn.addEventListener('click', startGame);
            backToStartBtn.addEventListener('click', backToStart);

            ruleBtns.forEach(btn => {
                btn.addEventListener('click', () => {
                    const r = btn.dataset.rule;
                    if (gameRule === r) return;
                    playSound('click');
                    gameRule = r;
                    ruleBtns.forEach(b => {
                        b.className = 'rule-btn py-1.5 px-2 rounded-lg text-xs font-extrabold transition bg-white/80 text-sky-800 hover:bg-white';
                    });
                    btn.className = 'rule-btn py-1.5 px-2 rounded-lg text-xs font-extrabold transition bg-yellow-400 text-amber-950 shadow-sm';
                    ruleDesc.textContent = RULE_INFO[r].desc;
                });
            });

            sizeBtns.forEach(btn => {
                btn.addEventListener('click', () => {
                    const s = Number(btn.dataset.size);
                    if (pieceStock[currentPlayer][s] <= 0 || isCpuThinking || !gameActive) return;
                    playSound('click');
                    selectedSize = s;
                    updateSizeSelectorUI();
                });
            });

            modeCpuBtn.addEventListener('click', () => {
                if (gameMode === 'cpu') return;
                playSound('click');
                gameMode = 'cpu';
                modeCpuBtn.className = 'py-1.5 px-2 rounded-lg text-xs font-extrabold transition bg-blue-500 text-white shadow-sm';
                modePvpBtn.className = 'py-1.5 px-2 rounded-lg text-xs font-extrabold transition bg-white/80 text-sky-800 hover:bg-white';
                difficultyContainer.classList.remove('hidden');
                difficultyContainer.classList.add('flex');
            });

            modePvpBtn.addEventListener('click', () => {
                if (gameMode === 'pvp') return;
                playSound('click');
                gameMode = 'pvp';
                modePvpBtn.className = 'py-1.5 px-2 rounded-lg text-xs font-extrabold transition bg-blue-500 text-white shadow-sm';
                modeCpuBtn.className = 'py-1.5 px-2 rounded-lg text-xs font-extrabold transition bg-white/80 text-sky-800 hover:bg-white';
                difficultyContainer.classList.add('hidden');
                difficultyContainer.classList.remove('flex');
            });

            diffBtns.forEach(btn => {
                btn.addEventListener('click', () => {
                    playSound('click');
                    difficulty = btn.dataset.diff;
                    diffBtns.forEach(b => {
                        b.className = 'diff-btn flex-1 py-1.5 rounded-xl text-xs font-extrabold border-2 border-sky-200 bg-white text-sky-700 hover:bg-sky-50 transition';
                    });
                    btn.className = 'diff-btn flex-1 py-1.5 rounded-xl text-xs font-extrabold border-2 border-blue-500 bg-blue-500 text-white transition';
                });
            });

            restartBtn.addEventListener('click', () => {
                playSound('click');
                resetGame();
                startVerifiedSession();
            });

            resetScoreBtn.addEventListener('click', () => {
                playSound('click');
                resetScores();
            });

            soundToggle.addEventListener('click', () => {
                soundEnabled = !soundEnabled;
                if (soundEnabled) {
                    soundOnIcon.classList.remove('hidden');
                    soundOffIcon.classList.add('hidden');
                    playSound('click');
                } else {
                    soundOnIcon.classList.add('hidden');
                    soundOffIcon.classList.remove('hidden');
                }
            });

            createBoard();
            updateStatus();
        });

(function(){
 "use strict";
 const GAME_ID="2dbd6773-2684-4f00-973e-c46acbc348e7";
 const API_PATH="/functions/v1/kurogames-online";
 const API_KEY="sb_publishable_BYPUfB0lrh26jV8_6ZQnpQ_wfAKOVyn";
 const modal=document.getElementById("xoRankingModal");
 const list=document.getElementById("xoRankList");
 const meBox=document.getElementById("xoRankMe");
 const note=document.getElementById("xoRankNote");
 const ruleSelect=document.getElementById("xoRankRule");
 const metricButtons=Array.from(document.querySelectorAll("[data-xo-metric]"));
 let activeMetric="wins",requestNo=0,loadVersion=0;
 if(!modal||!list)return;
 function makeId(){
  if(window.crypto&&typeof window.crypto.randomUUID==="function")return window.crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g,function(c){const r=Math.random()*16|0;return (c==="x"?r:(r&3|8)).toString(16);});
 }
 function escapeHtml(value){
  return String(value==null?"":value).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});
 }
 function proxyRequest(payload){
  return new Promise(function(resolve,reject){
   const requestId="xo-rank-"+Date.now()+"-"+(++requestNo);
   let done=false,timer=null;
   function finish(error,value){
    if(done)return;
    done=true;
    window.removeEventListener("message",onMessage);
    if(timer)clearTimeout(timer);
    if(error)reject(error);else resolve(value);
   }
   function onMessage(event){
    if(event.source!==window.parent||!event.data||event.data.type!=="kuro-online-proxy-response"||event.data.requestId!==requestId)return;
    if(event.data.error){finish(new Error(event.data.error));return;}
    const response=event.data.response||{};
    let parsed={};
    try{
     const binary=response.bodyBase64?atob(response.bodyBase64):"";
     const bytes=Uint8Array.from(binary,function(ch){return ch.charCodeAt(0);});
     parsed=JSON.parse(new TextDecoder().decode(bytes)||"{}");
    }catch(error){finish(new Error("ランキング応答を読み取れませんでした。"));return;}
    if(Number(response.status)>=400){finish(new Error(parsed.error||"ランキング通信に失敗しました。"));return;}
    finish(null,parsed);
   }
   timer=setTimeout(function(){finish(new Error("ランキング通信がタイムアウトしました。"));},12000);
   window.addEventListener("message",onMessage);
   try{
    const bytes=new TextEncoder().encode(JSON.stringify(payload));
    let binary="";
    for(let i=0;i<bytes.length;i++)binary+=String.fromCharCode(bytes[i]);
    window.parent.postMessage({
     type:"kuro-online-proxy-request",requestId:requestId,path:API_PATH,method:"POST",
     headers:{"Content-Type":"application/json","apikey":API_KEY},
     bodyBase64:btoa(binary)
    },"*");
   }catch(error){finish(error);}
  });
 }
 function metricText(row){
  const value=Number(row.score)||0;
  if(activeMetric==="win_rate")return value.toFixed(1)+"%";
  if(activeMetric==="current_streak"||activeMetric==="best_streak")return value+"連勝";
  return value.toLocaleString("ja-JP")+"勝";
 }
 function render(data){
  const rows=Array.isArray(data.rows)?data.rows:[];
  const medals=["🥇","🥈","🥉"];
  if(!rows.length){
   list.innerHTML='<div class="xo-rank-empty">まだ検証済みランキングデータがありません。<br>ログインしてCPU対戦を最後までプレイすると記録されます。</div>';
  }else{
   list.innerHTML=rows.map(function(row,index){
    return '<div class="xo-rank-row"><span class="xo-rank-pos">'+(medals[index]||String(index+1))+'</span><span class="xo-rank-name">'+escapeHtml(row.user&&(row.user.display_name||row.user.name||row.user.username)||"プレイヤー")+'</span><span class="xo-rank-value">'+metricText(row)+'</span></div>';
   }).join("");
  }
  const mine=data.me;
  meBox.hidden=false;
  if(mine){
   let position=mine.rank?mine.rank+"位":"ランキング対象外";
   if(activeMetric==="win_rate"&&!mine.qualified)position="あと"+Math.max(0,10-mine.played)+"試合で勝率ランキングに参加";
   meBox.textContent="あなた："+position+"　／　勝利 "+mine.wins+" · 対戦 "+mine.played+" · 現在 "+mine.currentStreak+"連勝 · 最高 "+mine.bestStreak+"連勝";
  }else{
   meBox.textContent="ログインすると、あなたの順位と成績も表示されます。";
  }
  note.textContent="ログイン中のCPU対戦のみ記録します。2人対戦・ゲスト対戦と、サーバー検証前の旧記録は対象外です。勝率ランキングは10試合以上が参加条件です。";
 }
 async function load(){
  const version=++loadVersion;
  const rule=ruleSelect.value;
  const metric=activeMetric;
  list.innerHTML='<div class="xo-rank-loading">ランキングを読み込んでいます…</div>';
  meBox.hidden=true;
  try{
   const data=await proxyRequest({action:"tictactoe_leaderboard",gameId:GAME_ID,rule:rule,metric:metric});
   if(version!==loadVersion||modal.hidden)return;
   render(data);
  }catch(error){
   if(version!==loadVersion||modal.hidden)return;
   list.innerHTML='<div class="xo-rank-empty">'+escapeHtml(error&&error.message||"ランキングを読み込めませんでした。")+'</div>';
   meBox.hidden=true;
   note.textContent="通信に失敗してもゲームの進行には影響しません。";
  }
 }
 function open(){
  modal.hidden=false;
  document.body.style.overflow="hidden";
  load();
 }
 function close(){
  modal.hidden=true;
  loadVersion++;
  document.body.style.overflow="";
 }
 document.getElementById("xoRankingOpen")?.addEventListener("click",open);
 document.getElementById("xoRankingOpenGame")?.addEventListener("click",open);
 document.getElementById("xoRankingClose")?.addEventListener("click",close);
 modal.addEventListener("click",function(event){if(event.target===modal)close();});
 document.addEventListener("keydown",function(event){if(event.key==="Escape"&&!modal.hidden)close();});
 ruleSelect.addEventListener("change",load);
 metricButtons.forEach(function(button){
  button.addEventListener("click",function(){
   activeMetric=button.dataset.xoMetric;
   metricButtons.forEach(function(item){item.classList.toggle("active",item===button);});
   load();
  });
 });
 let activeSession=null;
 window.kuroTicTacToeStartSession=async function(config){
  activeSession=null;
  try{
   const data=await proxyRequest({action:"tictactoe_start",gameId:GAME_ID,rule:config.rule,difficulty:config.difficulty});
   if(!data||data.ok!==true||!data.sessionId||!data.nonce)throw new Error("対戦認証を開始できませんでした。");
   activeSession={sessionId:data.sessionId,nonce:data.nonce};
   return true;
  }catch(error){
   activeSession=null;
   console.warn("KURO tic-tac-toe server session failed:",error);
   if(!modal.hidden)note.textContent="対戦認証に接続できませんでした。今回の試合はランキング対象外です。";
   return false;
  }
 };
 window.kuroTicTacToeHasSession=function(){return !!(activeSession&&activeSession.sessionId&&activeSession.nonce);};
 window.kuroTicTacToeServerMove=async function(move){
  if(!window.kuroTicTacToeHasSession())throw new Error("対戦認証がありません。");
  const data=await proxyRequest({action:"tictactoe_move",gameId:GAME_ID,sessionId:activeSession.sessionId,nonce:activeSession.nonce,index:move.index,size:move.size});
  if(!data||data.ok!==true)throw new Error("サーバーが手を確認できませんでした。");
  if(data.completed){activeSession=null;if(!modal.hidden)load();}
  else {if(!data.nonce)throw new Error("次の認証情報を受け取れませんでした。");activeSession.nonce=data.nonce;}
  return data;
 };
 window.kuroTicTacToeRecordResult=function(){if(!modal.hidden)load();};
})();