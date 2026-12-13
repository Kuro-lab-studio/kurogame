const __kuroSend=(level,args)=>{try{parent.postMessage({type:'kuro-studio-console',level:level,values:Array.from(args).map(v=>{try{return typeof v==='string'?v:JSON.stringify(v)}catch(_){return String(v)}})},'*')}catch(_){}};['log','info','warn','error'].forEach(level=>{const base=console[level].bind(console);console[level]=(...args)=>{base(...args);__kuroSend(level,args)}});window.addEventListener('error',function(e){try{parent.postMessage({type:'kuro-studio-error',message:e.message},'*')}catch(_){}});
// --- Web Audio Synth Engine ---
        class WebAudioEngine {
            constructor() {
                this.ctx = null;
                this.sfxEnabled = true;
                this.bgmEnabled = true;
                this.bgmTimer = null;
                this.step = 0;
            }

            init() {
                if (!this.ctx) {
                    this.ctx = new (window.AudioContext || window.webkitAudioContext)();
                }
                if (this.ctx.state === 'suspended') {
                    this.ctx.resume();
                }
            }

            playLaser(type = 'normal') {
                if (!this.sfxEnabled || !this.ctx) return;
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                const now = this.ctx.currentTime;

                if (type === 'normal') {
                    osc.type = 'sawtooth';
                    osc.frequency.setValueAtTime(1100, now);
                    osc.frequency.exponentialRampToValueAtTime(300, now + 0.04);
                    gain.gain.setValueAtTime(0.06, now);
                    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
                } else if (type === 'plasma') {
                    osc.type = 'sine';
                    osc.frequency.setValueAtTime(400, now);
                    osc.frequency.linearRampToValueAtTime(1400, now + 0.06);
                    gain.gain.setValueAtTime(0.08, now);
                    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
                } else if (type === 'beam') {
                    osc.type = 'triangle';
                    osc.frequency.setValueAtTime(1400, now);
                    osc.frequency.exponentialRampToValueAtTime(400, now + 0.05);
                    gain.gain.setValueAtTime(0.07, now);
                    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
                }

                osc.connect(gain);
                gain.connect(this.ctx.destination);
                osc.start(now);
                osc.stop(now + 0.07);
            }

            playAlarm() {
                if (!this.sfxEnabled || !this.ctx) return;
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                const now = this.ctx.currentTime;
                osc.type = 'square';
                osc.frequency.setValueAtTime(880, now);
                osc.frequency.setValueAtTime(580, now + 0.08);
                gain.gain.setValueAtTime(0.08, now);
                gain.gain.exponentialRampToValueAtTime(0.01, now + 0.15);
                osc.connect(gain);
                gain.connect(this.ctx.destination);
                osc.start(now);
                osc.stop(now + 0.15);
            }

            playExplosion(type = 'small') {
                if (!this.sfxEnabled || !this.ctx) return;
                const now = this.ctx.currentTime;
                const duration = type === 'boss' ? 1.0 : 0.3;
                const bufferSize = this.ctx.sampleRate * duration;
                const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
                const data = buffer.getChannelData(0);
                for (let i = 0; i < bufferSize; i++) {
                    data[i] = Math.random() * 2 - 1;
                }

                const noise = this.ctx.createBufferSource();
                noise.buffer = buffer;

                const filter = this.ctx.createBiquadFilter();
                filter.type = 'lowpass';
                filter.frequency.setValueAtTime(type === 'boss' ? 220 : 600, now);
                filter.frequency.linearRampToValueAtTime(30, now + duration);

                const gain = this.ctx.createGain();
                gain.gain.setValueAtTime(type === 'boss' ? 0.4 : 0.2, now);
                gain.gain.exponentialRampToValueAtTime(0.01, now + duration);

                noise.connect(filter);
                filter.connect(gain);
                gain.connect(this.ctx.destination);

                noise.start(now);
                noise.stop(now + duration);
            }

            playShieldHit() {
                if (!this.sfxEnabled || !this.ctx) return;
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                const now = this.ctx.currentTime;
                osc.type = 'sine';
                osc.frequency.setValueAtTime(350, now);
                osc.frequency.exponentialRampToValueAtTime(80, now + 0.18);

                gain.gain.setValueAtTime(0.2, now);
                gain.gain.exponentialRampToValueAtTime(0.01, now + 0.18);

                osc.connect(gain);
                gain.connect(this.ctx.destination);
                osc.start(now);
                osc.stop(now + 0.18);
            }

            playPowerup() {
                if (!this.sfxEnabled || !this.ctx) return;
                const now = this.ctx.currentTime;
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(280, now);
                osc.frequency.setValueAtTime(560, now + 0.08);
                osc.frequency.setValueAtTime(1120, now + 0.16);

                gain.gain.setValueAtTime(0.18, now);
                gain.gain.exponentialRampToValueAtTime(0.01, now + 0.25);

                osc.connect(gain);
                gain.connect(this.ctx.destination);
                osc.start(now);
                osc.stop(now + 0.25);
            }

            startBGM() {
                if (this.bgmTimer) clearInterval(this.bgmTimer);
                this.step = 0;
                const bassNotes = [110, 110, 220, 110, 146.83, 110, 164.81, 130.81]; 
                
                this.bgmTimer = setInterval(() => {
                    if (!this.bgmEnabled || !this.ctx || !gameActive || isPaused) return;
                    const now = this.ctx.currentTime;
                    const osc = this.ctx.createOscillator();
                    const gain = this.ctx.createGain();

                    const freq = bassNotes[this.step % bassNotes.length];
                    osc.type = 'sawtooth';
                    osc.frequency.setValueAtTime(freq, now);

                    gain.gain.setValueAtTime(0.04, now);
                    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

                    osc.connect(gain);
                    gain.connect(this.ctx.destination);
                    osc.start(now);
                    osc.stop(now + 0.13);

                    this.step++;
                }, 140);
            }

            stopBGM() {
                if (this.bgmTimer) {
                    clearInterval(this.bgmTimer);
                    this.bgmTimer = null;
                }
            }
        }

        const audio = new WebAudioEngine();

        // --- Canvas & Mechanics ---
        const canvas = document.getElementById('gameCanvas');
        const ctx = canvas.getContext('2d');
        const scanlineLayer = document.getElementById('scanline-layer');
        const damageFlashEl = document.getElementById('damage-flash');
        const lowHealthVignetteEl = document.getElementById('low-health-vignette');

        function resizeCanvas() {
            const container = document.getElementById('game-container');
            canvas.width = container.clientWidth;
            canvas.height = container.clientHeight;
        }
        window.addEventListener('resize', resizeCanvas);
        resizeCanvas();

        let gameActive = false;
        let isPaused = false;
        let isDebugOpen = false;

        let score = 0;
        let highScore = localStorage.getItem('nd_ultimate_high') || 0;
        let wave = 1;
        let comboMultiplier = 1.0;
        let maxCombo = 1.0;
        let comboTimer = 0;
        let cameraShake = 0;
        let frameCount = 0;

        let debugGodMode = false;
        let debugInfiniteBombs = false;
        let debugDamageMultiplier = 1.0;

        const fpsHistory = new Array(60).fill(16.6);
        let lastFrameTime = performance.now();
        let currentFps = 60;

        document.getElementById('hud-high').innerText = highScore;

        let player;
        let bullets = [];
        let enemyBullets = [];
        let enemies = [];
        let particles = [];
        let floatTexts = [];
        let powerups = [];
        let stars = [];
        let boss = null;

        const keys = { left: false, right: false, space: false };

        window.addEventListener('keydown', (e) => {
            if (e.code === 'KeyA' || e.code === 'ArrowLeft') keys.left = true;
            if (e.code === 'KeyD' || e.code === 'ArrowRight') keys.right = true;
            if (e.code === 'Space') keys.space = true;
            if (e.code === 'KeyB') triggerBomb();
            if (e.code === 'KeyP') togglePause();
            if (e.code === 'KeyD' && !e.ctrlKey) toggleDebugConsole();
        });

        window.addEventListener('keyup', (e) => {
            if (e.code === 'KeyA' || e.code === 'ArrowLeft') keys.left = false;
            if (e.code === 'KeyD' || e.code === 'ArrowRight') keys.right = false;
            if (e.code === 'Space') keys.space = false;
        });

        // Touch Listeners
        const btnLeft = document.getElementById('btn-left');
        const btnRight = document.getElementById('btn-right');
        const btnShoot = document.getElementById('btn-shoot');
        const btnBomb = document.getElementById('btn-bomb');

        btnLeft.addEventListener('touchstart', (e) => { e.preventDefault(); keys.left = true; });
        btnLeft.addEventListener('touchend', (e) => { e.preventDefault(); keys.left = false; });
        btnRight.addEventListener('touchstart', (e) => { e.preventDefault(); keys.right = true; });
        btnRight.addEventListener('touchend', (e) => { e.preventDefault(); keys.right = false; });
        btnShoot.addEventListener('touchstart', (e) => { e.preventDefault(); keys.space = true; });
        btnShoot.addEventListener('touchend', (e) => { e.preventDefault(); keys.space = false; });
        btnBomb.addEventListener('click', () => triggerBomb());

        // --- Particle System ---
        class Particle {
            constructor(x, y, color, speed = 1, size = 1) {
                this.x = x;
                this.y = y;
                this.color = color;
                this.radius = (Math.random() * 2.5 + 1.5) * size;
                this.vx = (Math.random() - 0.5) * 4 * speed;
                this.vy = (Math.random() - 0.5) * 4 * speed;
                this.life = 1.0;
                this.decay = Math.random() * 0.04 + 0.03;
            }

            draw() {
                ctx.save();
                ctx.globalAlpha = this.life;
                ctx.beginPath();
                ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
                ctx.fillStyle = this.color;
                ctx.shadowColor = this.color;
                ctx.shadowBlur = 8;
                ctx.fill();
                ctx.restore();
            }

            update() {
                this.x += this.vx;
                this.y += this.vy;
                this.life -= this.decay;
            }
        }

        // --- Floating Combat Text Node ---
        class FloatingText {
            constructor(x, y, text, color = '#ff0055', scale = 1.0) {
                this.x = x + (Math.random() - 0.5) * 12;
                this.y = y;
                this.text = text;
                this.color = color;
                this.scale = scale;
                this.vy = -2.0;
                this.alpha = 1.0;
            }

            draw() {
                ctx.save();
                ctx.globalAlpha = this.alpha;
                ctx.font = `900 ${Math.floor(14 * this.scale)}px "Rajdhani", sans-serif`;
                ctx.fillStyle = this.color;
                ctx.shadowColor = this.color;
                ctx.shadowBlur = 10;
                ctx.textAlign = 'center';
                ctx.fillText(this.text, this.x, this.y);
                ctx.restore();
            }

            update() {
                this.y += this.vy;
                this.alpha -= 0.03;
            }
        }

        // --- Simple Crisp Laser Pulse Class ---
        class Bullet {
            constructor(x, y, vx, vy, color = '#00f3ff', width = 4, length = 18, isEnemy = false) {
                this.x = x;
                this.y = y;
                this.vx = vx;
                this.vy = vy;
                this.color = color;
                this.w = width;
                this.length = length;
                this.isEnemy = isEnemy;
            }

            draw() {
                ctx.save();
                
                // Angle based on velocity vector
                const angle = Math.atan2(this.vy, this.vx);

                ctx.translate(this.x, this.y);
                ctx.rotate(angle);

                // Outer Laser Glow
                ctx.beginPath();
                ctx.moveTo(-this.length / 2, 0);
                ctx.lineTo(this.length / 2, 0);
                ctx.strokeStyle = this.color;
                ctx.lineWidth = this.w + 2;
                ctx.lineCap = 'round';
                ctx.shadowColor = this.color;
                ctx.shadowBlur = 10;
                ctx.globalAlpha = 0.85;
                ctx.stroke();

                // Bright Core
                ctx.beginPath();
                ctx.moveTo(-this.length / 2 + 2, 0);
                ctx.lineTo(this.length / 2 - 2, 0);
                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = Math.max(1.5, this.w * 0.5);
                ctx.lineCap = 'round';
                ctx.shadowColor = '#ffffff';
                ctx.shadowBlur = 6;
                ctx.globalAlpha = 1.0;
                ctx.stroke();

                ctx.restore();
            }

            update() {
                this.x += this.vx;
                this.y += this.vy;

                // Subtle tail particle effect
                if (Math.random() < 0.25) {
                    particles.push(new Particle(this.x, this.y, this.color, 0.3, 0.6));
                }
            }
        }

        // --- Player Ship Class ---
        class Player {
            constructor() {
                this.w = 44;
                this.h = 44;
                this.x = canvas.width / 2 - this.w / 2;
                this.y = canvas.height - 90;
                this.vx = 0;
                this.accel = 0.9;
                this.friction = 0.88;
                this.tilt = 0;
                
                this.hull = 100;
                this.maxHull = 100;
                this.shield = 100;
                this.maxShield = 100;
                this.shieldRegen = 0.08;

                this.weaponType = 'NORMAL'; 
                this.hasDrone = false;
                this.bombs = 2;
                this.lastShot = 0;
                // High rate of fire with crisp short beams
                this.shootDelay = 3; 
                this.invulnerable = 0;
            }

            draw() {
                if (this.invulnerable % 4 > 2) return;

                ctx.save();
                ctx.translate(this.x + this.w / 2, this.y + this.h / 2);
                ctx.rotate(this.tilt);

                // Engine Glow Flame
                ctx.beginPath();
                ctx.moveTo(-10, this.h / 2 - 4);
                ctx.lineTo(0, this.h / 2 + Math.random() * 20 + 10);
                ctx.lineTo(10, this.h / 2 - 4);
                ctx.fillStyle = '#ff0055';
                ctx.shadowColor = '#ff0055';
                ctx.shadowBlur = 16;
                ctx.fill();

                // Main Ship Body
                ctx.beginPath();
                ctx.moveTo(0, -this.h / 2);
                ctx.lineTo(this.w / 2, this.h / 2);
                ctx.lineTo(0, this.h / 4);
                ctx.lineTo(-this.w / 2, this.h / 2);
                ctx.closePath();
                ctx.fillStyle = '#0a192f';
                ctx.strokeStyle = '#00f3ff';
                ctx.lineWidth = 2.5;
                ctx.shadowColor = '#00f3ff';
                ctx.shadowBlur = 15;
                ctx.fill();
                ctx.stroke();

                // Shield Field Bubble
                if (this.shield > 0) {
                    ctx.beginPath();
                    ctx.arc(0, 0, this.w * 0.78, 0, Math.PI * 2);
                    ctx.strokeStyle = `rgba(0, 243, 255, ${0.25 + (this.shield / this.maxShield) * 0.5})`;
                    ctx.lineWidth = 2;
                    ctx.shadowColor = '#00f3ff';
                    ctx.shadowBlur = 12;
                    ctx.stroke();
                }

                ctx.restore();

                // Damage Smoke & Sparks
                if (this.hull < 50) {
                    particles.push(new Particle(
                        this.x + this.w / 2 + (Math.random() - 0.5) * 16,
                        this.y + this.h,
                        '#64748b', 0.4, 1.5
                    ));
                }
                if (this.hull < 25) {
                    particles.push(new Particle(
                        this.x + this.w / 2 + (Math.random() - 0.5) * 20,
                        this.y + this.h / 2,
                        '#f97316', 1.2, 1.0
                    ));
                }

                if (this.hasDrone) this.drawDrone();
            }

            drawDrone() {
                const droneX = this.x - 22 + Math.sin(frameCount * 0.1) * 6;
                const droneY = this.y + 10 + Math.cos(frameCount * 0.1) * 6;

                ctx.save();
                ctx.translate(droneX, droneY);
                ctx.beginPath();
                ctx.arc(0, 0, 6, 0, Math.PI * 2);
                ctx.fillStyle = '#eab308';
                ctx.shadowColor = '#eab308';
                ctx.shadowBlur = 10;
                ctx.fill();
                ctx.restore();
            }

            update() {
                if (keys.left) {
                    this.vx -= this.accel;
                    this.tilt = Math.max(-0.25, this.tilt - 0.04);
                } else if (keys.right) {
                    this.vx += this.accel;
                    this.tilt = Math.min(0.25, this.tilt + 0.04);
                } else {
                    this.tilt *= 0.85;
                }

                this.vx *= this.friction;
                this.x += this.vx;

                if (this.x < 10) { this.x = 10; this.vx = 0; }
                if (this.x > canvas.width - this.w - 10) { this.x = canvas.width - this.w - 10; this.vx = 0; }

                if (this.shield < this.maxShield) {
                    this.shield = Math.min(this.maxShield, this.shield + this.shieldRegen);
                    updateHUD();
                }

                // Low Health Vignette Toggle
                if (this.hull <= 30) {
                    lowHealthVignetteEl.classList.remove('hidden');
                    if (frameCount % 40 === 0) audio.playAlarm();
                } else {
                    lowHealthVignetteEl.classList.add('hidden');
                }

                if (keys.space && frameCount - this.lastShot >= this.shootDelay) {
                    this.shoot();
                    this.lastShot = frameCount;
                }

                if (this.invulnerable > 0) this.invulnerable--;
            }

            shoot() {
                audio.playLaser(this.weaponType === 'PLASMA' ? 'plasma' : (this.weaponType === 'SPREAD' ? 'beam' : 'normal'));

                // Fast short crisp lasers
                const speed = -20;
                const len = 16;

                if (this.weaponType === 'NORMAL') {
                    bullets.push(new Bullet(this.x + this.w / 2, this.y, this.vx * 0.15, speed, '#00f3ff', 4, len));
                } else if (this.weaponType === 'DUAL') {
                    bullets.push(new Bullet(this.x + 8, this.y, this.vx * 0.15, speed, '#00f3ff', 3.5, len));
                    bullets.push(new Bullet(this.x + this.w - 8, this.y, this.vx * 0.15, speed, '#00f3ff', 3.5, len));
                } else if (this.weaponType === 'SPREAD') {
                    bullets.push(new Bullet(this.x + this.w / 2, this.y, 0, speed, '#ff0055', 4.5, len + 2));
                    bullets.push(new Bullet(this.x + 5, this.y, -3.5, speed, '#ff0055', 4, len));
                    bullets.push(new Bullet(this.x + this.w - 5, this.y, 3.5, speed, '#ff0055', 4, len));
                } else if (this.weaponType === 'PLASMA') {
                    bullets.push(new Bullet(this.x + this.w / 2, this.y, this.vx * 0.15, speed - 3, '#a855f7', 7, len + 6));
                }

                if (this.hasDrone) {
                    bullets.push(new Bullet(this.x - 22, this.y + 10, 0, speed, '#eab308', 3, 12));
                }
            }

            takeDamage(amount) {
                if (this.invulnerable > 0 || debugGodMode) return;

                cameraShake = 22; // Strong Screen Shake
                this.invulnerable = 45;

                // Red Damage Flash
                damageFlashEl.style.opacity = '0.85';
                setTimeout(() => { damageFlashEl.style.opacity = '0'; }, 150);

                // Floating Damage Text Node
                floatTexts.push(new FloatingText(this.x + this.w / 2, this.y, `-${amount}`, '#ff0055', 1.4));

                if (this.shield > 0) {
                    audio.playShieldHit();
                    this.shield -= amount;
                    if (this.shield < 0) {
                        this.hull += this.shield;
                        this.shield = 0;
                    }
                } else {
                    audio.playExplosion('small');
                    this.hull -= amount;
                }

                scanlineLayer.classList.add('glitch-active');
                setTimeout(() => scanlineLayer.classList.remove('glitch-active'), 250);

                updateHUD();

                if (this.hull <= 0) gameOver();
            }
        }

        // --- Enemy Class with Animated Target Health Bars ---
        class Enemy {
            constructor(x, y, type) {
                this.x = x;
                this.y = y;
                this.type = type;
                this.w = type === 3 ? 55 : (type === 2 ? 38 : 32);
                this.h = type === 3 ? 45 : (type === 2 ? 38 : 32);
                this.hp = type === 3 ? 24 : (type === 2 ? 8 : 4);
                this.maxHp = this.hp;
                this.color = type === 1 ? '#ff0055' : (type === 2 ? '#eab308' : '#a855f7');
                this.hitFlash = 0;

                this.vx = (Math.random() - 0.5) * 2;
                this.vy = 0.8 + wave * 0.12;
            }

            draw() {
                ctx.save();
                ctx.translate(this.x + this.w / 2, this.y + this.h / 2);

                ctx.shadowBlur = 12;
                ctx.shadowColor = this.color;
                ctx.strokeStyle = this.hitFlash > 0 ? '#ffffff' : this.color;
                ctx.lineWidth = 2.5;

                if (this.type === 1) {
                    ctx.beginPath();
                    ctx.moveTo(0, this.h / 2);
                    ctx.lineTo(-this.w / 2, -this.h / 2);
                    ctx.lineTo(0, -this.h / 4);
                    ctx.lineTo(this.w / 2, -this.h / 2);
                    ctx.closePath();
                    ctx.stroke();
                } else if (this.type === 2) {
                    ctx.beginPath();
                    ctx.moveTo(0, -this.h / 2);
                    ctx.lineTo(this.w / 2, 0);
                    ctx.lineTo(0, this.h / 2);
                    ctx.lineTo(-this.w / 2, 0);
                    ctx.closePath();
                    ctx.stroke();
                } else if (this.type === 3) {
                    ctx.strokeRect(-this.w / 2, -this.h / 2, this.w, this.h);
                }

                ctx.restore();

                // Target Health Bar
                if (this.hp < this.maxHp) {
                    ctx.save();
                    ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
                    ctx.fillRect(this.x, this.y - 8, this.w, 4);
                    ctx.fillStyle = this.color;
                    ctx.shadowColor = this.color;
                    ctx.shadowBlur = 6;
                    ctx.fillRect(this.x, this.y - 8, this.w * (this.hp / this.maxHp), 4);
                    ctx.restore();
                }

                if (this.hp < this.maxHp * 0.5 && Math.random() < 0.3) {
                    if (particles.length < 240) particles.push(new Particle(this.x + this.w / 2, this.y + this.h / 2, '#64748b', 0.5, 1.2));
                }

                if (this.hitFlash > 0) this.hitFlash--;
            }

            update() {
                this.y += this.vy;

                if (this.type === 2) {
                    this.x += Math.sin(this.y * 0.04) * 2.5;
                    if (Math.random() < 0.008 + (wave * 0.002)) {
                        enemyBullets.push(new Bullet(this.x + this.w / 2, this.y + this.h, 0, 4.5, '#eab308', 3, false, true));
                    }
                } else if (this.type === 3 && Math.random() < 0.012) {
                    enemyBullets.push(new Bullet(this.x + this.w / 2, this.y + this.h, -1.5, 4, '#a855f7', 3.5, false, true));
                    enemyBullets.push(new Bullet(this.x + this.w / 2, this.y + this.h, 1.5, 4, '#a855f7', 3.5, false, true));
                }
            }
        }

        // --- Boss Class ---
        class Boss {
            constructor() {
                this.w = 160;
                this.h = 90;
                this.x = canvas.width / 2 - this.w / 2;
                this.y = -100;
                this.targetY = 70;
                this.hp = 300 + wave * 80;
                this.maxHp = this.hp;
                this.vx = 2;
                this.hitFlash = 0;
            }

            draw() {
                ctx.save();
                ctx.translate(this.x + this.w / 2, this.y + this.h / 2);

                ctx.strokeStyle = this.hitFlash > 0 ? '#ffffff' : '#ef4444';
                ctx.fillStyle = '#0f172a';
                ctx.lineWidth = 3;
                ctx.shadowColor = '#ef4444';
                ctx.shadowBlur = 20;

                ctx.beginPath();
                ctx.moveTo(-this.w / 2, -this.h / 2);
                ctx.lineTo(this.w / 2, -this.h / 2);
                ctx.lineTo(this.w / 2 - 20, this.h / 2);
                ctx.lineTo(-this.w / 2 + 20, this.h / 2);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();

                ctx.restore();

                if (this.hitFlash > 0) this.hitFlash--;
            }

            update() {
                if (this.y < this.targetY) {
                    this.y += 1.5;
                } else {
                    this.x += this.vx;
                    if (this.x < 20 || this.x > canvas.width - this.w - 20) this.vx *= -1;

                    if (frameCount % 25 === 0) {
                        enemyBullets.push(new Bullet(this.x + 30, this.y + this.h, -1, 5, '#ef4444', 4, false, true));
                        enemyBullets.push(new Bullet(this.x + this.w - 30, this.y + this.h, 1, 5, '#ef4444', 4, false, true));
                    }
                }

                document.getElementById('boss-hp-bar').style.width = `${Math.max(0, (this.hp / this.maxHp) * 100)}%`;
            }
        }

        // --- Powerup Drop Item ---
        class Powerup {
            constructor(x, y, type) {
                this.x = x;
                this.y = y;
                this.type = type;
                this.w = 22;
                this.h = 22;
                this.vy = 1.5;
            }

            draw() {
                ctx.save();
                ctx.translate(this.x + this.w / 2, this.y + this.h / 2);
                ctx.rotate(frameCount * 0.05);

                let color = '#00f3ff';
                if (this.type === 'SPREAD') color = '#ff0055';
                if (this.type === 'PLASMA') color = '#a855f7';
                if (this.type === 'DRONE') color = '#eab308';
                if (this.type === 'BOMB') color = '#f97316';
                if (this.type === 'SHIELD') color = '#3b82f6';

                ctx.strokeStyle = color;
                ctx.lineWidth = 2;
                ctx.shadowColor = color;
                ctx.shadowBlur = 12;
                ctx.strokeRect(-10, -10, 20, 20);

                ctx.font = '900 10px "Press Start 2P"';
                ctx.fillStyle = '#fff';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(this.type[0], 0, 0);

                ctx.restore();
            }

            update() {
                this.y += this.vy;
            }
        }

        // --- Helper Functions ---
        function initStars() {
            stars = [];
            for (let i = 0; i < 90; i++) {
                stars.push({
                    x: Math.random() * canvas.width,
                    y: Math.random() * canvas.height,
                    size: Math.random() * 2 + 0.8,
                    speed: Math.random() * 1.5 + 0.5,
                    layer: Math.random() * 2 + 1,
                    color: Math.random() < 0.2 ? '#00f3ff' : (Math.random() < 0.4 ? '#ff0055' : '#ffffff')
                });
            }
        }

        function spawnWave() {
            boss = null;
            document.getElementById('boss-hud').classList.add('hidden');

            if (wave % 5 === 0) {
                boss = new Boss();
                document.getElementById('boss-hud').classList.remove('hidden');
                return;
            }

            const count = 5 + wave * 2;
            const cols = Math.min(8, count);
            const spacing = (canvas.width - 100) / cols;

            for (let i = 0; i < count; i++) {
                const col = i % cols;
                const row = Math.floor(i / cols);
                const x = 50 + col * spacing;
                const y = -60 - row * 50;
                const type = (row % 3) + 1;
                enemies.push(new Enemy(x, y, type));
            }
        }

        function createExplosion(x, y, color, count = 12) {
            const available = Math.max(0, 240 - particles.length);
            const spawnCount = Math.min(count, available);
            for (let i = 0; i < spawnCount; i++) {
                particles.push(new Particle(x, y, color, 1.5, 1.2));
            }
        }

        function triggerBomb() {
            if (!gameActive || isPaused) return;
            if (player.bombs <= 0 && !debugInfiniteBombs) return;

            if (!debugInfiniteBombs) player.bombs--;

            cameraShake = 25;
            audio.playExplosion('boss');

            enemies.forEach(e => {
                createExplosion(e.x + e.w / 2, e.y + e.h / 2, e.color, 15);
                score += Math.floor(e.maxHp * 80 * comboMultiplier);
            });
            enemies = [];
            enemyBullets = [];

            if (boss) {
                boss.hp -= 100;
                boss.hitFlash = 5;
                floatTexts.push(new FloatingText(boss.x + boss.w / 2, boss.y + boss.h / 2, '-100 BOMB!', '#f97316', 1.8));
                if (boss.hp <= 0) destroyBoss();
            }

            updateHUD();
        }

        function destroyBoss() {
            if (!boss) return;
            score += Math.floor(3000 * comboMultiplier);
            createExplosion(boss.x + boss.w / 2, boss.y + boss.h / 2, '#ef4444', 50);
            audio.playExplosion('boss');
            boss = null;
            document.getElementById('boss-hud').classList.add('hidden');
            updateHUD();
        }

        function addCombo() {
            comboMultiplier = Math.min(5.0, comboMultiplier + 0.1);
            if (comboMultiplier > maxCombo) maxCombo = comboMultiplier;
            comboTimer = 180;
            updateHUD();
        }

        function updateHUD() {
            document.getElementById('hud-score').innerText = score;
            document.getElementById('hud-high').innerText = highScore;
            document.getElementById('hud-wave').innerText = wave;
            document.getElementById('hud-combo').innerText = `x${comboMultiplier.toFixed(1)}`;

            if (player) {
                const shieldPct = Math.max(0, Math.floor((player.shield / player.maxShield) * 100));
                const hullPct = Math.max(0, Math.floor((player.hull / player.maxHull) * 100));

                document.getElementById('shield-val').innerText = `${shieldPct}%`;
                document.getElementById('shield-bar').style.width = `${shieldPct}%`;
                document.getElementById('hull-val').innerText = `${hullPct}%`;
                document.getElementById('hull-bar').style.width = `${hullPct}%`;

                const bombsContainer = document.getElementById('hud-bombs');
                bombsContainer.innerHTML = '';
                for (let i = 0; i < player.bombs; i++) {
                    const b = document.createElement('div');
                    b.className = 'w-2.5 h-2.5 rounded-full bg-amber-400 shadow-[0_0_8px_#f59e0b]';
                    bombsContainer.appendChild(b);
                }
            }
        }

        function togglePause() {
            if (!gameActive) return;
            isPaused = !isPaused;
            document.getElementById('pause-overlay').classList.toggle('hidden', !isPaused);
        }

        function toggleDebugConsole() {
            isDebugOpen = !isDebugOpen;
            document.getElementById('debug-overlay').classList.toggle('hidden', !isDebugOpen);
        }

        function initGame() {
            audio.init();
            audio.startBGM();

            score = 0;
            wave = 1;
            comboMultiplier = 1.0;
            maxCombo = 1.0;
            cameraShake = 0;

            bullets = [];
            enemyBullets = [];
            enemies = [];
            particles = [];
            floatTexts = [];
            powerups = [];

            player = new Player();
            spawnWave();
            updateHUD();

            gameActive = true;
            isPaused = false;

            document.getElementById('menu-overlay').classList.add('hidden');
        }

        function gameOver() {
            gameActive = false;
            audio.stopBGM();

            if (score > highScore) {
                highScore = score;
                localStorage.setItem('nd_ultimate_high', highScore);
            }

            document.getElementById('final-score').innerText = score;
            document.getElementById('final-wave').innerText = wave;
            document.getElementById('final-combo').innerText = `x${maxCombo.toFixed(1)}`;

            document.getElementById('score-summary').classList.remove('hidden');
            document.getElementById('menu-title').innerHTML = 'GAME OVER';
            document.getElementById('menu-subtitle').innerText = 'MISSION FAILED - TRY AGAIN';
            document.getElementById('start-btn').innerText = 'RESTART MISSION';

            document.getElementById('menu-overlay').classList.remove('hidden');
        }

        // --- Main Game Loop ---
        function gameLoop() {
            requestAnimationFrame(gameLoop);

            const now = performance.now();
            const delta = now - lastFrameTime;
            lastFrameTime = now;
            currentFps = Math.round(1000 / Math.max(1, delta));
            fpsHistory.push(delta);
            if (fpsHistory.length > 60) fpsHistory.shift();

            if (isPaused) return;

            frameCount++;

            ctx.save();
            if (cameraShake > 0) {
                const rx = (Math.random() - 0.5) * cameraShake;
                const ry = (Math.random() - 0.5) * cameraShake;
                ctx.translate(rx, ry);
                cameraShake *= 0.88;
                if (cameraShake < 0.4) cameraShake = 0;
            }

            ctx.clearRect(0, 0, canvas.width, canvas.height);

            // Starfield Background
            stars.forEach(star => {
                star.y += star.speed * star.layer;
                if (star.y > canvas.height) {
                    star.y = 0;
                    star.x = Math.random() * canvas.width;
                }
                ctx.fillStyle = star.color;
                ctx.fillRect(star.x, star.y, star.size, star.size);
            });

            if (gameActive) {
                if (comboTimer > 0) {
                    comboTimer--;
                    if (comboTimer <= 0 && comboMultiplier > 1.0) {
                        comboMultiplier = 1.0;
                        updateHUD();
                    }
                }

                if (enemies.length === 0 && !boss) {
                    wave++;
                    if (wave % 2 === 0 && player.bombs < 3) player.bombs++;
                    updateHUD();
                    spawnWave();
                }

                player.update();
                player.draw();

                if (boss) {
                    boss.update();
                    boss.draw();

                    bullets.forEach((b, bIdx) => {
                        if (b.x > boss.x && b.x < boss.x + boss.w &&
                            b.y > boss.y && b.y < boss.y + boss.h) {
                            
                            const dmg = Math.floor((b.isPlasma ? 3 : 1) * debugDamageMultiplier);
                            boss.hp -= dmg;
                            boss.hitFlash = 3;
                            
                            floatTexts.push(new FloatingText(b.x, b.y, `-${dmg}`, '#00f3ff', 0.9));
                            createExplosion(b.x, b.y, '#ff0055', 3);
                            bullets.splice(bIdx, 1);

                            if (boss.hp <= 0) destroyBoss();
                        }
                    });
                }

                bullets.forEach((b, index) => {
                    b.update();
                    b.draw();
                    if (b.y < -10 || b.x < 0 || b.x > canvas.width) bullets.splice(index, 1);
                });

                enemyBullets.forEach((eb, index) => {
                    eb.update();
                    eb.draw();

                    if (eb.x > player.x && eb.x < player.x + player.w &&
                        eb.y > player.y && eb.y < player.y + player.h) {
                        
                        enemyBullets.splice(index, 1);
                        createExplosion(player.x + player.w / 2, player.y + player.h / 2, '#00f3ff', 12);
                        player.takeDamage(15);
                    }

                    if (eb.y > canvas.height + 10) enemyBullets.splice(index, 1);
                });

                enemies.forEach((enemy, eIdx) => {
                    enemy.update();
                    enemy.draw();

                    if (enemy.y + enemy.h >= canvas.height - 40) {
                        player.takeDamage(25);
                        enemies.splice(eIdx, 1);
                    }

                    bullets.forEach((b, bIdx) => {
                        if (b.x > enemy.x && b.x < enemy.x + enemy.w &&
                            b.y > enemy.y && b.y < enemy.y + enemy.h) {
                            
                            bullets.splice(bIdx, 1);
                            const baseDmg = b.isPlasma ? 2 : 1;
                            const isCrit = Math.random() < 0.25;
                            const finalDmg = Math.floor((isCrit ? baseDmg * 2 : baseDmg) * debugDamageMultiplier);

                            enemy.hp -= finalDmg;
                            enemy.hitFlash = 3;

                            floatTexts.push(new FloatingText(
                                b.x, b.y, 
                                isCrit ? `CRIT -${finalDmg}!` : `-${finalDmg}`, 
                                isCrit ? '#f59e0b' : '#00f3ff',
                                isCrit ? 1.3 : 0.9
                            ));

                            createExplosion(b.x, b.y, enemy.color, 3);

                            if (enemy.hp <= 0) {
                                createExplosion(enemy.x + enemy.w / 2, enemy.y + enemy.h / 2, enemy.color, 16);
                                audio.playExplosion(enemy.type === 3 ? 'boss' : 'small');
                                score += Math.floor(enemy.maxHp * 80 * comboMultiplier);
                                addCombo();

                                if (Math.random() < 0.18) {
                                    const pTypes = ['DUAL', 'SPREAD', 'PLASMA', 'DRONE', 'BOMB', 'SHIELD'];
                                    const selectedType = pTypes[Math.floor(Math.random() * pTypes.length)];
                                    powerups.push(new Powerup(enemy.x + enemy.w / 2, enemy.y + enemy.h / 2, selectedType));
                                }

                                enemies.splice(eIdx, 1);
                            }
                        }
                    });
                });

                powerups.forEach((p, pIdx) => {
                    p.update();
                    p.draw();

                    if (p.x > player.x && p.x < player.x + player.w &&
                        p.y > player.y && p.y < player.y + player.h) {
                        
                        audio.playPowerup();

                        if (['DUAL', 'SPREAD', 'PLASMA'].includes(p.type)) {
                            player.weaponType = p.type;
                        } else if (p.type === 'DRONE') {
                            player.hasDrone = true;
                        } else if (p.type === 'BOMB' && player.bombs < 4) {
                            player.bombs++;
                        } else if (p.type === 'SHIELD') {
                            player.shield = player.maxShield;
                        }

                        updateHUD();
                        powerups.splice(pIdx, 1);
                    }

                    if (p.y > canvas.height + 20) powerups.splice(pIdx, 1);
                });
            }

            floatTexts.forEach((ft, index) => {
                ft.update();
                ft.draw();
                if (ft.alpha <= 0) floatTexts.splice(index, 1);
            });

            particles.forEach((p, index) => {
                p.update();
                p.draw();
                if (p.life <= 0) particles.splice(index, 1);
            });

            ctx.restore();

            if (isDebugOpen) {
                updateDebugInspector();
                renderFpsChart();
            }
        }

        function updateDebugInspector() {
            const entityCount = 1 + bullets.length + enemyBullets.length + enemies.length + (boss ? 1 : 0) + particles.length + floatTexts.length + powerups.length;
            document.getElementById('dbg-entity-count').innerText = `${entityCount} Entities`;

            if (player) {
                document.getElementById('dbg-player-pos').innerText = `X: ${Math.round(player.x)}, Y: ${Math.round(player.y)}`;
                document.getElementById('dbg-player-shield').innerText = `${Math.round(player.shield)} / ${player.maxShield}`;
                document.getElementById('dbg-player-hull').innerText = `${Math.round(player.hull)} / ${player.maxHull}`;
                document.getElementById('dbg-player-weapon').innerText = player.weaponType;
            }

            document.getElementById('dbg-bullets-count').innerText = bullets.length + enemyBullets.length;
            document.getElementById('dbg-enemies-count').innerText = enemies.length + (boss ? 1 : 0);
            document.getElementById('dbg-particles-count').innerText = particles.length;
            document.getElementById('dbg-fps-val').innerText = `${currentFps} FPS`;
        }

        function renderFpsChart() {
            const chartCanvas = document.getElementById('fpsCanvas');
            const cCtx = chartCanvas.getContext('2d');
            chartCanvas.width = chartCanvas.clientWidth;
            chartCanvas.height = chartCanvas.clientHeight;

            cCtx.clearRect(0, 0, chartCanvas.width, chartCanvas.height);
            cCtx.beginPath();

            const step = chartCanvas.width / (fpsHistory.length - 1);
            for (let i = 0; i < fpsHistory.length; i++) {
                const val = Math.min(50, fpsHistory[i]);
                const y = chartCanvas.height - (val / 50) * chartCanvas.height;
                if (i === 0) cCtx.moveTo(0, y);
                else cCtx.lineTo(i * step, y);
            }

            cCtx.strokeStyle = '#00f3ff';
            cCtx.lineWidth = 1.5;
            cCtx.stroke();
        }

        // Debug Controls
        document.getElementById('toggle-debug-btn').addEventListener('click', toggleDebugConsole);
        document.getElementById('close-debug-btn').addEventListener('click', toggleDebugConsole);

        document.getElementById('dbg-godmode').addEventListener('change', (e) => { debugGodMode = e.target.checked; });
        document.getElementById('dbg-infbombs').addEventListener('change', (e) => { debugInfiniteBombs = e.target.checked; });

        document.getElementById('dbg-dmg-slider').addEventListener('input', (e) => {
            debugDamageMultiplier = parseFloat(e.target.value);
            document.getElementById('dbg-dmg-val').innerText = `x${debugDamageMultiplier.toFixed(1)}`;
        });

        document.getElementById('dbg-beam-normal').addEventListener('click', () => { if (player) player.weaponType = 'NORMAL'; });
        document.getElementById('dbg-beam-dual').addEventListener('click', () => { if (player) player.weaponType = 'DUAL'; });
        document.getElementById('dbg-beam-spread').addEventListener('click', () => { if (player) player.weaponType = 'SPREAD'; });
        document.getElementById('dbg-beam-railgun').addEventListener('click', () => { if (player) player.weaponType = 'PLASMA'; });

        document.getElementById('dbg-test-damage').addEventListener('click', () => {
            if (player) player.takeDamage(25);
        });

        document.getElementById('dbg-spawn-boss').addEventListener('click', () => {
            enemies = [];
            boss = new Boss();
            document.getElementById('boss-hud').classList.remove('hidden');
        });

        document.getElementById('dbg-spawn-powerup').addEventListener('click', () => {
            if (player) {
                const pTypes = ['DUAL', 'SPREAD', 'PLASMA', 'DRONE', 'BOMB', 'SHIELD'];
                const selectedType = pTypes[Math.floor(Math.random() * pTypes.length)];
                powerups.push(new Powerup(player.x + player.w / 2, player.y - 100, selectedType));
            }
        });

        document.getElementById('dbg-clear-enemies').addEventListener('click', () => {
            enemies = [];
            enemyBullets = [];
            if (boss) destroyBoss();
        });

        document.getElementById('resume-btn').addEventListener('click', togglePause);
        document.getElementById('start-btn').addEventListener('click', initGame);

        document.getElementById('toggle-sfx').addEventListener('change', (e) => { audio.sfxEnabled = e.target.checked; });
        document.getElementById('toggle-bgm').addEventListener('change', (e) => {
            audio.bgmEnabled = e.target.checked;
            if (!audio.bgmEnabled) audio.stopBGM();
            else if (gameActive) audio.startBGM();
        });

        initStars();
        requestAnimationFrame(gameLoop);