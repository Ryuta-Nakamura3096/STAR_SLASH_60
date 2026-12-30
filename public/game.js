(() => {
  'use strict';

  const LOGICAL_WIDTH = 960;
  const LOGICAL_HEIGHT = 600;
  const GAME_DURATION = 60;
  const MAX_HEARTS = 3;
  const HEART_BONUS = 1000;
  const COMBO_TIME_LIMIT = 3.2;
  const FEVER_DURATION = 7.0;
  const DASH_DURATION = 0.2;
  const DASH_GRACE = 0.12;
  const DASH_COOLDOWN = 0.85;
  const DASH_DISTANCE = 200;

  const STORAGE_KEYS = {
    pilotName: 'cosmic_dash_pilot_name',
    muted: 'cosmic_dash_muted',
    localRankings: 'cosmic_dash_local_rankings_v1',
  };

  const GACHA_NAMES = [
    '蒼き流星',
    '銀河エース',
    '音速ファルコン',
    'スターナイト',
    'コメット王',
    'キラメキ隊長',
    'ネオギャラクシー',
    '光速ノヴァ',
    '流星ブレイカー',
    '宇宙トラベラー',
    'サンダー星人',
    '虹色パイロット',
    'ミラクル彗星',
    'コスモレンジャー',
    'スカイハリケーン',
    'プラネット勇者',
    '無敵スターマン',
    'シャイニング翼',
  ];

  const LOCAL_SEED_RANKINGS = [
    { id: 'seed-1', name: 'ギャラクシー王', score: 26500, maxCombo: 48, defeated: 36, rankGrade: 'SS', createdAt: '2026-12-01T10:00:00.000Z' },
    { id: 'seed-2', name: '蒼き流星', score: 21400, maxCombo: 41, defeated: 30, rankGrade: 'S', createdAt: '2026-12-02T11:30:00.000Z' },
    { id: 'seed-3', name: '音速ファルコン', score: 17800, maxCombo: 34, defeated: 25, rankGrade: 'S', createdAt: '2026-12-03T14:20:00.000Z' },
    { id: 'seed-4', name: '銀河エース', score: 14200, maxCombo: 29, defeated: 21, rankGrade: 'A', createdAt: '2026-12-04T16:10:00.000Z' },
    { id: 'seed-5', name: 'スターハンター', score: 11300, maxCombo: 24, defeated: 16, rankGrade: 'A', createdAt: '2026-12-05T17:45:00.000Z' },
    { id: 'seed-6', name: 'コメット騎士', score: 8600, maxCombo: 18, defeated: 12, rankGrade: 'B', createdAt: '2026-12-06T12:00:00.000Z' },
    { id: 'seed-7', name: 'キラメキ隊長', score: 5900, maxCombo: 13, defeated: 8, rankGrade: 'B', createdAt: '2026-12-07T09:15:00.000Z' },
    { id: 'seed-8', name: 'ルーキー星人', score: 3200, maxCombo: 7, defeated: 4, rankGrade: 'C', createdAt: '2026-12-08T15:00:00.000Z' },
  ];

  function computeGrade(score) {
    if (score >= 38000) return 'SSS';
    if (score >= 25000) return 'SS';
    if (score >= 16000) return 'S';
    if (score >= 9000) return 'A';
    if (score >= 4000) return 'B';
    return 'C';
  }

  function sanitizeName(raw) {
    const cleaned = String(raw || '').replace(/[\u0000-\u001F\u007F]/g, '').trim();
    if (!cleaned) return 'ななしパイロット';
    return Array.from(cleaned).slice(0, 12).join('');
  }

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function createIcon(name, className = '') {
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('class', className ? `icon ${className}` : 'icon');
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS(svgNS, 'use');
    use.setAttribute('href', `#icon-${name}`);
    svg.appendChild(use);
    return svg;
  }

  const CANVAS_ICON_PATHS = {
    magnet: [
      'm12 15 4 4',
      'M2.352 10.648a1.205 1.205 0 0 0 0 1.704l2.296 2.296a1.205 1.205 0 0 0 1.704 0l6.029-6.029a1 1 0 1 1 3 3l-6.029 6.029a1.205 1.205 0 0 0 0 1.704l2.296 2.296a1.205 1.205 0 0 0 1.704 0l6.365-6.367A1 1 0 0 0 8.716 4.282z',
      'm5 8 4 4',
    ],
    shield: [
      'M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z',
      'M9 12h6',
      'M12 9v6',
    ],
  };

  // ---------- SoundManager (Web Audio API) ----------
  class SoundManager {
    constructor() {
      this.ctx = null;
      this.muted = localStorage.getItem(STORAGE_KEYS.muted) === '1';
    }

    ensureContext() {
      if (this.muted) return null;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    toggleMute() {
      this.muted = !this.muted;
      localStorage.setItem(STORAGE_KEYS.muted, this.muted ? '1' : '0');
      if (!this.muted) {
        this.ensureContext();
        this.playClick();
      }
      return this.muted;
    }

    tone(freqStart, freqEnd, duration, type = 'sine', volume = 0.12, delay = 0) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(40, freqStart), now);
      if (freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(volume, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    }

    playClick() {
      this.tone(520, 740, 0.06, 'triangle', 0.08);
    }

    playStart() {
      this.tone(440, 440, 0.09, 'triangle', 0.12, 0);
      this.tone(554, 554, 0.09, 'triangle', 0.12, 0.07);
      this.tone(659, 659, 0.09, 'triangle', 0.12, 0.14);
      this.tone(880, 990, 0.22, 'triangle', 0.14, 0.21);
    }

    playStar(combo) {
      const step = Math.min(combo, 24);
      const base = 523.25 * Math.pow(2, (step % 12) / 12);
      const octaveBoost = step >= 12 ? 1.5 : 1;
      const freq = Math.min(1800, base * octaveBoost);
      this.tone(freq, freq * 1.18, 0.09, 'sine', 0.09);
    }

    playGoldStar() {
      this.tone(784, 1046, 0.1, 'triangle', 0.12, 0);
      this.tone(1046, 1568, 0.16, 'sine', 0.12, 0.06);
    }

    playDash() {
      this.tone(360, 140, 0.14, 'sawtooth', 0.08);
      this.tone(720, 280, 0.1, 'triangle', 0.08);
    }

    playSlashKill(isReset) {
      this.tone(240, 70, 0.16, 'square', 0.09);
      this.tone(640, 1280, 0.12, 'triangle', 0.1, 0.02);
      if (isReset) {
        this.tone(1046, 1568, 0.11, 'sine', 0.09, 0.05);
      }
    }

    playUfoAlert() {
      this.tone(880, 1174, 0.12, 'sine', 0.09, 0);
      this.tone(1174, 880, 0.12, 'sine', 0.09, 0.12);
    }

    playUfoJackpot() {
      [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => {
        this.tone(f, f * 1.04, 0.15, 'triangle', 0.11, i * 0.045);
      });
    }

    playFeverStart() {
      [523, 659, 784, 1046, 784, 1046, 1318, 1568].forEach((f, i) => {
        this.tone(f, f * 1.02, 0.14, 'square', 0.07, i * 0.05);
      });
    }

    playPowerup() {
      this.tone(587, 880, 0.1, 'triangle', 0.11, 0);
      this.tone(880, 1318, 0.16, 'sine', 0.11, 0.08);
    }

    playHit() {
      this.tone(200, 65, 0.25, 'sawtooth', 0.15);
      this.tone(120, 50, 0.2, 'square', 0.1, 0.04);
    }

    playTick(finalTick) {
      this.tone(finalTick ? 1046 : 740, finalTick ? 1046 : 740, 0.07, 'square', 0.06);
    }

    playFinish(cleared) {
      if (cleared) {
        [523, 659, 784, 1046].forEach((f, i) => {
          this.tone(f, f, 0.2, 'triangle', 0.12, i * 0.09);
        });
        this.tone(1568, 1568, 0.42, 'sine', 0.13, 0.36);
      } else {
        [392, 349, 311, 261].forEach((f, i) => {
          this.tone(f, f * 0.94, 0.22, 'sawtooth', 0.09, i * 0.12);
        });
      }
    }
  }

  // ---------- RankingClient ----------
  class RankingClient {
    readLocal() {
      try {
        const raw = localStorage.getItem(STORAGE_KEYS.localRankings);
        if (!raw) return [...LOCAL_SEED_RANKINGS];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [...LOCAL_SEED_RANKINGS];
      } catch {
        return [...LOCAL_SEED_RANKINGS];
      }
    }

    writeLocal(entries) {
      try {
        localStorage.setItem(STORAGE_KEYS.localRankings, JSON.stringify(entries.slice(0, 50)));
      } catch {
        // ignore storage quota errors
      }
    }

    sort(entries) {
      return [...entries].sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        if (b.maxCombo !== a.maxCombo) return b.maxCombo - a.maxCombo;
        return String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
      });
    }

    async fetchRankings() {
      try {
        const res = await fetch('./api/rankings', { cache: 'no-store' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();
        if (!data || !Array.isArray(data.rankings)) throw new Error('Bad JSON');
        this.writeLocal(data.rankings);
        return { rankings: data.rankings, offline: false };
      } catch {
        return { rankings: this.sort(this.readLocal()), offline: true };
      }
    }

    async submitScore(payload) {
      const cleanEntry = {
        name: sanitizeName(payload.name),
        score: Math.max(0, Math.floor(payload.score)),
        maxCombo: Math.max(0, Math.floor(payload.maxCombo)),
        defeated: Math.max(0, Math.floor(payload.defeated)),
        rankGrade: computeGrade(payload.score),
      };

      try {
        const res = await fetch('./api/rankings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(cleanEntry),
        });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();
        if (!data || !data.ok || !Array.isArray(data.rankings)) throw new Error('Bad response');
        this.writeLocal(data.rankings);
        return { rank: data.rank, entry: data.entry, rankings: data.rankings, offline: false };
      } catch {
        const fallbackEntry = {
          ...cleanEntry,
          id: 'local-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
          createdAt: new Date().toISOString(),
        };
        const sorted = this.sort([...this.readLocal(), fallbackEntry]);
        const idx = sorted.findIndex((item) => item.id === fallbackEntry.id);
        this.writeLocal(sorted);
        return {
          rank: idx >= 0 ? idx + 1 : sorted.length,
          entry: fallbackEntry,
          rankings: sorted.slice(0, 15),
          offline: true,
        };
      }
    }

    renderTable(tbody, rankings, highlightId) {
      tbody.replaceChildren();
      const top = rankings.slice(0, 10);
      if (top.length === 0) {
        const tr = document.createElement('tr');
        const td = document.createElement('td');
        td.colSpan = 5;
        td.className = 'loading-cell';
        td.textContent = 'まだ記録がありません。一番乗りになろう！';
        tr.appendChild(td);
        tbody.appendChild(tr);
        return;
      }

      top.forEach((row, index) => {
        const place = index + 1;
        const tr = document.createElement('tr');
        if (place <= 3) tr.classList.add('top-' + place);
        if (highlightId && row.id === highlightId) tr.classList.add('current-run');

        const tdPlace = document.createElement('td');
        if (place <= 3) {
          const wrap = document.createElement('span');
          wrap.className = 'rank-cell';
          wrap.append(createIcon(place === 1 ? 'crown' : 'medal', 'rank-icon'), document.createTextNode(`${place}位`));
          tdPlace.appendChild(wrap);
        } else {
          tdPlace.textContent = `${place}位`;
        }

        const tdGrade = document.createElement('td');
        const pill = document.createElement('span');
        const grade = row.rankGrade || computeGrade(row.score || 0);
        pill.className = `grade-pill grade-${grade}`;
        pill.textContent = grade;
        tdGrade.appendChild(pill);

        const tdName = document.createElement('td');
        tdName.textContent = sanitizeName(row.name);

        const tdScore = document.createElement('td');
        tdScore.className = 'num';
        tdScore.textContent = Number(row.score || 0).toLocaleString('ja-JP');

        const tdCombo = document.createElement('td');
        tdCombo.className = 'num';
        tdCombo.textContent = `${Number(row.maxCombo || 0)}`;

        tr.append(tdPlace, tdGrade, tdName, tdScore, tdCombo);
        tbody.appendChild(tr);
      });
    }
  }

  // ---------- GameEngine ----------
  class GameEngine {
    constructor(canvas, hud, sound, onGameOver) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.hud = hud;
      this.sound = sound;
      this.onGameOver = onGameOver;

      this.dpr = 1;
      this.running = false;
      this.rafId = null;
      this.lastTime = 0;

      this.pointer = { x: LOGICAL_WIDTH / 2, y: LOGICAL_HEIGHT / 2, active: false };
      this.bgStars = this.createBgStars();
      this.lastRenderedHearts = -1;
      this.powerupIconPaths = {
        magnet: CANVAS_ICON_PATHS.magnet.map((d) => new Path2D(d)),
        shield: CANVAS_ICON_PATHS.shield.map((d) => new Path2D(d)),
      };

      this.resetState();
      this.setupCanvas();
      this.bindEvents();
      this.startLoop();
    }

    createBgStars() {
      const stars = [];
      for (let i = 0; i < 95; i += 1) {
        const layer = i % 3;
        stars.push({
          x: Math.random() * LOGICAL_WIDTH,
          y: Math.random() * LOGICAL_HEIGHT,
          size: layer === 0 ? rand(1.0, 1.8) : layer === 1 ? rand(1.5, 2.5) : rand(2.2, 3.4),
          speed: layer === 0 ? rand(12, 24) : layer === 1 ? rand(28, 48) : rand(56, 86),
          alpha: rand(0.35, 0.95),
          hue: Math.random() < 0.2 ? '#4de8ff' : Math.random() < 0.15 ? '#ffd447' : '#ffffff',
        });
      }
      return stars;
    }

    setupCanvas() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.dpr = dpr;
      this.canvas.width = Math.round(LOGICAL_WIDTH * dpr);
      this.canvas.height = Math.round(LOGICAL_HEIGHT * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    bindEvents() {
      window.addEventListener('resize', () => this.setupCanvas());

      const updatePointer = (clientX, clientY) => {
        const rect = this.canvas.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return;
        this.pointer.x = clamp(((clientX - rect.left) / rect.width) * LOGICAL_WIDTH, 12, LOGICAL_WIDTH - 12);
        this.pointer.y = clamp(((clientY - rect.top) / rect.height) * LOGICAL_HEIGHT, 12, LOGICAL_HEIGHT - 12);
        this.pointer.active = true;
      };

      this.canvas.addEventListener('pointermove', (e) => {
        updatePointer(e.clientX, e.clientY);
      });

      this.canvas.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        updatePointer(e.clientX, e.clientY);
        if (this.running) {
          this.triggerDash();
        }
      });

      this.canvas.addEventListener('contextmenu', (e) => {
        e.preventDefault();
      });
    }

    resetState() {
      this.timeLeft = GAME_DURATION;
      this.elapsed = 0;
      this.lastTickSec = 6;
      this.score = 0;
      this.combo = 0;
      this.maxCombo = 0;
      this.comboTimer = 0;
      this.defeated = 0;
      this.hearts = MAX_HEARTS;

      this.feverGauge = 0;
      this.feverTimer = 0;
      this.magnetTimer = 0;
      this.shakeTime = 0;
      this.shakeMag = 0;
      this.hitFlash = 0;
      this.dashFlash = 0;
      this.phaseAnnounce = { text: '', timer: 0, color: '#4de8ff' };

      this.ship = {
        x: LOGICAL_WIDTH / 2,
        y: LOGICAL_HEIGHT / 2,
        vx: 0,
        vy: 0,
        angle: -Math.PI / 2,
        radius: 17,
        invulnTimer: 0,
        dashTimer: 0,
        dashGraceTimer: 0,
        dashCooldown: 0,
        dashDirX: 0,
        dashDirY: -1,
        dashResetHappened: false,
      };

      this.trails = [];
      this.stars = [];
      this.enemies = [];
      this.powerups = [];
      this.particles = [];
      this.popups = [];
      this.ufo = null;
      this.ufoWarnTimer = 0;
      this.ufoSpawnTimer = 14;
      this.nextUfoFromLeft = true;

      this.starSpawnTimer = 0.2;
      this.enemySpawnTimer = 1.1;
      this.magnetSpawnTimer = 11;
      this.shieldSpawnTimer = 18;

      // Seed initial welcoming stars
      for (let i = 0; i < 8; i += 1) {
        const angle = (Math.PI * 2 * i) / 8;
        this.stars.push({
          x: LOGICAL_WIDTH / 2 + Math.cos(angle) * 155,
          y: LOGICAL_HEIGHT / 2 + Math.sin(angle) * 125,
          vx: 0,
          vy: 0,
          radius: 11,
          gold: i % 4 === 0,
          life: 10,
          pulse: Math.random() * Math.PI * 2,
        });
      }
      this.updateHud();
    }

    startGame() {
      this.resetState();
      this.pointer.x = LOGICAL_WIDTH / 2;
      this.pointer.y = LOGICAL_HEIGHT / 2;
      this.running = true;
      this.phaseAnnounce = { text: 'GO! スターを集めよう！', timer: 1.4, color: '#4de8ff' };
      this.sound.playStart();
      this.updateHud();
    }

    stopGame() {
      this.running = false;
    }

    getMultiplier() {
      const comboBonus = Math.min(4.0, Math.floor(this.combo / 5) * 0.5);
      return 1 + comboBonus;
    }

    isFever() {
      return this.feverTimer > 0;
    }

    triggerDash() {
      const s = this.ship;
      if (s.dashTimer > 0 || s.dashCooldown > 0) return;

      let dx = this.pointer.x - s.x;
      let dy = this.pointer.y - s.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 6) {
        dx /= dist;
        dy /= dist;
      } else {
        dx = Math.cos(s.angle);
        dy = Math.sin(s.angle);
      }

      s.dashDirX = dx;
      s.dashDirY = dy;
      s.angle = Math.atan2(dy, dx);
      s.dashTimer = DASH_DURATION;
      s.dashGraceTimer = DASH_DURATION + DASH_GRACE;
      s.dashCooldown = DASH_COOLDOWN;
      s.dashResetHappened = false;
      this.dashFlash = 0.25;
      this.sound.playDash();

      this.spawnBurst(s.x, s.y, this.isFever() ? '#ff5fa2' : '#4de8ff', 14, 210);
    }

    addPopup(x, y, text, color = '#ffd447', size = 18) {
      this.popups.push({
        x: clamp(x, 48, LOGICAL_WIDTH - 48),
        y: clamp(y, 28, LOGICAL_HEIGHT - 20),
        text,
        color,
        size,
        life: 0.95,
        maxLife: 0.95,
      });
    }

    spawnBurst(x, y, color, count = 12, speed = 180) {
      for (let i = 0; i < count; i += 1) {
        const a = Math.random() * Math.PI * 2;
        const sp = rand(speed * 0.3, speed);
        this.particles.push({
          x,
          y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          size: rand(2.5, 5.5),
          color,
          life: rand(0.28, 0.58),
          maxLife: 0.58,
        });
      }
    }

    addShake(mag, time) {
      this.shakeMag = Math.max(this.shakeMag, mag);
      this.shakeTime = Math.max(this.shakeTime, time);
    }

    addFever(amount) {
      if (this.isFever()) return;
      this.feverGauge = clamp(this.feverGauge + amount, 0, 100);
      if (this.feverGauge >= 100) {
        this.feverGauge = 100;
        this.feverTimer = FEVER_DURATION;
        this.magnetTimer = Math.max(this.magnetTimer, FEVER_DURATION);
        this.phaseAnnounce = { text: 'FEVER TIME! 無敵＆スコア2倍！', timer: 1.8, color: '#ff5fa2' };
        this.addPopup(this.ship.x, this.ship.y - 38, 'RAINBOW FEVER!!', '#ffd447', 26);
        this.spawnBurst(this.ship.x, this.ship.y, '#ff5fa2', 28, 280);
        this.spawnBurst(this.ship.x, this.ship.y, '#ffd447', 22, 240);
        this.addShake(7, 0.25);
        this.sound.playFeverStart();
      }
    }

    addScore(rawBase, x, y, labelPrefix = '') {
      const mult = this.getMultiplier();
      const feverMult = this.isFever() ? 2 : 1;
      const pts = Math.round(rawBase * mult * feverMult);
      this.score += pts;
      const color = this.isFever() ? '#ff9ee0' : rawBase >= 300 ? '#ffd447' : '#7ef3ff';
      const label = labelPrefix ? `${labelPrefix} +${pts}` : `+${pts}`;
      this.addPopup(x, y, label, color, rawBase >= 1000 ? 25 : rawBase >= 300 ? 20 : 16);
      return pts;
    }

    incrementCombo(amount = 1) {
      this.combo += amount;
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;
      this.comboTimer = COMBO_TIME_LIMIT;
    }

    spawnStarCluster() {
      const isLine = Math.random() < 0.45;
      if (isLine) {
        const count = Math.floor(rand(3, 6));
        const startX = rand(100, LOGICAL_WIDTH - 100);
        const startY = rand(90, LOGICAL_HEIGHT - 90);
        const angle = rand(0, Math.PI * 2);
        const step = 46;
        for (let i = 0; i < count; i += 1) {
          const sx = clamp(startX + Math.cos(angle) * step * i, 44, LOGICAL_WIDTH - 44);
          const sy = clamp(startY + Math.sin(angle) * step * i, 44, LOGICAL_HEIGHT - 44);
          this.stars.push({
            x: sx,
            y: sy,
            vx: 0,
            vy: 0,
            radius: i === count - 1 ? 13 : 10,
            gold: i === count - 1,
            life: 9.5,
            pulse: Math.random() * Math.PI * 2,
          });
        }
      } else {
        const gold = Math.random() < 0.24;
        this.stars.push({
          x: rand(52, LOGICAL_WIDTH - 52),
          y: rand(52, LOGICAL_HEIGHT - 52),
          vx: rand(-18, 18),
          vy: rand(-18, 18),
          radius: gold ? 14 : 11,
          gold,
          life: 9.0,
          pulse: Math.random() * Math.PI * 2,
        });
      }
    }

    spawnEnemy() {
      const phase = this.elapsed < 20 ? 1 : this.elapsed < 40 ? 2 : 3;
      const side = Math.floor(Math.random() * 4);
      let x;
      let y;
      const pad = 34;
      if (side === 0) { x = rand(pad, LOGICAL_WIDTH - pad); y = -pad; }
      else if (side === 1) { x = LOGICAL_WIDTH + pad; y = rand(pad, LOGICAL_HEIGHT - pad); }
      else if (side === 2) { x = rand(pad, LOGICAL_WIDTH - pad); y = LOGICAL_HEIGHT + pad; }
      else { x = -pad; y = rand(pad, LOGICAL_HEIGHT - pad); }

      const trackerChance = phase === 1 ? 0.25 : phase === 2 ? 0.42 : 0.55;
      const isTracker = Math.random() < trackerChance;
      const baseSpeed = phase === 1 ? rand(78, 118) : phase === 2 ? rand(95, 148) : rand(115, 178);
      const tx = this.ship.x + rand(-120, 120);
      const ty = this.ship.y + rand(-120, 120);
      const dirAngle = Math.atan2(ty - y, tx - x);

      this.enemies.push({
        x,
        y,
        vx: Math.cos(dirAngle) * baseSpeed,
        vy: Math.sin(dirAngle) * baseSpeed,
        speed: baseSpeed,
        radius: isTracker ? 20 : rand(17, 23),
        type: isTracker ? 'tracker' : 'drone',
        rot: rand(0, Math.PI * 2),
        rotSpeed: rand(-2.8, 2.8),
        life: 16,
      });
    }

    spawnPowerup(type) {
      this.powerups.push({
        x: rand(80, LOGICAL_WIDTH - 80),
        y: rand(80, LOGICAL_HEIGHT - 80),
        type,
        radius: 17,
        life: 10.5,
        pulse: 0,
      });
    }

    spawnUfoWarning() {
      this.nextUfoFromLeft = Math.random() < 0.5;
      this.ufoY = rand(95, LOGICAL_HEIGHT - 95);
      this.ufoWarnTimer = 1.45;
      this.sound.playUfoAlert();
    }

    spawnUfo() {
      const fromLeft = this.nextUfoFromLeft;
      this.ufo = {
        x: fromLeft ? -40 : LOGICAL_WIDTH + 40,
        y: this.ufoY,
        vx: fromLeft ? 215 : -215,
        radius: 28,
        bobPhase: 0,
      };
    }

    finishGame(cleared) {
      if (!this.running) return;
      this.running = false;
      const baseScore = this.score;
      const heartBonus = cleared ? this.hearts * HEART_BONUS : 0;
      const totalScore = baseScore + heartBonus;
      this.score = totalScore;
      this.sound.playFinish(cleared);
      this.updateHud();

      this.onGameOver({
        cleared,
        baseScore,
        heartBonus,
        totalScore,
        maxCombo: this.maxCombo,
        defeated: this.defeated,
        hearts: this.hearts,
        rankGrade: computeGrade(totalScore),
      });
    }

    startLoop() {
      this.lastTime = performance.now();
      const tick = (now) => {
        const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
        this.lastTime = now;
        this.update(dt);
        this.render();
        this.rafId = requestAnimationFrame(tick);
      };
      this.rafId = requestAnimationFrame(tick);
    }

    update(dt) {
      // Background star parallax always animates
      const speedBoost = this.isFever() ? 2.4 : this.running ? 1.0 : 0.45;
      for (const st of this.bgStars) {
        st.y += st.speed * speedBoost * dt;
        if (st.y > LOGICAL_HEIGHT + 4) {
          st.y = -4;
          st.x = Math.random() * LOGICAL_WIDTH;
        }
      }

      if (this.shakeTime > 0) {
        this.shakeTime = Math.max(0, this.shakeTime - dt);
        if (this.shakeTime === 0) this.shakeMag = 0;
      }
      if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt);
      if (this.dashFlash > 0) this.dashFlash = Math.max(0, this.dashFlash - dt);
      if (this.phaseAnnounce.timer > 0) {
        this.phaseAnnounce.timer = Math.max(0, this.phaseAnnounce.timer - dt);
      }

      // Particles & popups
      for (let i = this.particles.length - 1; i >= 0; i -= 1) {
        const p = this.particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.94;
        p.vy *= 0.94;
        p.life -= dt;
        if (p.life <= 0) this.particles.splice(i, 1);
      }

      for (let i = this.popups.length - 1; i >= 0; i -= 1) {
        const pop = this.popups[i];
        pop.y -= 44 * dt;
        pop.life -= dt;
        if (pop.life <= 0) this.popups.splice(i, 1);
      }

      for (let i = this.trails.length - 1; i >= 0; i -= 1) {
        const t = this.trails[i];
        t.life -= dt;
        if (t.life <= 0) this.trails.splice(i, 1);
      }

      if (!this.running) return;

      const prevElapsed = this.elapsed;
      this.elapsed += dt;
      this.timeLeft = Math.max(0, GAME_DURATION - this.elapsed);

      // Phase announcements
      if (prevElapsed < 20 && this.elapsed >= 20) {
        this.phaseAnnounce = { text: 'WAVE 2! ゴールデンUFO接近！', timer: 1.7, color: '#ffd447' };
      } else if (prevElapsed < 40 && this.elapsed >= 40) {
        this.phaseAnnounce = { text: 'FINAL 20秒! ラストスパート！', timer: 1.8, color: '#ff5fa2' };
      }

      // Last 5 seconds tick
      const ceilSec = Math.ceil(this.timeLeft);
      if (ceilSec <= 5 && ceilSec >= 1 && ceilSec < this.lastTickSec) {
        this.lastTickSec = ceilSec;
        this.sound.playTick(ceilSec === 1);
      }

      if (this.timeLeft <= 0) {
        this.finishGame(true);
        return;
      }

      // Combo timer
      if (this.combo > 0) {
        this.comboTimer -= dt;
        if (this.comboTimer <= 0) {
          this.combo = 0;
          this.comboTimer = 0;
        }
      }

      // Fever & Magnet timers
      if (this.feverTimer > 0) {
        this.feverTimer = Math.max(0, this.feverTimer - dt);
        this.feverGauge = (this.feverTimer / FEVER_DURATION) * 100;
        if (this.feverTimer === 0) {
          this.feverGauge = 0;
        }
      }
      if (this.magnetTimer > 0) {
        this.magnetTimer = Math.max(0, this.magnetTimer - dt);
      }

      // Update ship
      const s = this.ship;
      if (s.invulnTimer > 0) s.invulnTimer = Math.max(0, s.invulnTimer - dt);
      if (s.dashCooldown > 0) s.dashCooldown = Math.max(0, s.dashCooldown - dt);
      if (s.dashGraceTimer > 0) s.dashGraceTimer = Math.max(0, s.dashGraceTimer - dt);

      if (s.dashTimer > 0) {
        const dashSpeed = DASH_DISTANCE / DASH_DURATION;
        s.dashTimer = Math.max(0, s.dashTimer - dt);
        s.vx = s.dashDirX * dashSpeed;
        s.vy = s.dashDirY * dashSpeed;
        s.x = clamp(s.x + s.vx * dt, 22, LOGICAL_WIDTH - 22);
        s.y = clamp(s.y + s.vy * dt, 22, LOGICAL_HEIGHT - 22);
        this.trails.push({
          x: s.x,
          y: s.y,
          angle: s.angle,
          color: this.isFever() ? '#ffd447' : '#4de8ff',
          life: 0.24,
          maxLife: 0.24,
        });
      } else {
        const dx = this.pointer.x - s.x;
        const dy = this.pointer.y - s.y;
        const lerp = 1 - Math.exp(-13.5 * dt);
        s.vx = (dx * lerp) / dt;
        s.vy = (dy * lerp) / dt;
        s.x = clamp(s.x + dx * lerp, 22, LOGICAL_WIDTH - 22);
        s.y = clamp(s.y + dy * lerp, 22, LOGICAL_HEIGHT - 22);
        if (Math.hypot(dx, dy) > 4) {
          s.angle = Math.atan2(dy, dx);
        }
        if (this.isFever() && Math.random() < 0.65) {
          this.trails.push({
            x: s.x,
            y: s.y,
            angle: s.angle,
            color: `hsl(${(this.elapsed * 320) % 360}, 95%, 65%)`,
            life: 0.22,
            maxLife: 0.22,
          });
        }
      }

      // Spawners
      const phase = this.elapsed < 20 ? 1 : this.elapsed < 40 ? 2 : 3;
      this.starSpawnTimer -= dt;
      if (this.starSpawnTimer <= 0 && this.stars.length < 22) {
        this.spawnStarCluster();
        this.starSpawnTimer = this.isFever() ? 0.65 : phase === 3 ? 0.95 : 1.15;
      }

      this.enemySpawnTimer -= dt;
      const maxEnemies = phase === 1 ? 6 : phase === 2 ? 9 : 12;
      if (this.enemySpawnTimer <= 0 && this.enemies.length < maxEnemies) {
        this.spawnEnemy();
        this.enemySpawnTimer = phase === 1 ? 1.55 : phase === 2 ? 1.15 : 0.85;
      }

      this.magnetSpawnTimer -= dt;
      if (this.magnetSpawnTimer <= 0) {
        this.spawnPowerup('magnet');
        this.magnetSpawnTimer = rand(14, 19);
      }

      this.shieldSpawnTimer -= dt;
      if (this.shieldSpawnTimer <= 0) {
        if (this.hearts < MAX_HEARTS) {
          this.spawnPowerup('shield');
        }
        this.shieldSpawnTimer = rand(16, 22);
      }

      if (!this.ufo && this.ufoWarnTimer <= 0) {
        this.ufoSpawnTimer -= dt;
        if (this.ufoSpawnTimer <= 0) {
          this.spawnUfoWarning();
          this.ufoSpawnTimer = rand(13, 17);
        }
      }
      if (this.ufoWarnTimer > 0) {
        this.ufoWarnTimer -= dt;
        if (this.ufoWarnTimer <= 0) {
          this.spawnUfo();
        }
      }

      // Update Stars & collect
      const magnetActive = this.magnetTimer > 0 || this.isFever();
      const magnetRadius = this.isFever() ? 270 : 195;
      for (let i = this.stars.length - 1; i >= 0; i -= 1) {
        const st = this.stars[i];
        st.life -= dt;
        st.pulse += dt * 5;
        st.x = clamp(st.x + st.vx * dt, 28, LOGICAL_WIDTH - 28);
        st.y = clamp(st.y + st.vy * dt, 28, LOGICAL_HEIGHT - 28);

        const ddx = s.x - st.x;
        const ddy = s.y - st.y;
        const dist = Math.hypot(ddx, ddy);
        if (magnetActive && dist < magnetRadius && dist > 1) {
          const pull = 460 * dt;
          st.x += (ddx / dist) * pull;
          st.y += (ddy / dist) * pull;
        }

        if (dist < s.radius + st.radius + 10) {
          this.incrementCombo(1);
          if (st.gold) {
            this.addScore(300, st.x, st.y, 'GOLD');
            this.addFever(12);
            this.spawnBurst(st.x, st.y, '#ffd447', 12, 160);
            this.sound.playGoldStar();
          } else {
            this.addScore(100, st.x, st.y);
            this.addFever(6);
            this.spawnBurst(st.x, st.y, '#4de8ff', 7, 130);
            this.sound.playStar(this.combo);
          }
          this.stars.splice(i, 1);
          continue;
        }

        if (st.life <= 0) {
          this.stars.splice(i, 1);
        }
      }

      // Update Powerups
      for (let i = this.powerups.length - 1; i >= 0; i -= 1) {
        const pw = this.powerups[i];
        pw.life -= dt;
        pw.pulse += dt * 4.5;
        const dist = Math.hypot(s.x - pw.x, s.y - pw.y);
        if (dist < s.radius + pw.radius + 10) {
          this.sound.playPowerup();
          if (pw.type === 'magnet') {
            this.magnetTimer = Math.max(this.magnetTimer, 5.0);
            this.addPopup(pw.x, pw.y, 'MAGNET 5s!', '#4de8ff', 20);
            this.spawnBurst(pw.x, pw.y, '#4de8ff', 16, 190);
          } else {
            if (this.hearts < MAX_HEARTS) {
              this.hearts += 1;
              this.addPopup(pw.x, pw.y, 'SHIELD +1!', '#4ef59f', 20);
            } else {
              this.addScore(500, pw.x, pw.y, 'MAX');
            }
            this.spawnBurst(pw.x, pw.y, '#4ef59f', 16, 190);
          }
          this.powerups.splice(i, 1);
          continue;
        }
        if (pw.life <= 0) {
          this.powerups.splice(i, 1);
        }
      }

      // Update Enemies & combat
      const isAttacking = s.dashTimer > 0 || s.dashGraceTimer > 0 || this.isFever();
      for (let i = this.enemies.length - 1; i >= 0; i -= 1) {
        const e = this.enemies[i];
        e.life -= dt;
        e.rot += e.rotSpeed * dt;

        if (e.type === 'tracker') {
          const tx = s.x - e.x;
          const ty = s.y - e.y;
          const d = Math.hypot(tx, ty) || 1;
          const steer = 1.65 * dt;
          e.vx += ((tx / d) * e.speed - e.vx) * steer;
          e.vy += ((ty / d) * e.speed - e.vy) * steer;
        }

        e.x += e.vx * dt;
        e.y += e.vy * dt;

        if (
          e.life <= 0 ||
          e.x < -80 || e.x > LOGICAL_WIDTH + 80 ||
          e.y < -80 || e.y > LOGICAL_HEIGHT + 80
        ) {
          this.enemies.splice(i, 1);
          continue;
        }

        const dist = Math.hypot(s.x - e.x, s.y - e.y);
        const attackPadding = isAttacking ? 18 : -2;
        if (dist < s.radius + e.radius + attackPadding) {
          if (isAttacking) {
            this.defeated += 1;
            this.incrementCombo(1);
            this.addScore(350, e.x, e.y, 'SLASH!');
            this.addFever(11);
            this.spawnBurst(e.x, e.y, '#ff5263', 16, 220);
            this.spawnBurst(e.x, e.y, '#ffd447', 10, 170);
            this.addShake(4.5, 0.14);

            // Reset Dash cooldown on Dash kill!
            let didReset = false;
            if (s.dashTimer > 0 || s.dashGraceTimer > 0) {
              s.dashCooldown = 0;
              if (!s.dashResetHappened) {
                s.dashResetHappened = true;
                didReset = true;
                this.addPopup(s.x, s.y - 32, 'DASH RESET!', '#4ef59f', 19);
              }
            }
            this.sound.playSlashKill(didReset);
            this.enemies.splice(i, 1);
            continue;
          }

          if (s.invulnTimer <= 0) {
            this.hearts -= 1;
            this.combo = Math.floor(this.combo / 2);
            s.invulnTimer = 1.5;
            this.hitFlash = 0.35;
            this.addShake(9, 0.3);
            this.sound.playHit();
            this.addPopup(s.x, s.y - 26, 'OUCH! -1 SHIELD', '#ff5263', 22);
            this.spawnBurst(e.x, e.y, '#ff5263', 18, 220);
            this.enemies.splice(i, 1);

            if (this.hearts <= 0) {
              this.finishGame(false);
              return;
            }
          }
        }
      }

      // Update Golden UFO
      if (this.ufo) {
        const u = this.ufo;
        u.bobPhase += dt * 5;
        u.x += u.vx * dt;
        const uy = u.y + Math.sin(u.bobPhase) * 20;

        if (u.x < -75 || u.x > LOGICAL_WIDTH + 75) {
          this.ufo = null;
        } else {
          const dist = Math.hypot(s.x - u.x, s.y - uy);
          if (isAttacking && dist < s.radius + u.radius + 20) {
            this.defeated += 1;
            this.incrementCombo(3);
            this.addScore(1500, u.x, uy, 'UFO JACKPOT!!');
            this.addFever(28);
            s.dashCooldown = 0;
            this.addPopup(s.x, s.y - 38, 'DASH RESET!', '#4ef59f', 20);
            this.spawnBurst(u.x, uy, '#ffd447', 26, 280);
            this.spawnBurst(u.x, uy, '#ff5fa2', 18, 240);
            this.addShake(8, 0.25);
            this.sound.playUfoJackpot();

            // Burst of bonus gold stars
            for (let k = 0; k < 5; k += 1) {
              const a = (Math.PI * 2 * k) / 5;
              this.stars.push({
                x: clamp(u.x + Math.cos(a) * 52, 40, LOGICAL_WIDTH - 40),
                y: clamp(uy + Math.sin(a) * 52, 40, LOGICAL_HEIGHT - 40),
                vx: Math.cos(a) * 28,
                vy: Math.sin(a) * 28,
                radius: 13,
                gold: true,
                life: 8.5,
                pulse: 0,
              });
            }
            this.ufo = null;
          }
        }
      }

      this.updateHud();
    }

    updateHud() {
      this.hud.score.textContent = this.score.toLocaleString('ja-JP');
      this.hud.combo.textContent = String(this.combo);
      this.hud.multiplier.textContent = `x${this.getMultiplier().toFixed(1)}`;
      const comboPct = this.combo > 0 ? clamp((this.comboTimer / COMBO_TIME_LIMIT) * 100, 0, 100) : 0;
      this.hud.comboBar.style.width = `${comboPct}%`;

      this.hud.timer.textContent = this.timeLeft.toFixed(1);
      this.hud.timerCard.classList.toggle('danger', this.running && this.timeLeft <= 10);

      if (this.lastRenderedHearts !== this.hearts) {
        this.lastRenderedHearts = this.hearts;
        this.hud.hearts.replaceChildren();
        for (let i = 0; i < MAX_HEARTS; i += 1) {
          this.hud.hearts.appendChild(
            createIcon('heart', i < this.hearts ? 'heart-icon active' : 'heart-icon lost')
          );
        }
        this.hud.hearts.setAttribute('aria-label', `シールド${this.hearts}`);
      }

      const feverPct = Math.round(this.feverGauge);
      this.hud.feverBar.style.width = `${clamp(this.feverGauge, 0, 100)}%`;
      if (this.isFever()) {
        this.hud.feverCard.classList.add('active');
        this.hud.feverLabel.textContent = 'FEVER x2!';
        this.hud.feverPct.textContent = `${this.feverTimer.toFixed(1)}s`;
      } else {
        this.hud.feverCard.classList.remove('active');
        this.hud.feverLabel.textContent = 'フィーバー';
        this.hud.feverPct.textContent = `${feverPct}%`;
      }
    }

    drawStarShape(ctx, cx, cy, spikes, outerR, innerR) {
      let rot = -Math.PI / 2;
      const step = Math.PI / spikes;
      ctx.beginPath();
      ctx.moveTo(cx, cy - outerR);
      for (let i = 0; i < spikes; i += 1) {
        ctx.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
        rot += step;
        ctx.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
        rot += step;
      }
      ctx.closePath();
    }

    render() {
      const ctx = this.ctx;
      ctx.save();

      // Screen shake
      if (this.shakeTime > 0 && this.shakeMag > 0) {
        const sx = (Math.random() - 0.5) * this.shakeMag * 2;
        const sy = (Math.random() - 0.5) * this.shakeMag * 2;
        ctx.translate(sx, sy);
      }

      // Space backdrop
      const grad = ctx.createLinearGradient(0, 0, 0, LOGICAL_HEIGHT);
      if (this.isFever()) {
        const hue = (this.elapsed * 90) % 360;
        grad.addColorStop(0, `hsl(${hue}, 48%, 14%)`);
        grad.addColorStop(0.5, `hsl(${(hue + 60) % 360}, 45%, 10%)`);
        grad.addColorStop(1, `hsl(${(hue + 120) % 360}, 50%, 14%)`);
      } else {
        grad.addColorStop(0, '#070b1e');
        grad.addColorStop(0.5, '#0b1230');
        grad.addColorStop(1, '#050816');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

      // Subtle sci-fi grid
      ctx.save();
      ctx.strokeStyle = this.isFever() ? 'rgba(255, 130, 210, 0.16)' : 'rgba(77, 232, 255, 0.06)';
      ctx.lineWidth = 1;
      const gridSize = 60;
      const offsetY = (this.elapsed * (this.isFever() ? 90 : 28)) % gridSize;
      for (let x = 0; x <= LOGICAL_WIDTH; x += gridSize) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, LOGICAL_HEIGHT);
        ctx.stroke();
      }
      for (let y = offsetY - gridSize; y <= LOGICAL_HEIGHT + gridSize; y += gridSize) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(LOGICAL_WIDTH, y);
        ctx.stroke();
      }
      ctx.restore();

      // Parallax background stars
      for (const st of this.bgStars) {
        ctx.globalAlpha = st.alpha;
        ctx.fillStyle = st.hue;
        ctx.beginPath();
        ctx.arc(st.x, st.y, st.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Dash trails
      for (const t of this.trails) {
        const ratio = t.life / t.maxLife;
        ctx.save();
        ctx.translate(t.x, t.y);
        ctx.rotate(t.angle);
        ctx.globalAlpha = ratio * 0.55;
        ctx.fillStyle = t.color;
        ctx.beginPath();
        ctx.moveTo(20 * ratio + 6, 0);
        ctx.lineTo(-14, -12 * ratio - 2);
        ctx.lineTo(-8, 0);
        ctx.lineTo(-14, 12 * ratio + 2);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Magnet aura
      if (this.running && (this.magnetTimer > 0 || this.isFever())) {
        const r = this.isFever() ? 245 : 175;
        ctx.save();
        ctx.strokeStyle = this.isFever() ? 'rgba(255, 212, 71, 0.25)' : 'rgba(77, 232, 255, 0.22)';
        ctx.lineWidth = 2;
        ctx.setLineDash([10, 10]);
        ctx.beginPath();
        ctx.arc(this.ship.x, this.ship.y, r + Math.sin(this.elapsed * 8) * 6, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Stars
      for (const st of this.stars) {
        const scale = 1 + Math.sin(st.pulse) * 0.14;
        const blink = st.life < 2 ? 0.45 + 0.55 * Math.sin(this.elapsed * 22) : 1;
        ctx.save();
        ctx.globalAlpha = blink;
        ctx.translate(st.x, st.y);
        ctx.rotate(Math.sin(st.pulse * 0.5) * 0.35);
        ctx.fillStyle = st.gold ? '#ffd447' : '#4de8ff';
        ctx.shadowColor = st.gold ? '#ffd447' : '#4de8ff';
        ctx.shadowBlur = st.gold ? 18 : 12;
        this.drawStarShape(ctx, 0, 0, 5, st.radius * 1.25 * scale, st.radius * 0.55 * scale);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, 0, st.radius * 0.28, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Powerups
      for (const pw of this.powerups) {
        const scale = 1 + Math.sin(pw.pulse) * 0.12;
        ctx.save();
        ctx.translate(pw.x, pw.y);
        ctx.scale(scale, scale);
        const strokeColor = pw.type === 'magnet' ? '#4de8ff' : '#4ef59f';
        ctx.fillStyle = pw.type === 'magnet' ? 'rgba(77, 232, 255, 0.22)' : 'rgba(78, 245, 159, 0.22)';
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, pw.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        const paths = pw.type === 'magnet' ? this.powerupIconPaths.magnet : this.powerupIconPaths.shield;
        ctx.save();
        ctx.scale(0.84, 0.84);
        ctx.translate(-12, -12);
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (const p of paths) {
          ctx.stroke(p);
        }
        ctx.restore();
        ctx.restore();
      }

      // UFO warning indicator
      if (this.running && this.ufoWarnTimer > 0) {
        const blink = Math.sin(this.elapsed * 26) > 0;
        if (blink) {
          const fromLeft = this.nextUfoFromLeft;
          const wx = fromLeft ? 54 : LOGICAL_WIDTH - 54;
          ctx.save();
          ctx.translate(wx, this.ufoY);
          ctx.fillStyle = '#ffd447';
          ctx.shadowColor = '#ffd447';
          ctx.shadowBlur = 16;
          ctx.font = '900 15px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('UFO', fromLeft ? -8 : 8, 0);
          ctx.beginPath();
          if (fromLeft) {
            ctx.moveTo(18, -6);
            ctx.lineTo(29, 0);
            ctx.lineTo(18, 6);
          } else {
            ctx.moveTo(-18, -6);
            ctx.lineTo(-29, 0);
            ctx.lineTo(-18, 6);
          }
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }

      // Golden UFO
      if (this.ufo) {
        const u = this.ufo;
        const uy = u.y + Math.sin(u.bobPhase) * 20;
        ctx.save();
        ctx.translate(u.x, uy);
        ctx.shadowColor = '#ffd447';
        ctx.shadowBlur = 22;
        // Dome
        ctx.fillStyle = '#7ef3ff';
        ctx.beginPath();
        ctx.arc(0, -6, 15, Math.PI, 0);
        ctx.fill();
        // Saucer body
        ctx.fillStyle = '#ffd447';
        ctx.beginPath();
        ctx.ellipse(0, 2, 29, 12, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fff5c2';
        ctx.lineWidth = 2;
        ctx.stroke();
        // Lights
        for (let l = -18; l <= 18; l += 12) {
          ctx.fillStyle = (Math.floor(this.elapsed * 12) + l) % 2 === 0 ? '#ff5fa2' : '#4ef59f';
          ctx.beginPath();
          ctx.arc(l, 4, 3.3, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Enemies (Red Meteor Drones)
      for (const e of this.enemies) {
        ctx.save();
        ctx.translate(e.x, e.y);
        ctx.rotate(e.rot);
        const color = e.type === 'tracker' ? '#ff3f6c' : '#ff6b4a';
        ctx.shadowColor = color;
        ctx.shadowBlur = 14;
        ctx.fillStyle = color;
        const spikes = e.type === 'tracker' ? 6 : 8;
        this.drawStarShape(ctx, 0, 0, spikes, e.radius * 1.15, e.radius * 0.72);
        ctx.fill();
        ctx.strokeStyle = '#ffd1d9';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        // Glowing core
        ctx.fillStyle = '#240711';
        ctx.beginPath();
        ctx.arc(0, 0, e.radius * 0.34, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffe066';
        ctx.beginPath();
        ctx.arc(0, 0, e.radius * 0.16, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Ship
      this.renderShip(ctx);

      // Particles
      for (const p of this.particles) {
        const a = clamp(p.life / p.maxLife, 0, 1);
        ctx.globalAlpha = a;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * a + 1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Floating Popups
      for (const pop of this.popups) {
        const a = clamp(pop.life / pop.maxLife, 0, 1);
        ctx.save();
        ctx.globalAlpha = a;
        ctx.font = `900 ${pop.size}px "Hiragino Kaku Gothic ProN", sans-serif`;
        ctx.textAlign = 'center';
        ctx.strokeStyle = 'rgba(5, 8, 22, 0.85)';
        ctx.lineWidth = 4;
        ctx.strokeText(pop.text, pop.x, pop.y);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, pop.x, pop.y);
        ctx.restore();
      }

      // Phase Announcement Banner
      if (this.running && this.phaseAnnounce.timer > 0) {
        const alpha = clamp(this.phaseAnnounce.timer, 0, 1);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = '900 28px "Hiragino Kaku Gothic ProN", sans-serif';
        ctx.textAlign = 'center';
        ctx.strokeStyle = 'rgba(5, 8, 22, 0.88)';
        ctx.lineWidth = 6;
        ctx.strokeText(this.phaseAnnounce.text, LOGICAL_WIDTH / 2, 76);
        ctx.fillStyle = this.phaseAnnounce.color;
        ctx.fillText(this.phaseAnnounce.text, LOGICAL_WIDTH / 2, 76);
        ctx.restore();
      }

      // Screen flashes
      if (this.hitFlash > 0) {
        ctx.fillStyle = `rgba(255, 65, 90, ${this.hitFlash * 0.7})`;
        ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
      }
      if (this.dashFlash > 0) {
        ctx.fillStyle = `rgba(77, 232, 255, ${this.dashFlash * 0.25})`;
        ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
      }

      // Custom reticle with Dash cooldown arc
      if (this.running) {
        this.renderReticle(ctx);
      }

      ctx.restore();
    }

    renderShip(ctx) {
      const s = this.ship;
      if (s.invulnTimer > 0 && Math.floor(this.elapsed * 20) % 2 === 0 && !this.isFever() && s.dashTimer <= 0) {
        return;
      }

      ctx.save();
      ctx.translate(s.x, s.y);

      const isAttacking = s.dashTimer > 0 || s.dashGraceTimer > 0 || this.isFever();
      if (isAttacking) {
        ctx.strokeStyle = this.isFever() ? '#ffd447' : '#4de8ff';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, s.radius + 11 + Math.sin(this.elapsed * 30) * 2, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.rotate(s.angle);
      const glow = this.isFever()
        ? `hsl(${(this.elapsed * 360) % 360}, 95%, 65%)`
        : s.dashTimer > 0
          ? '#4ef59f'
          : '#4de8ff';

      // Engine flame
      ctx.fillStyle = this.isFever() ? '#ffd447' : '#ff8c42';
      const flameLen = s.dashTimer > 0 ? 28 + Math.random() * 10 : 12 + Math.random() * 6;
      ctx.beginPath();
      ctx.moveTo(-12, -5);
      ctx.lineTo(-12 - flameLen, 0);
      ctx.lineTo(-12, 5);
      ctx.closePath();
      ctx.fill();

      // Ship hull
      ctx.shadowColor = glow;
      ctx.shadowBlur = isAttacking ? 24 : 14;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(22, 0);
      ctx.lineTo(-12, -14);
      ctx.lineTo(-7, 0);
      ctx.lineTo(-12, 14);
      ctx.closePath();
      ctx.fill();

      // Wing accents
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.moveTo(8, 0);
      ctx.lineTo(-10, -11);
      ctx.lineTo(-6, -3);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(8, 0);
      ctx.lineTo(-10, 11);
      ctx.lineTo(-6, 3);
      ctx.closePath();
      ctx.fill();

      // Cockpit
      ctx.fillStyle = '#18336e';
      ctx.beginPath();
      ctx.ellipse(4, 0, 6.5, 3.8, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    renderReticle(ctx) {
      const { x, y } = this.pointer;
      const readyRatio = clamp(1 - this.ship.dashCooldown / DASH_COOLDOWN, 0, 1);
      const isReady = readyRatio >= 1;

      ctx.save();
      ctx.translate(x, y);

      // Base ring
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 15, 0, Math.PI * 2);
      ctx.stroke();

      // Cooldown arc
      ctx.strokeStyle = isReady ? '#4ef59f' : '#4de8ff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 15, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * readyRatio);
      ctx.stroke();

      // Center dot
      ctx.fillStyle = isReady ? '#ffd447' : '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, 3, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  // ---------- Bootstrap ----------
  const el = {
    canvasWrap: document.getElementById('canvasWrap'),
    canvas: document.getElementById('gameCanvas'),
    hudScore: document.getElementById('hudScore'),
    hudCombo: document.getElementById('hudCombo'),
    hudMultiplier: document.getElementById('hudMultiplier'),
    hudComboBar: document.getElementById('hudComboBar'),
    hudTimer: document.getElementById('hudTimer'),
    hudHearts: document.getElementById('hudHearts'),
    hudFeverLabel: document.getElementById('hudFeverLabel'),
    hudFeverPct: document.getElementById('hudFeverPct'),
    hudFeverBar: document.getElementById('hudFeverBar'),
    muteBtn: document.getElementById('muteBtn'),
    titleBtn: document.getElementById('titleBtn'),

    titleScreen: document.getElementById('titleScreen'),
    pilotName: document.getElementById('pilotName'),
    gachaBtn: document.getElementById('gachaBtn'),
    startBtn: document.getElementById('startBtn'),
    refreshRankBtn: document.getElementById('refreshRankBtn'),
    titleRankingBody: document.getElementById('titleRankingBody'),
    rankingStatus: document.getElementById('rankingStatus'),

    resultScreen: document.getElementById('resultScreen'),
    resultReason: document.getElementById('resultReason'),
    resultGrade: document.getElementById('resultGrade'),
    placementBadge: document.getElementById('placementBadge'),
    resultPilotName: document.getElementById('resultPilotName'),
    resBaseScore: document.getElementById('resBaseScore'),
    resHeartBonus: document.getElementById('resHeartBonus'),
    resTotalScore: document.getElementById('resTotalScore'),
    resMaxCombo: document.getElementById('resMaxCombo'),
    resDefeated: document.getElementById('resDefeated'),
    resultSaveNote: document.getElementById('resultSaveNote'),
    resultRankingBody: document.getElementById('resultRankingBody'),
    retryBtn: document.getElementById('retryBtn'),
    backTitleBtn: document.getElementById('backTitleBtn'),
  };

  const sound = new SoundManager();
  const rankingClient = new RankingClient();

  function updateMuteLabel() {
    const label = document.createElement('span');
    label.textContent = sound.muted ? '音OFF' : '音ON';
    el.muteBtn.replaceChildren(createIcon(sound.muted ? 'volume-x' : 'volume-2'), label);
  }
  updateMuteLabel();

  const savedName = localStorage.getItem(STORAGE_KEYS.pilotName);
  el.pilotName.value = savedName ? sanitizeName(savedName) : pickRandomName();

  function pickRandomName() {
    const current = el.pilotName ? el.pilotName.value : '';
    const candidates = GACHA_NAMES.filter((n) => n !== current);
    return candidates[Math.floor(Math.random() * candidates.length)] || GACHA_NAMES[0];
  }

  function savePilotName() {
    const name = sanitizeName(el.pilotName.value);
    el.pilotName.value = name;
    localStorage.setItem(STORAGE_KEYS.pilotName, name);
    return name;
  }

  async function refreshTitleRankings() {
    const { rankings, offline } = await rankingClient.fetchRankings();
    rankingClient.renderTable(el.titleRankingBody, rankings, null);
    el.rankingStatus.textContent = offline
      ? 'ローカル保存モードで表示中'
      : 'サーバーランキング最新';
  }

  function showTitle() {
    engine.stopGame();
    el.canvasWrap.classList.remove('playing');
    el.resultScreen.classList.add('hidden');
    el.titleScreen.classList.remove('hidden');
    refreshTitleRankings();
  }

  function startRun() {
    savePilotName();
    el.titleScreen.classList.add('hidden');
    el.resultScreen.classList.add('hidden');
    el.canvasWrap.classList.add('playing');
    engine.startGame();
  }

  async function handleGameOver(summary) {
    el.canvasWrap.classList.remove('playing');
    const name = savePilotName();

    el.resultReason.textContent = summary.cleared
      ? 'TIME UP! 60秒クリア！'
      : 'SHIELD DOWN... またチャレンジ！';
    el.resultGrade.textContent = summary.rankGrade;
    el.resultGrade.className = `grade-badge grade-${summary.rankGrade}`;
    el.resultPilotName.textContent = `パイロット：${name}`;
    el.resBaseScore.textContent = summary.baseScore.toLocaleString('ja-JP');
    el.resHeartBonus.textContent = summary.heartBonus.toLocaleString('ja-JP');
    el.resTotalScore.textContent = summary.totalScore.toLocaleString('ja-JP');
    el.resMaxCombo.textContent = String(summary.maxCombo);
    el.resDefeated.textContent = String(summary.defeated);
    el.placementBadge.textContent = 'ランキング登録中...';
    el.resultSaveNote.textContent = '';

    el.resultScreen.classList.remove('hidden');

    const result = await rankingClient.submitScore({
      name,
      score: summary.totalScore,
      maxCombo: summary.maxCombo,
      defeated: summary.defeated,
    });

    if (result.rank <= 10) {
      el.placementBadge.replaceChildren(
        createIcon('award'),
        document.createTextNode(`第${result.rank}位にランクイン！`)
      );
    } else {
      el.placementBadge.textContent = `今回 ${result.rank}位（TOP10をめざそう！）`;
    }
    el.resultSaveNote.textContent = result.offline ? 'ローカル保存完了' : 'ランキング保存完了！';
    rankingClient.renderTable(el.resultRankingBody, result.rankings, result.entry && result.entry.id);
  }

  const engine = new GameEngine(
    el.canvas,
    {
      score: el.hudScore,
      combo: el.hudCombo,
      multiplier: el.hudMultiplier,
      comboBar: el.hudComboBar,
      timer: el.hudTimer,
      timerCard: document.querySelector('.hud-timer'),
      hearts: el.hudHearts,
      feverCard: document.querySelector('.hud-fever'),
      feverLabel: el.hudFeverLabel,
      feverPct: el.hudFeverPct,
      feverBar: el.hudFeverBar,
    },
    sound,
    handleGameOver
  );

  // UI Events (100% mouse playable)
  el.muteBtn.addEventListener('click', () => {
    sound.toggleMute();
    updateMuteLabel();
  });

  el.titleBtn.addEventListener('click', () => {
    sound.playClick();
    showTitle();
  });

  el.gachaBtn.addEventListener('click', () => {
    sound.playClick();
    el.pilotName.value = pickRandomName();
    savePilotName();
  });

  el.pilotName.addEventListener('change', () => {
    savePilotName();
  });

  el.refreshRankBtn.addEventListener('click', () => {
    sound.playClick();
    refreshTitleRankings();
  });

  el.startBtn.addEventListener('click', () => {
    sound.ensureContext();
    startRun();
  });

  el.retryBtn.addEventListener('click', () => {
    sound.ensureContext();
    startRun();
  });

  el.backTitleBtn.addEventListener('click', () => {
    sound.playClick();
    showTitle();
  });

  refreshTitleRankings();
})();
