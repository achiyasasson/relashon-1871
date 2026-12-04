(function() {
  var W = 720, H = 450;
  var _mode = 'archery'; // 'archery' | 'defense'
  var _running = false;
  var _paused = false;
  var _pickingUpgrade = false;
  var _modalOpen = false;
  var _rafId = null;
  var _lastTs = 0;
  var _elapsed = 0;

  // Core stats
  var _score = 0;
  var _combo = 1;
  var _streak = 0;
  var _maxCombo = 1;
  var _shotsFired = 0;
  var _shotsHit = 0;
  var _bullseyes = 0;
  var _bossesDefeated = 0;

  // Progression & resources
  var _stage = 1;
  var _stageProgress = 0;
  var _stageGoal = 220;
  var _timeLeft = 55;
  var _lastTickSec = 6;
  var _hearts = 3;
  var _maxHearts = 3;
  var _wave = 1;
  var _waveKills = 0;
  var _waveGoal = 10;
  var _spawnTimer = 0;
  var _healCooldown = 14;
  var _cachedBest = 0;

  // Modern tactical systems
  var _ultCharge = 0;       // 0..100
  var _focusEnergy = 100;   // 0..100 bullet-time stamina for archery
  var _timeScale = 1;       // smooth slow-mo factor
  var _hitStop = 0;         // micro freeze-frame on huge hits
  var _wind = 0;            // px/s^2 horizontal acceleration in archery
  var _novaWave = 0;        // visual expanding nova radius in defense
  var _boss = null;         // active boss object (both modes!)
  var _wingmen = [];        // defense orbital laser drones
  var _lasers = [];         // wingman beam visual flashes
  var _enemyBolts = [];     // orbiter enemy shots in defense

  // Roguelite upgrades (reset every run)
  var _upg = {};
  var _upgIcons = [];
  var _pendingChoices = [];

  // Entities & juice
  var _arrows = [];
  var _targets = [];
  var _particles = [];
  var _rings = [];
  var _floats = [];
  var _banners = [];

  var _shake = 0;
  var _shakeX = 0;
  var _shakeY = 0;
  var _shieldFlash = 0;
  var _shieldHealFlash = 0;
  var _shieldInvuln = 0;
  var _bowTwang = 0;
  var _bowRecoil = 0;
  var _muzzleFlash = 0;
  var _radarAngle = 0;
  var _hintTimer = 0;
  var _hasShot = false;

  // Input
  var _dragging = false;
  var _activePointerId = null;
  var _dragStart = null;
  var _dragCurr = null;
  var _aimAngle = -Math.PI / 2;
  var _targetAimAngle = -Math.PI / 2;
  var _autoFireTimer = 0;
  var _pointerDown = false;
  var _lastPullTick = 0;

  // Cached environment & DOM
  var _stars = [];
  var _windMotes = [];
  var _ridgeFar = [];
  var _ridgeNear = [];
  var _envReady = false;
  var _defGrad = null;
  var _dom = null;
  var _lastHud = { score: '', best: '', thirdLbl: '', thirdVal: '', combo: '', comboTier: -1, urgent: false };

  var _crestImg = new Image();
  _crestImg.src = './icon-192.png';

  // Upgrade catalogs
  var ARCHERY_UPGRADES = [
    { id: 'twin', icon: '🏹', name: 'ירי כפול', desc: 'משגר 2 חיצים מתואמים בכל מתיחה', max: 2 },
    { id: 'pierce', icon: '🔥', name: 'חץ חודר שריון', desc: 'חיצים עוברים דרך מטרות וממשיכים הלאה', max: 3 },
    { id: 'blast', icon: '💥', name: 'ראשי נפץ', desc: 'כל פגיעה יוצרת פיצוץ הדף הפוגע במטרות סמוכות', max: 2 },
    { id: 'focus', icon: '⏱️', name: 'זמן מיקוד +14s', desc: 'האטת זמן חזקה במתיחה + תוספת 14 שניות מיידית', max: 3 },
    { id: 'charge', icon: '⚡', name: 'טעינת על', desc: 'מטר החיצים נטען 65% מהר יותר + טווח בול מוגדל', max: 2 },
    { id: 'crit', icon: '🎯', name: 'כוונת לייזר', desc: 'מסלול כיוון מלא ומורחב + 40% בונוס על בול ובוסים', max: 2 }
  ];

  var DEFENSE_UPGRADES = [
    { id: 'spread', icon: '🏹', name: 'מטח מפוצל', desc: 'מוסיף +2 חיצים זוויתיים בכל ירייה (עד 5 חיצים)', max: 2 },
    { id: 'rapid', icon: '⚡', name: 'קצב אש מוגבר', desc: '+26% מהירות ירי ומהירות חיצים גבוהה יותר', max: 3 },
    { id: 'wingman', icon: '🛸', name: 'רחפן מגן מסתובב', desc: 'משגר רחפן 187 אוטונומי שיורה לייזר באויבים קרובים', max: 2 },
    { id: 'blast', icon: '💥', name: 'פיצוץ הדף', desc: 'כל פגיעה משחררת הדף אנרגיה הפוגע באויבים סמוכים', max: 2 },
    { id: 'pierce', icon: '🔥', name: 'חיצים חודרים', desc: 'כל חץ חודר דרך אויב נוסף לפני שנעלם', max: 2 },
    { id: 'aegis', icon: '🛡️', name: 'שדרוג מגן אגיס', desc: 'משקם +1 ❤️, מגדיל מקסימום לבבות ומחזק פעימת מגן', max: 2 }
  ];

  function _initEnv() {
    if (_envReady) return;
    _envReady = true;
    var seed = 187;
    function rnd() {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    }
    _stars = [];
    for (var i = 0; i < 68; i++) {
      _stars.push({
        x: rnd() * W,
        y: rnd() * (H * 0.72),
        r: 0.65 + rnd() * 1.55,
        phase: rnd() * Math.PI * 2,
        speed: 1.2 + rnd() * 2.4,
        tint: rnd() < 0.22 ? '#fde68a' : (rnd() < 0.38 ? '#c7d2fe' : '#f8fafc')
      });
    }
    _windMotes = [];
    for (var m = 0; m < 22; m++) {
      _windMotes.push({ x: rnd() * W, y: 30 + rnd() * (H * 0.68), len: 16 + rnd() * 28, spd: 0.7 + rnd() * 0.8 });
    }
    _ridgeFar = [
      [0, 355], [75, 326], [150, 342], [235, 304], [320, 328],
      [410, 294], [500, 322], [585, 308], [660, 334], [720, 318], [720, 450], [0, 450]
    ];
    _ridgeNear = [
      [0, 388], [95, 362], [190, 378], [285, 352], [360, 370],
      [460, 348], [560, 372], [650, 356], [720, 374], [720, 450], [0, 450]
    ];
  }

  function _getDom() {
    if (!_dom) {
      _dom = {
        modal: document.getElementById('yonatanGameModal'),
        canvas: document.getElementById('yonatanGameCanvas'),
        title: document.getElementById('ygTitle'),
        subtitle: document.getElementById('ygSubtitle'),
        btnArch: document.getElementById('ygModeBtnArchery'),
        btnDef: document.getElementById('ygModeBtnDefense'),
        btnSound: document.getElementById('ygSoundBtn'),
        btnPause: document.getElementById('ygPauseBtn'),
        score: document.getElementById('ygHudScore'),
        best: document.getElementById('ygHudBest'),
        thirdLbl: document.getElementById('ygHudThirdLabel'),
        thirdVal: document.getElementById('ygHudThirdVal'),
        combo: document.getElementById('ygHudCombo'),
        comboCard: document.getElementById('ygHudComboCard'),
        overlay: document.getElementById('ygOverlay'),
        oTitle: document.getElementById('ygOverlayTitle'),
        oDesc: document.getElementById('ygOverlayDesc'),
        oStats: document.getElementById('ygOverlayStats'),
        modeCards: document.getElementById('ygModeCards'),
        upgOverlay: document.getElementById('ygUpgradeOverlay'),
        upgTitle: document.getElementById('ygUpgradeTitle'),
        upgSub: document.getElementById('ygUpgradeSub'),
        upgCards: document.getElementById('ygUpgradeCards'),
        startBtn: document.getElementById('ygStartBtn'),
        hint: document.getElementById('ygControlsHint')
      };
    }
    return _dom;
  }

  function _syncCanvasResolution() {
    var d = _getDom();
    var canvas = d.canvas;
    if (!canvas) return;
    var rect = canvas.getBoundingClientRect();
    var cssW = rect.width > 0 ? rect.width : W;
    var cssH = rect.height > 0 ? rect.height : H;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var targetW = Math.max(Math.round(W * 1.25), Math.round(cssW * dpr));
    var targetH = Math.max(Math.round(H * 1.25), Math.round(cssH * dpr));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
      _defGrad = null;
    }
  }

  // ==================== PROCEDURAL AUDIO ENGINE ====================
  function _getAudioCtx() {
    if (window._relashonSoundMuted) return null;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!window._ygAudioCtx) window._ygAudioCtx = new AC();
      var ctx = window._ygAudioCtx;
      if (ctx.state === 'suspended') ctx.resume();
      return ctx;
    } catch (e) { return null; }
  }

  function _tone(ctx, freq, endFreq, dur, type, vol, delay) {
    try {
      var now = ctx.currentTime + (delay || 0);
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = type || 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq && endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(vol || 0.07, now + Math.min(0.012, dur * 0.2));
      gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.01);
    } catch (e) {}
  }

  function _sfx(kind, param) {
    var ctx = _getAudioCtx();
    if (!ctx) return;
    if (kind === 'draw') {
      _tone(ctx, 210 + (param || 0) * 140, 260 + (param || 0) * 160, 0.04, 'sine', 0.025, 0);
    } else if (kind === 'shoot') {
      _tone(ctx, 320, 140, 0.09, 'triangle', 0.07, 0);
      _tone(ctx, 680, 290, 0.06, 'sine', 0.035, 0.008);
    } else if (kind === 'defShoot') {
      _tone(ctx, 560, 260, 0.065, 'triangle', 0.052, 0);
    } else if (kind === 'laser') {
      _tone(ctx, 980, 460, 0.07, 'sine', 0.035, 0);
    } else if (kind === 'hit') {
      var scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
      var idx = Math.min(scale.length - 1, Math.max(0, (param || 1) - 1));
      _tone(ctx, scale[idx], scale[idx] * 1.04, 0.12, 'sine', 0.075, 0);
      _tone(ctx, scale[idx] * 0.5, scale[idx] * 0.5, 0.08, 'triangle', 0.04, 0);
    } else if (kind === 'bullseye') {
      _tone(ctx, 659.25, 659.25, 0.14, 'sine', 0.07, 0);
      _tone(ctx, 880, 880, 0.16, 'sine', 0.075, 0.04);
      _tone(ctx, 1318.5, 1318.5, 0.24, 'triangle', 0.065, 0.08);
    } else if (kind === 'gold') {
      _tone(ctx, 783.99, 1046.5, 0.12, 'sine', 0.075, 0);
      _tone(ctx, 1174.66, 1567.98, 0.18, 'triangle', 0.07, 0.05);
    } else if (kind === 'blast') {
      _tone(ctx, 175, 52, 0.2, 'triangle', 0.08, 0);
    } else if (kind === 'armor') {
      _tone(ctx, 420, 280, 0.07, 'square', 0.04, 0);
      _tone(ctx, 840, 620, 0.05, 'triangle', 0.03, 0.01);
    } else if (kind === 'heal') {
      _tone(ctx, 523.25, 659.25, 0.14, 'sine', 0.07, 0);
      _tone(ctx, 783.99, 1046.5, 0.2, 'sine', 0.075, 0.07);
    } else if (kind === 'ult') {
      _tone(ctx, 140, 880, 0.34, 'sine', 0.09, 0);
      _tone(ctx, 660, 1320, 0.38, 'triangle', 0.075, 0.06);
    } else if (kind === 'bossSpawn') {
      _tone(ctx, 130, 92, 0.35, 'sawtooth', 0.08, 0);
      _tone(ctx, 185, 110, 0.42, 'triangle', 0.085, 0.14);
    } else if (kind === 'bossKill') {
      _tone(ctx, 220, 65, 0.35, 'sawtooth', 0.08, 0);
      _tone(ctx, 523.25, 659.25, 0.14, 'triangle', 0.075, 0.08);
      _tone(ctx, 783.99, 1046.5, 0.28, 'sine', 0.085, 0.18);
    } else if (kind === 'upgrade') {
      _tone(ctx, 587.33, 880, 0.12, 'sine', 0.075, 0);
      _tone(ctx, 880, 1174.66, 0.18, 'triangle', 0.075, 0.07);
    } else if (kind === 'decoy') {
      _tone(ctx, 210, 95, 0.22, 'sawtooth', 0.08, 0);
      _tone(ctx, 150, 75, 0.24, 'square', 0.045, 0.03);
    } else if (kind === 'damage') {
      _tone(ctx, 165, 58, 0.28, 'sawtooth', 0.095, 0);
      _tone(ctx, 110, 48, 0.3, 'triangle', 0.08, 0.02);
    } else if (kind === 'wave') {
      _tone(ctx, 440, 440, 0.12, 'triangle', 0.06, 0);
      _tone(ctx, 659.25, 659.25, 0.22, 'triangle', 0.07, 0.1);
    } else if (kind === 'tick') {
      _tone(ctx, 880, 760, 0.05, 'sine', 0.045, 0);
    } else if (kind === 'start') {
      _tone(ctx, 440, 523.25, 0.1, 'sine', 0.065, 0);
      _tone(ctx, 659.25, 783.99, 0.14, 'sine', 0.065, 0.07);
    } else if (kind === 'record') {
      _tone(ctx, 523.25, 523.25, 0.12, 'triangle', 0.075, 0);
      _tone(ctx, 659.25, 659.25, 0.12, 'triangle', 0.075, 0.09);
      _tone(ctx, 783.99, 783.99, 0.14, 'triangle', 0.08, 0.18);
      _tone(ctx, 1046.5, 1046.5, 0.3, 'sine', 0.085, 0.27);
    } else if (kind === 'end') {
      _tone(ctx, 440, 330, 0.18, 'sine', 0.07, 0);
      _tone(ctx, 330, 261.63, 0.26, 'sine', 0.065, 0.14);
    }
  }

  // ==================== STORAGE & HUD ====================
  function _getBestKey(m) {
    return (m || _mode) === 'archery' ? 'relashon_hs_archery' : 'relashon_hs_defense';
  }
  function _readBest(m) {
    try { return parseInt(localStorage.getItem(_getBestKey(m)) || '0', 10) || 0; } catch (e) { return 0; }
  }
  function _saveBest(val) {
    var b = Math.max(_cachedBest, _readBest());
    if (val > b) {
      _cachedBest = val;
      try { localStorage.setItem(_getBestKey(), String(val)); } catch (e) {}
      if (window.RelashonFX && typeof window.RelashonFX.submitGameScore === 'function') {
        window.RelashonFX.submitGameScore(_mode, val);
      }
      return val;
    }
    _cachedBest = b;
    return b;
  }

  function _isMobileShell() {
    return document.documentElement.classList.contains('m-app') || !!(document.querySelector('.m-game-modal'));
  }

  try {
    if (typeof window._relashonSoundMuted === 'undefined' && localStorage.getItem('relashon_sound_muted') === 'true') {
      window._relashonSoundMuted = true;
    }
  } catch (e) {}

  function _popEl(el) {
    if (!el) return;
    el.classList.remove('yg-hud-pop');
    void el.offsetWidth;
    el.classList.add('yg-hud-pop');
  }

  function _updateSoundButton() {
    var d = _getDom();
    if (!d.btnSound) return;
    var muted = !!window._relashonSoundMuted;
    d.btnSound.textContent = muted ? '🔇' : '🔊';
    d.btnSound.title = muted ? 'הפעל צלילי משחק' : 'השתק צלילי משחק';
    d.btnSound.setAttribute('aria-label', d.btnSound.title);
  }

  function _updatePauseButton() {
    var d = _getDom();
    if (!d.btnPause) return;
    var mob = _isMobileShell();
    if (!_running || _pickingUpgrade) {
      if (mob) {
        d.btnPause.classList.add('is-disabled');
        d.btnPause.disabled = true;
      } else {
        d.btnPause.classList.add('opacity-40', 'pointer-events-none');
      }
      d.btnPause.textContent = '⏸';
      d.btnPause.title = 'השהה משחק';
      d.btnPause.setAttribute('aria-label', d.btnPause.title);
    } else {
      if (mob) {
        d.btnPause.classList.remove('is-disabled');
        d.btnPause.disabled = false;
      } else {
        d.btnPause.classList.remove('opacity-40', 'pointer-events-none');
      }
      d.btnPause.textContent = _paused ? '▶' : '⏸';
      d.btnPause.title = _paused ? 'המשך משחק' : 'השהה משחק';
      d.btnPause.setAttribute('aria-label', d.btnPause.title);
    }
  }

  function _renderModeCards() {
    var d = _getDom();
    if (!d.modeCards) return;
    var hsA = _readBest('archery');
    var hsD = _readBest('defense');
    var cards = [
      { id: 'archery', icon: '🎯', name: 'קשת יהונתן 2.0', sub: 'שלבים • זמן מיקוד • בוסים • שדרוגים', hs: hsA },
      { id: 'defense', icon: '🛡️', name: 'הגן על המגן 2.0', sub: 'גלים • רחפני הגנה • בוסים • פעימת מגן', hs: hsD }
    ];
    var mob = _isMobileShell();
    var html = '';
    for (var i = 0; i < cards.length; i++) {
      var c = cards[i];
      var active = _mode === c.id;
      if (mob) {
        html += '<button type="button" onclick="switchYonatanGameMode(\'' + c.id + '\')" class="m-game-mode-card' + (active ? ' active' : '') + '">' +
          '<span>' + c.icon + '</span>' +
          '<strong>' + c.name + '</strong>' +
          '<small>' + c.sub + '</small>' +
          (c.hs > 0 ? '<span class="m-game-hs-pill">🏆 ' + c.hs + '</span>' : '') +
        '</button>';
      } else {
        html += '<button type="button" onclick="switchYonatanGameMode(\'' + c.id + '\')" class="text-right rounded-2xl px-3 py-2.5 transition-all duration-200 cursor-pointer border ' +
          (active
            ? 'bg-gradient-to-l from-indigo-600/40 to-violet-600/30 border-indigo-400 shadow-lg shadow-indigo-600/25'
            : 'bg-white/8 hover:bg-white/14 border-white/12') + '">' +
          '<div class="flex items-center justify-between gap-2">' +
            '<div class="flex items-center gap-2 min-w-0">' +
              '<span class="text-lg leading-none shrink-0">' + c.icon + '</span>' +
              '<div class="min-w-0">' +
                '<div class="text-xs font-black text-white truncate">' + c.name + '</div>' +
                '<div class="text-[10px] font-semibold text-slate-300 truncate">' + c.sub + '</div>' +
              '</div>' +
            '</div>' +
            (c.hs > 0 ? '<span class="shrink-0 px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-300/35 text-amber-300 text-[10px] font-black">🏆 ' + c.hs + '</span>' : '') +
          '</div>' +
        '</button>';
      }
    }
    d.modeCards.innerHTML = html;
  }

  function _updateHud(force) {
    var d = _getDom();
    var mob = _isMobileShell();
    var scoreStr = String(_score);
    var bestStr = String(Math.max(_score, _cachedBest));
    var thirdLbl = _mode === 'archery' ? ('זמן • שלב ' + _stage) : ('מגן • גל ' + _wave);
    var thirdVal = _mode === 'archery'
      ? (Math.ceil(_timeLeft) + 's')
      : ('❤️'.repeat(Math.max(0, _hearts)) + '🖤'.repeat(Math.max(0, _maxHearts - _hearts)));
    var ultReady = _ultCharge >= 100 && _running;
    var comboStr = ultReady ? '⚡ מוכן!' : ('x' + _combo);
    var comboTier = (ultReady || _combo >= 5) ? 2 : (_combo >= 2 ? 1 : 0);
    var urgent = (_mode === 'archery' && _timeLeft <= 10 && _running) || (_mode === 'defense' && _hearts === 1 && _running);

    if (force || _lastHud.score !== scoreStr) {
      if (d.score) { d.score.textContent = scoreStr; if (!force && _score > 0) _popEl(d.score); }
      _lastHud.score = scoreStr;
    }
    if (force || _lastHud.best !== bestStr) {
      if (d.best) d.best.textContent = bestStr;
      _lastHud.best = bestStr;
    }
    if (force || _lastHud.thirdLbl !== thirdLbl) {
      if (d.thirdLbl) d.thirdLbl.textContent = thirdLbl;
      _lastHud.thirdLbl = thirdLbl;
    }
    if (force || _lastHud.thirdVal !== thirdVal || _lastHud.urgent !== urgent) {
      if (d.thirdVal) {
        d.thirdVal.textContent = thirdVal;
        if (mob) {
          d.thirdVal.classList.toggle('is-urgent', urgent);
        } else {
          d.thirdVal.className = 'font-display font-black text-sm sm:text-base transition-colors ' +
            (urgent ? 'text-rose-500 dark:text-rose-400 animate-pulse' : 'text-emerald-600 dark:text-emerald-400');
        }
      }
      _lastHud.thirdVal = thirdVal;
      _lastHud.urgent = urgent;
    }
    if (force || _lastHud.combo !== comboStr || _lastHud.comboTier !== comboTier) {
      if (d.combo) {
        d.combo.textContent = comboStr;
        if (!force && (_combo > 1 || ultReady)) _popEl(d.combo);
      }
      if (d.comboCard) {
        if (mob) {
          d.comboCard.classList.add('m-game-stat');
          d.comboCard.classList.toggle('tier-1', comboTier === 1);
          d.comboCard.classList.toggle('tier-2', comboTier === 2);
        } else {
          d.comboCard.className = 'rounded-xl py-1.5 px-2 transition-all duration-200 border ' + (
            comboTier === 2
              ? 'bg-gradient-to-br from-amber-500/25 to-orange-500/20 border-amber-400/80 shadow-sm shadow-amber-500/25'
              : (comboTier === 1
                ? 'bg-amber-50 dark:bg-amber-950/35 border-amber-300/60 dark:border-amber-700/50'
                : 'bg-[#f6f7fb] dark:bg-slate-800/70 border-transparent')
          );
        }
      }
      _lastHud.combo = comboStr;
      _lastHud.comboTier = comboTier;
    }
  }

  function _updateModeUI() {
    var d = _getDom();
    var mob = _isMobileShell();
    _cachedBest = _readBest();
    if (d.btnArch) {
      if (mob) {
        d.btnArch.classList.add('m-game-pill');
        d.btnArch.classList.toggle('active', _mode === 'archery');
      } else {
        d.btnArch.className = 'px-3 py-1 rounded-full transition-all duration-200 cursor-pointer ' +
          (_mode === 'archery' ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/40' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white');
      }
    }
    if (d.btnDef) {
      if (mob) {
        d.btnDef.classList.add('m-game-pill');
        d.btnDef.classList.toggle('active', _mode === 'defense');
      } else {
        d.btnDef.className = 'px-3 py-1 rounded-full transition-all duration-200 cursor-pointer ' +
          (_mode === 'defense' ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/40' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white');
      }
    }
    if (_mode === 'archery') {
      if (d.title) d.title.textContent = 'קשת יהונתן 2.0 — קליעה טקטית';
      if (d.oTitle) d.oTitle.textContent = '🎯 קשת יהונתן 2.0';
      if (d.oDesc) d.oDesc.textContent = 'מתיחה חזקה מפעילה זמן מיקוד בהילוך איטי! התקדם בין שלבים עם רוח דינמית, בחר שדרוגי קשת, הבס בוסים ושחרר ⚡ מטר חיצים!';
      if (d.hint) d.hint.textContent = 'גרור אחורה למתיחה ומיקוד ⏱️ • מקש E / כפתור ⚡ למטר חיצים';
      if (d.startBtn) d.startBtn.textContent = 'התחל קליעה 2.0 🎯';
    } else {
      if (d.title) d.title.textContent = 'הגן על המגן 2.0 — קרב חטיבה 187';
      if (d.oTitle) d.oTitle.textContent = '🛡️ הגן על המגן 2.0';
      if (d.oDesc) d.oDesc.textContent = '״לֹא נָשׂוֹג אָחוֹר!״ — הדוף גלי רחפנים ובוסים מכל כיוון, בחר שדרוגים בין גלים (מטח מפוצל, רחפן מגן, פיצוצי הדף) ושחרר ⚡ פעימת מגן!';
      if (d.hint) d.hint.textContent = 'כוון והחזק לירי רציף • מקש E / רווח / כפתור ⚡ לפעימת מגן';
      if (d.startBtn) d.startBtn.textContent = 'הפעל הגנת 187 🛡️';
    }
    _renderModeCards();
    _updateSoundButton();
    _updatePauseButton();
    _updateHud(true);
  }

  // ==================== UPGRADE DRAFT SYSTEM ====================
  function _openUpgradeDraft(reasonTitle, reasonSub) {
    var pool = _mode === 'archery' ? ARCHERY_UPGRADES : DEFENSE_UPGRADES;
    var avail = [];
    for (var i = 0; i < pool.length; i++) {
      var curLvl = _upg[pool[i].id] || 0;
      if (curLvl < pool[i].max) avail.push(pool[i]);
    }
    if (avail.length === 0) return;

    // Shuffle and pick up to 3
    for (var s = avail.length - 1; s > 0; s--) {
      var r = Math.floor(Math.random() * (s + 1));
      var tmp = avail[s]; avail[s] = avail[r]; avail[r] = tmp;
    }
    _pendingChoices = avail.slice(0, 3);
    _pickingUpgrade = true;
    _dragging = false;
    _pointerDown = false;
    _updatePauseButton();

    var d = _getDom();
    if (d.upgTitle) d.upgTitle.textContent = reasonTitle || '⚡ בחר שדרוג טקטי!';
    if (d.upgSub) d.upgSub.textContent = reasonSub || 'שדרג את היכולות שלך לקראת השלב הבא';
    if (d.upgCards) {
      var mobUpg = _isMobileShell();
      var html = '';
      for (var c = 0; c < _pendingChoices.length; c++) {
        var u = _pendingChoices[c];
        var nextLvl = (_upg[u.id] || 0) + 1;
        if (mobUpg) {
          html += '<button type="button" onclick="pickYonatanUpgrade(\'' + u.id + '\')" class="m-game-upg-card">' +
            '<div class="m-game-upg-head">' +
              '<span class="m-game-upg-icon">' + u.icon + '</span>' +
              '<span class="m-game-upg-lvl">רמה ' + nextLvl + '</span>' +
            '</div>' +
            '<div class="m-game-upg-body">' +
              '<strong>' + u.name + '</strong>' +
              '<small>' + u.desc + '</small>' +
            '</div>' +
          '</button>';
        } else {
          html += '<button type="button" onclick="pickYonatanUpgrade(\'' + u.id + '\')" class="group text-right rounded-2xl p-3 bg-slate-900/90 hover:bg-indigo-950/90 border border-indigo-400/35 hover:border-amber-400 shadow-lg hover:shadow-amber-500/20 transition-all duration-200 cursor-pointer flex flex-col justify-between gap-2 hover:-translate-y-0.5">' +
            '<div class="flex items-center justify-between gap-2">' +
              '<span class="w-9 h-9 rounded-xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-lg group-hover:scale-110 transition">' + u.icon + '</span>' +
              '<span class="px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-300 text-[10px] font-black">רמה ' + nextLvl + '</span>' +
            '</div>' +
            '<div>' +
              '<div class="font-display font-black text-sm text-white group-hover:text-amber-200 transition">' + u.name + '</div>' +
              '<div class="text-[11px] text-slate-300 leading-snug mt-0.5">' + u.desc + '</div>' +
            '</div>' +
          '</button>';
        }
      }
      d.upgCards.innerHTML = html;
    }
    if (d.upgOverlay) d.upgOverlay.classList.remove('hidden');
    _sfx('wave');
  }

  window.pickYonatanUpgrade = function(id) {
    if (!_pickingUpgrade) return;
    _upg[id] = (_upg[id] || 0) + 1;
    var pool = _mode === 'archery' ? ARCHERY_UPGRADES : DEFENSE_UPGRADES;
    var meta = null;
    for (var i = 0; i < pool.length; i++) if (pool[i].id === id) { meta = pool[i]; break; }
    if (meta && _upgIcons.indexOf(meta.icon) === -1) _upgIcons.push(meta.icon);

    // Immediate effects
    if (id === 'focus') {
      _timeLeft = Math.min(75, _timeLeft + 14);
      _focusEnergy = 100;
    } else if (id === 'aegis') {
      _maxHearts = Math.min(5, _maxHearts + 1);
      _hearts = Math.min(_maxHearts, _hearts + 1);
      _shieldHealFlash = 1;
    } else if (id === 'wingman') {
      _wingmen.push({ angle: _wingmen.length ? (_wingmen[0].angle + Math.PI) % (Math.PI * 2) : 0, cd: 0.4 });
    }

    _pickingUpgrade = false;
    var d = _getDom();
    if (d.upgOverlay) d.upgOverlay.classList.add('hidden');
    _updatePauseButton();
    _updateHud(true);
    _sfx('upgrade');
    if (meta) _addBanner(meta.icon + ' ' + meta.name + ' הופעל!', 'שדרוג רמה ' + _upg[id], '#fbbf24');
    _ensureLoop();
  };

  // ==================== VFX HELPERS ====================
  function _burst(x, y, color, count, speedScale) {
    var n = Math.min(count || 12, 34);
    var spMul = speedScale || 1;
    for (var i = 0; i < n; i++) {
      if (_particles.length >= 175) _particles.shift();
      var a = Math.random() * Math.PI * 2;
      var sp = (55 + Math.random() * 205) * spMul;
      var ml = 0.34 + Math.random() * 0.38;
      _particles.push({
        x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: ml, maxLife: ml, color: color,
        r: 1.8 + Math.random() * 3.3, drag: 0.92, spark: Math.random() < 0.45
      });
    }
  }

  function _addRing(x, y, color, maxR, width) {
    if (_rings.length >= 22) _rings.shift();
    _rings.push({ x: x, y: y, r: 6, maxR: maxR || 46, color: color, life: 0.38, maxLife: 0.38, width: width || 3 });
  }

  function _addFloat(x, y, text, color, big) {
    _floats.push({
      x: Math.max(60, Math.min(W - 60, x)), y: Math.max(36, y),
      text: text, color: color || '#ffffff',
      life: big ? 1.15 : 0.88, maxLife: big ? 1.15 : 0.88, big: !!big
    });
  }

  function _addBanner(title, sub, color) {
    _banners.push({ title: title, sub: sub || '', color: color || '#818cf8', life: 2.1, maxLife: 2.1 });
  }

  function _triggerShake(amount) { _shake = Math.min(14, Math.max(_shake, amount)); }

  function _segCircleDist(x1, y1, x2, y2, cx, cy) {
    var dx = x2 - x1, dy = y2 - y1;
    var lenSq = dx * dx + dy * dy;
    var t = 0;
    if (lenSq > 0.0001) {
      t = ((cx - x1) * dx + (cy - y1) * dy) / lenSq;
      if (t < 0) t = 0; else if (t > 1) t = 1;
    }
    return Math.hypot(x1 + t * dx - cx, y1 + t * dy - cy);
  }

  // ==================== BOSS SPAWNERS & ULTIMATES ====================
  function _spawnArcheryBoss() {
    var hp = 6 + Math.floor(_stage / 3) * 3;
    _boss = {
      mode: 'archery',
      x: W / 2, y: -50, targetY: 112,
      vx: 105 + _stage * 10,
      r: 42, hp: hp, maxHp: hp,
      flash: 0, phase: 0, shieldAngle: 0,
      name: 'רחפן-אם ״ענק״ (שלב ' + _stage + ')'
    };
    _sfx('bossSpawn');
    _triggerShake(7);
    _addBanner('⚠️ קרב בוס! ' + _boss.name, 'פגיעה בליבה המוזהבת = נזק כפול!', '#f43f5e');
  }

  function _spawnDefenseBoss() {
    var hp = 16 + Math.floor(_wave / 3) * 8;
    var side = Math.floor(Math.random() * 4);
    var bx = side === 0 ? W / 2 : (side === 1 ? W + 45 : (side === 2 ? W / 2 : -45));
    var by = side === 0 ? -45 : (side === 1 ? H / 2 : (side === 2 ? H + 45 : H / 2));
    _boss = {
      mode: 'defense',
      x: bx, y: by,
      r: 38, hp: hp, maxHp: hp,
      spd: 28 + _wave * 1.8,
      flash: 0, rot: 0, spawnCd: 2.6,
      name: 'סיירת-על ״מבצר״ (גל ' + _wave + ')'
    };
    _sfx('bossSpawn');
    _triggerShake(8);
    _addBanner('⚠️ בוס מתקרב! ' + _boss.name, 'רכז אש לפני שיגיע למגן 187!', '#f43f5e');
  }

  function _triggerUltimate() {
    if (_ultCharge < 100 || !_running || _paused || _pickingUpgrade) return;
    _ultCharge = 0;
    _sfx('ult');
    _triggerShake(10);

    if (_mode === 'archery') {
      // Rain of 7 Golden Homing/Fan Arrows!
      var bx = W / 2, by = H - 44;
      for (var i = -3; i <= 3; i++) {
        var ang = -Math.PI / 2 + i * 0.16;
        var spd = 760;
        _arrows.push({
          x: bx, y: by, px: bx, py: by,
          vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd,
          gravity: 300, trail: [{ x: bx, y: by }],
          powered: true, ult: true, pierce: 2, blast: 1, scored: true, hitIds: []
        });
      }
      _addRing(bx, by, '#fbbf24', 120, 4.5);
      _burst(bx, by, '#fde047', 26, 1.3);
      _addBanner('⚡ מטר חיצים יהונתן!', 'מטח זהב חודר שריון!', '#fbbf24');
    } else {
      // 360° Golden Shield Nova!
      var cx = W / 2, cy = H / 2;
      _novaWave = 18;
      _enemyBolts = [];
      _addRing(cx, cy, '#fbbf24', 390, 6);
      _burst(cx, cy, '#fde047', 30, 1.45);
      _addBanner('⚡ פעימת מגן יהונתן!', 'הדף 360° מנקה את הגזרה!', '#fbbf24');

      var kills = 0;
      for (var j = _targets.length - 1; j >= 0; j--) {
        var t = _targets[j];
        if (t.kind === 'heal') continue;
        kills++;
        _burst(t.x, t.y, '#fbbf24', 14, 1.0);
        _targets.splice(j, 1);
      }
      var bossKilledByNova = false;
      if (_boss && _boss.mode === 'defense') {
        var dmg = 6 + (_upg.aegis || 0) * 3;
        _boss.hp -= dmg;
        _boss.flash = 1;
        _addFloat(_boss.x, _boss.y - 36, '⚡ -' + dmg + ' פעימת מגן!', '#fde047', true);
        if (_boss.hp <= 0) { bossKilledByNova = true; _killDefenseBoss(); }
      }
      if (kills > 0) {
        var pts = kills * 25 * Math.max(2, _combo);
        _score += pts;
        if (!bossKilledByNova) _waveKills += kills;
        _addFloat(cx, cy - 60, '⚡ +' + pts + ' (' + kills + ' יירוטים!)', '#fde047', true);
      }
      if (!bossKilledByNova && !_boss && _waveKills >= _waveGoal) _advanceDefenseWave();
    }
    _updateHud(true);
  }

  function _killArcheryBoss() {
    if (!_boss) return;
    var bx = _boss.x, by = _boss.y;
    _boss = null;
    _bossesDefeated++;
    _hitStop = 0.045;
    _triggerShake(13);
    _sfx('bossKill');
    _burst(bx, by, '#fbbf24', 32, 1.4);
    _burst(bx, by, '#f43f5e', 24, 1.2);
    _addRing(bx, by, '#fbbf24', 135, 5);
    var bonus = 320 * Math.max(1, _combo);
    _score += bonus;
    _timeLeft = Math.min(75, _timeLeft + 22);
    _lastTickSec = Math.max(_lastTickSec, Math.ceil(_timeLeft));
    _addFloat(bx, by, '🏆 בוס הובס! +' + bonus + ' (+22s)', '#fde047', true);
    _advanceArcheryStage();
  }

  function _advanceArcheryStage() {
    _stage++;
    _stageProgress = 0;
    _stageGoal = 220 + (_stage - 1) * 95;
    _timeLeft = Math.min(75, _timeLeft + 18);
    _lastTickSec = Math.max(_lastTickSec, Math.ceil(_timeLeft));
    // Dynamic wind changes every stage from Stage 2+
    if (_stage === 1) _wind = 0;
    else {
      var dir = Math.random() < 0.5 ? -1 : 1;
      _wind = dir * (48 + Math.min(95, _stage * 14));
    }
    if (_stage % 3 === 0) _spawnArcheryBoss();
    _openUpgradeDraft('🎯 שלב ' + (_stage - 1) + ' הושלם! בחר שדרוג', 'השדרוג נשמר איתך לכל המשך הקרב');
  }

  function _killDefenseBoss() {
    if (!_boss) return;
    var bx = _boss.x, by = _boss.y;
    _boss = null;
    _bossesDefeated++;
    _hitStop = 0.045;
    _triggerShake(14);
    _sfx('bossKill');
    _burst(bx, by, '#fbbf24', 34, 1.4);
    _burst(bx, by, '#818cf8', 24, 1.2);
    _addRing(bx, by, '#fbbf24', 145, 5);
    var bonus = 360 * Math.max(1, _combo);
    _score += bonus;
    _hearts = Math.min(_maxHearts, _hearts + 1);
    _shieldHealFlash = 1;
    _addFloat(bx, by, '🏆 בוס הושמד! +' + bonus + ' (+1 ❤️)', '#fde047', true);
    _advanceDefenseWave();
  }

  function _advanceDefenseWave() {
    _wave++;
    _waveKills = 0;
    _waveGoal = 10 + _wave * 4;
    if (_wave % 3 === 0) _spawnDefenseBoss();
    _openUpgradeDraft('🛡️ גל ' + (_wave - 1) + ' נהדף! בחר שדרוג', 'בחר חיזוק טקטי להגנת חטיבה 187');
  }

  // ==================== SPAWNERS & WEAPONS ====================
  function _spawnTarget() {
    if (_mode === 'archery') {
      var roll = Math.random();
      var kind = roll < 0.16 ? 'gold' : (roll < 0.28 ? 'decoy' : (_stage >= 2 && roll < 0.44 ? 'armored' : 'shield'));
      var fromLeft = Math.random() < 0.5;
      var r = kind === 'gold' ? 19 : (kind === 'decoy' ? 20 : (kind === 'armored' ? 24 : 27));
      var speed = (kind === 'gold' ? 175 : (kind === 'armored' ? 92 : 85)) + _stage * 11 + Math.random() * 70;
      var baseY = 58 + Math.random() * (H * 0.46);
      _targets.push({
        x: fromLeft ? -r - 8 : W + r + 8, y: baseY, baseY: baseY,
        vx: (fromLeft ? 1 : -1) * speed, vy: (Math.random() - 0.5) * 26,
        bobAmp: kind === 'gold' ? 18 : 11, bobFreq: kind === 'gold' ? 4.2 : 2.3,
        phase: Math.random() * Math.PI * 2, r: r, kind: kind,
        hp: kind === 'armored' ? 2 : 1, maxHp: kind === 'armored' ? 2 : 1, flash: 0, rot: 0
      });
    } else {
      var side = Math.floor(Math.random() * 4);
      var x = 0, y = 0;
      if (side === 0) { x = 40 + Math.random() * (W - 80); y = -26; }
      else if (side === 1) { x = W + 26; y = 40 + Math.random() * (H - 80); }
      else if (side === 2) { x = 40 + Math.random() * (W - 80); y = H + 26; }
      else { x = -26; y = 40 + Math.random() * (H - 80); }

      var cx = W / 2, cy = H / 2;
      var ang = Math.atan2(cy - y, cx - x);

      if (_hearts < _maxHearts && _healCooldown <= 0 && Math.random() < 0.26) {
        _healCooldown = 17;
        var tan = ang + (Math.random() < 0.5 ? 0.55 : -0.55);
        _targets.push({
          x: x, y: y, vx: Math.cos(tan) * 68, vy: Math.sin(tan) * 68,
          r: 18, kind: 'heal', hp: 1, maxHp: 1, flash: 0, phase: Math.random() * 6, rot: 0
        });
        return;
      }

      var r2 = Math.random();
      var kind2 = 'enemy';
      if (_wave >= 3 && r2 < 0.14) kind2 = 'orbiter';
      else if (_wave >= 2 && r2 < 0.30) kind2 = 'splitter';
      else if (r2 < 0.50) kind2 = 'gold';
      else if (r2 < 0.70) kind2 = 'heavy';

      var spd = (kind2 === 'gold' ? 132 : (kind2 === 'heavy' ? 56 : (kind2 === 'orbiter' ? 76 : 86))) + _wave * 6.5;
      var mhp = kind2 === 'heavy' ? (_wave >= 5 ? 3 : 2) : (kind2 === 'orbiter' ? 2 : 1);
      _targets.push({
        x: x, y: y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd,
        spd: spd, r: kind2 === 'heavy' ? 24 : (kind2 === 'gold' ? 16 : 19),
        kind: kind2, hp: mhp, maxHp: mhp, flash: 0,
        phase: Math.random() * Math.PI * 2, rot: ang, fireCd: 2.1
      });
    }
  }

  function _fireArcheryShot(ang, mag) {
    var bx = W / 2, by = H - 44;
    var v0 = mag * 6.2;
    var twin = _upg.twin || 0;
    var offsets = twin >= 2 ? [-0.055, 0, 0.055] : (twin === 1 ? [-0.032, 0.032] : [0]);
    var volley = { hit: false, remaining: offsets.length };
    for (var i = 0; i < offsets.length; i++) {
      var a = ang + offsets[i];
      _arrows.push({
        x: bx, y: by, px: bx, py: by,
        vx: Math.cos(a) * v0, vy: Math.sin(a) * v0,
        gravity: 410, trail: [{ x: bx, y: by }],
        powered: _combo >= 3 || !!_upg.blast || !!_upg.pierce,
        pierce: _upg.pierce || 0,
        blast: _upg.blast || 0,
        scored: false, volley: volley, hitIds: []
      });
    }
    _shotsFired++;
    _hasShot = true;
    _bowTwang = 1;
    _sfx('shoot');
  }

  function _fireDefenseArrow() {
    var cx = W / 2, cy = H / 2;
    var rapidLvl = _upg.rapid || 0;
    var spd = 610 + rapidLvl * 75 + (_combo >= 3 ? 45 : 0);
    var spreadLvl = _upg.spread || 0;
    var totalFan = 1 + spreadLvl * 2 + (_combo >= 5 ? 2 : 0);
    totalFan = Math.min(5, totalFan);
    var step = 0.11;
    var half = (totalFan - 1) / 2;

    for (var i = 0; i < totalFan; i++) {
      var a = _aimAngle + (i - half) * step;
      var sx = cx + Math.cos(a) * 44;
      var sy = cy + Math.sin(a) * 44;
      _arrows.push({
        x: sx, y: sy, px: sx, py: sy,
        vx: Math.cos(a) * spd, vy: Math.sin(a) * spd,
        gravity: 0, trail: [{ x: sx, y: sy }],
        powered: _combo >= 3 || !!_upg.blast,
        pierce: (_upg.pierce || 0) + (_combo >= 5 && i === Math.floor(half) ? 1 : 0),
        blast: _upg.blast || 0,
        hitIds: []
      });
    }
    _shotsFired++;
    _bowRecoil = 1;
    _muzzleFlash = 1;
    _sfx('defShoot');
  }

  function _applySplashDamage(x, y, radius, excludeTarget) {
    _addRing(x, y, '#fb923c', radius, 3.5);
    _burst(x, y, '#fb923c', 12, 1.0);
    _sfx('blast');
    for (var i = _targets.length - 1; i >= 0; i--) {
      var ot = _targets[i];
      if (!ot || ot._dead || ot === excludeTarget || ot.kind === 'decoy' || ot.kind === 'heal') continue;
      if (Math.hypot(ot.x - x, ot.y - y) <= radius + ot.r) {
        ot.hp--;
        ot.flash = 1;
        if (ot.hp <= 0) {
          var pts = 15 * _combo;
          _score += pts;
          if (_mode === 'archery') _stageProgress += pts;
          else _waveKills++;
          _ultCharge = Math.min(100, _ultCharge + 4);
          _burst(ot.x, ot.y, '#fbbf24', 12, 0.9);
          _addFloat(ot.x, ot.y, '💥 +' + pts, '#fdba74', false);
          ot._dead = true;
        }
      }
    }
  }

  // ==================== END GAME ====================
  function _endGame() {
    _running = false;
    _paused = false;
    _pickingUpgrade = false;
    var prevBest = _readBest();
    var best = _saveBest(_score);
    var isNewRecord = _score > prevBest && _score > 0;
    var d = _getDom();
    if (d.upgOverlay) d.upgOverlay.classList.add('hidden');
    _updatePauseButton();
    _renderModeCards();
    _updateHud(true);

    if (d.oTitle) {
      d.oTitle.textContent = isNewRecord
        ? '🏆 שיא חדש לחטיבה 187!'
        : (_mode === 'archery' ? '⏰ סיום קמפיין הקליעה!' : '🛡️ הקרב הסתיים!');
    }
    if (d.oStats) {
      var acc = _shotsFired > 0 ? Math.min(100, Math.round((_shotsHit / _shotsFired) * 100)) : 0;
      var progLbl = _mode === 'archery' ? 'שלב / בולים' : 'גל / בוסים';
      var progVal = _mode === 'archery' ? ('שלב ' + _stage + ' • ' + _bullseyes) : ('גל ' + _wave + ' • ' + _bossesDefeated);
      if (_isMobileShell()) {
        d.oStats.innerHTML =
          '<div class="m-game-stats-grid">' +
            '<div class="m-game-stat-box"><span>ניקוד</span><strong style="color:#fcd34d">' + _score + '</strong></div>' +
            '<div class="m-game-stat-box"><span>שיא אישי</span><strong style="color:#a5b4fc">' + best + '</strong></div>' +
            '<div class="m-game-stat-box"><span>רצף / דיוק</span><strong style="color:#6ee7b7">x' + _maxCombo + ' • ' + acc + '%</strong></div>' +
            '<div class="m-game-stat-box"><span>' + progLbl + '</span><strong style="color:#7dd3fc">' + progVal + '</strong></div>' +
          '</div>';
      } else {
        d.oStats.innerHTML =
          '<div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center w-full">' +
            '<div class="rounded-xl bg-white/10 px-2 py-2"><div class="text-[10px] text-slate-300 font-bold">ניקוד</div><div class="text-base font-black text-amber-300">' + _score + '</div></div>' +
            '<div class="rounded-xl bg-white/10 px-2 py-2"><div class="text-[10px] text-slate-300 font-bold">שיא אישי</div><div class="text-base font-black text-indigo-300">' + best + '</div></div>' +
            '<div class="rounded-xl bg-white/10 px-2 py-2"><div class="text-[10px] text-slate-300 font-bold">רצף / דיוק</div><div class="text-base font-black text-emerald-300">x' + _maxCombo + ' • ' + acc + '%</div></div>' +
            '<div class="rounded-xl bg-white/10 px-2 py-2"><div class="text-[10px] text-slate-300 font-bold">' + progLbl + '</div><div class="text-base font-black text-sky-300">' + progVal + '</div></div>' +
          '</div>';
      }
      d.oStats.classList.remove('hidden');
    }
    if (d.startBtn) d.startBtn.textContent = 'שחק שוב 🔄';
    if (d.overlay) d.overlay.classList.remove('hidden');

    if (isNewRecord) {
      _sfx('record');
      for (var c = 0; c < 4; c++) _burst(120 + c * 160, 140 + (c % 2) * 80, c % 2 ? '#fbbf24' : '#818cf8', 18, 1.25);
    } else {
      _sfx('end');
    }
  }

  // ==================== MAIN PHYSICS UPDATE ====================
  function _updatePhysics(rawDt) {
    if (!_running || _paused || _pickingUpgrade) return;
    _elapsed += rawDt;
    _radarAngle = (_radarAngle + rawDt * 1.15) % (Math.PI * 2);

    // Hit-stop micro-freeze for cinematic punch
    if (_hitStop > 0) {
      _hitStop = Math.max(0, _hitStop - rawDt);
      return;
    }

    // Bullet-Time Focus calculation (Archery while pulling strongly)
    var wantSlowMo = false;
    if (_mode === 'archery' && _dragging && _dragStart && _dragCurr) {
      var pullD = Math.hypot(_dragStart.x - _dragCurr.x, _dragStart.y - _dragCurr.y);
      if (pullD > 55 && _focusEnergy > 6) wantSlowMo = true;
    }
    var targetScale = wantSlowMo ? Math.max(0.28, 0.44 - (_upg.focus || 0) * 0.05) : 1;
    _timeScale += (targetScale - _timeScale) * Math.min(1, rawDt * 12);
    if (wantSlowMo) {
      _focusEnergy = Math.max(0, _focusEnergy - rawDt * (36 / (1 + (_upg.focus || 0) * 0.35)));
    } else {
      _focusEnergy = Math.min(100, _focusEnergy + rawDt * 24);
    }

    var dt = rawDt * (_mode === 'archery' ? _timeScale : 1);

    // Wind streaks motion
    if (_mode === 'archery' && Math.abs(_wind) > 5) {
      for (var wm = 0; wm < _windMotes.length; wm++) {
        var mt = _windMotes[wm];
        mt.x += _wind * 2.2 * mt.spd * dt;
        if (mt.x > W + 40) mt.x = -40;
        if (mt.x < -40) mt.x = W + 40;
      }
    }

    // Smooth turret aim in defense
    if (_mode === 'defense') {
      var diff = _targetAimAngle - _aimAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      _aimAngle += diff * Math.min(1, rawDt * 26);
    }

    // Juice decays
    if (_shake > 0) {
      _shake = Math.max(0, _shake - rawDt * 34);
      _shakeX = (Math.random() - 0.5) * 2 * _shake;
      _shakeY = (Math.random() - 0.5) * 2 * _shake;
    } else { _shakeX = 0; _shakeY = 0; }
    if (_bowTwang > 0) _bowTwang = Math.max(0, _bowTwang - rawDt * 4.5);
    if (_bowRecoil > 0) _bowRecoil = Math.max(0, _bowRecoil - rawDt * 8);
    if (_muzzleFlash > 0) _muzzleFlash = Math.max(0, _muzzleFlash - rawDt * 14);
    if (_shieldFlash > 0) _shieldFlash = Math.max(0, _shieldFlash - rawDt * 3.2);
    if (_shieldHealFlash > 0) _shieldHealFlash = Math.max(0, _shieldHealFlash - rawDt * 2.4);
    if (_shieldInvuln > 0) _shieldInvuln = Math.max(0, _shieldInvuln - rawDt);
    if (_novaWave > 0) {
      _novaWave += rawDt * 880;
      if (_novaWave > 450) _novaWave = 0;
    }

    for (var l = _lasers.length - 1; l >= 0; l--) {
      _lasers[l].life -= rawDt;
      if (_lasers[l].life <= 0) _lasers.splice(l, 1);
    }
    for (var p = _particles.length - 1; p >= 0; p--) {
      var pt = _particles[p];
      pt.x += pt.vx * dt; pt.y += pt.vy * dt;
      var damp = Math.pow(pt.drag || 0.93, dt * 60);
      pt.vx *= damp; pt.vy *= damp; pt.life -= rawDt;
      if (pt.life <= 0) _particles.splice(p, 1);
    }
    for (var rg = _rings.length - 1; rg >= 0; rg--) {
      var ring = _rings[rg];
      ring.life -= rawDt;
      var prog = 1 - Math.max(0, ring.life / ring.maxLife);
      ring.r = 6 + (ring.maxR - 6) * (1 - Math.pow(1 - prog, 3));
      if (ring.life <= 0) _rings.splice(rg, 1);
    }
    for (var f = _floats.length - 1; f >= 0; f--) {
      _floats[f].y -= 42 * rawDt; _floats[f].life -= rawDt;
      if (_floats[f].life <= 0) _floats.splice(f, 1);
    }
    for (var b = _banners.length - 1; b >= 0; b--) {
      _banners[b].life -= rawDt;
      if (_banners[b].life <= 0) _banners.splice(b, 1);
    }

    if (!_running || _paused || _pickingUpgrade) return;
    if (!_hasShot) _hintTimer += rawDt;

    var cx = W / 2, cy = H / 2;

    if (_mode === 'archery') {
      _timeLeft -= dt;
      if (_timeLeft <= 5 && _timeLeft > 0) {
        var curSec = Math.ceil(_timeLeft);
        if (curSec < _lastTickSec) { _lastTickSec = curSec; _sfx('tick'); }
      }
      if (_timeLeft <= 0) { _timeLeft = 0; _endGame(); return; }

      _spawnTimer -= dt;
      var maxT = _boss ? 4 : 7;
      if (_spawnTimer <= 0 && _targets.length < maxT) {
        _spawnTarget();
        _spawnTimer = 0.65 + Math.random() * 0.42;
      }

      // Archery Boss motion
      if (_boss && _boss.mode === 'archery') {
        if (_boss.flash > 0) _boss.flash = Math.max(0, _boss.flash - rawDt * 7);
        _boss.y += (_boss.targetY - _boss.y) * Math.min(1, dt * 3);
        _boss.x += _boss.vx * dt;
        _boss.shieldAngle += dt * 2.1;
        if (_boss.x < 90 || _boss.x > W - 90) {
          _boss.x = Math.max(90, Math.min(W - 90, _boss.x));
          _boss.vx *= -1;
        }
      }
    } else {
      // Defense Wave & Auto-fire
      if (_healCooldown > 0) _healCooldown -= dt;
      _spawnTimer -= dt;
      var spawnRate = Math.max(0.36, 1.22 - (_wave - 1) * 0.08);
      if (_spawnTimer <= 0 && _targets.length < 18) {
        _spawnTarget();
        _spawnTimer = _boss ? spawnRate * 1.45 : spawnRate;
      }

      if (_pointerDown) {
        _autoFireTimer -= dt;
        if (_autoFireTimer <= 0) {
          _fireDefenseArrow();
          var baseCd = 0.215 / (1 + (_upg.rapid || 0) * 0.26);
          _autoFireTimer = _combo >= 3 ? baseCd * 0.85 : baseCd;
        }
      }

      // Autonomous Wingman Drones!
      for (var wIdx = 0; wIdx < _wingmen.length; wIdx++) {
        var wm = _wingmen[wIdx];
        wm.angle += dt * 2.05;
        wm.cd -= dt;
        var wx = cx + Math.cos(wm.angle) * 68;
        var wy = cy + Math.sin(wm.angle) * 68;
        if (wm.cd <= 0) {
          var nearest = null, bestD = 250;
          for (var ti = 0; ti < _targets.length; ti++) {
            var cand = _targets[ti];
            if (cand.kind === 'heal') continue;
            var dCand = Math.hypot(cand.x - wx, cand.y - wy);
            if (dCand < bestD) { bestD = dCand; nearest = cand; }
          }
          if (!nearest && _boss && Math.hypot(_boss.x - wx, _boss.y - wy) < 280) nearest = _boss;
          if (nearest) {
            wm.cd = 0.65;
            _lasers.push({ x1: wx, y1: wy, x2: nearest.x, y2: nearest.y, life: 0.14 });
            _sfx('laser');
            nearest.hp--;
            nearest.flash = 1;
            _burst(nearest.x, nearest.y, '#38bdf8', 7, 0.7);
            if (nearest === _boss) {
              if (_boss.hp <= 0) {
                _killDefenseBoss();
                if (_pickingUpgrade || !_running) return;
              }
            } else if (nearest.hp <= 0) {
              var idxN = _targets.indexOf(nearest);
              if (idxN !== -1) _targets.splice(idxN, 1);
              var lPts = 12 * _combo;
              _score += lPts;
              _waveKills++;
              _addFloat(nearest.x, nearest.y, '+' + lPts, '#7dd3fc', false);
            }
          }
        }
      }

      // Defense Boss motion & drone spawning
      if (_boss && _boss.mode === 'defense') {
        if (_boss.flash > 0) _boss.flash = Math.max(0, _boss.flash - rawDt * 7);
        var bAng = Math.atan2(cy - _boss.y, cx - _boss.x);
        _boss.x += Math.cos(bAng) * _boss.spd * dt;
        _boss.y += Math.sin(bAng) * _boss.spd * dt;
        _boss.rot += dt * 1.2;
        _boss.spawnCd -= dt;
        if (_boss.spawnCd <= 0) {
          _boss.spawnCd = 2.8;
          _targets.push({
            x: _boss.x, y: _boss.y,
            vx: Math.cos(bAng + 0.35) * 115, vy: Math.sin(bAng + 0.35) * 115,
            spd: 115, r: 14, kind: 'enemy', hp: 1, maxHp: 1, flash: 0, phase: 0, rot: bAng
          });
        }
        if (Math.hypot(_boss.x - cx, _boss.y - cy) < 46 + _boss.r) {
          _hearts = Math.max(0, _hearts - 2);
          _boss = null;
          _shieldFlash = 1;
          _triggerShake(13);
          _burst(cx, cy, '#f43f5e', 30, 1.3);
          _addFloat(cx, cy - 54, '💥 הבוס התנגש במגן!', '#fda4af', true);
          _sfx('damage');
          if (_hearts <= 0) { _endGame(); return; }
        }
      }

      // Enemy plasma bolts from orbiters
      for (var eb = _enemyBolts.length - 1; eb >= 0; eb--) {
        var bolt = _enemyBolts[eb];
        bolt.x += bolt.vx * dt; bolt.y += bolt.vy * dt;
        if (Math.hypot(bolt.x - cx, bolt.y - cy) < 42) {
          _enemyBolts.splice(eb, 1);
          if (_shieldInvuln <= 0) {
            _hearts--; _streak = 0; _combo = 1; _shieldFlash = 1; _shieldInvuln = 0.65;
            _triggerShake(8); _burst(cx, cy, '#f43f5e', 18, 1.0); _sfx('damage');
            _addFloat(cx, cy - 48, 'פגיעת לייזר!', '#fda4af', true);
            if (_hearts <= 0) { _endGame(); return; }
          }
          continue;
        }
        if (bolt.x < -30 || bolt.x > W + 30 || bolt.y < -30 || bolt.y > H + 30) _enemyBolts.splice(eb, 1);
      }
    }

    // Update arrows (with wind in archery!)
    for (var i = _arrows.length - 1; i >= 0; i--) {
      var a = _arrows[i];
      a.px = a.x; a.py = a.y;
      if (_mode === 'archery' && _wind) a.vx += _wind * dt;
      a.x += a.vx * dt; a.y += a.vy * dt;
      if (a.gravity) a.vy += a.gravity * dt;
      a.trail.push({ x: a.x, y: a.y });
      if (a.trail.length > 10) a.trail.shift();

      // Check Boss collision
      if (_boss && (!a.hitIds || a.hitIds.indexOf(_boss) === -1)) {
        var bDist = _segCircleDist(a.px, a.py, a.x, a.y, _boss.x, _boss.y);
        if (bDist <= _boss.r + 8) {
          a.scored = true;
          if (a.volley) a.volley.hit = true;
          _shotsHit++;
          var isCrit = bDist < _boss.r * 0.45;
          var dmg = isCrit ? 2 : 1;
          _boss.hp -= dmg;
          _boss.flash = 1;
          _streak++;
          _combo = _streak >= 8 ? 5 : (_streak >= 5 ? 3 : (_streak >= 3 ? 2 : 1));
          if (_combo > _maxCombo) _maxCombo = _combo;
          var bPts = (isCrit ? 45 : 20) * _combo;
          if (_upg.crit && isCrit) bPts = Math.round(bPts * 1.4);
          _score += bPts;
          _ultCharge = Math.min(100, _ultCharge + 7);
          _burst(a.x, a.y, isCrit ? '#fbbf24' : '#f43f5e', isCrit ? 18 : 10, 1.0);
          _addFloat(a.x, a.y - 10, (isCrit ? '💥 קריטי! +' : '+') + bPts, isCrit ? '#fde047' : '#fda4af', isCrit);
          _sfx(isCrit ? 'bullseye' : 'armor');
          if (isCrit) { _hitStop = 0.025; _triggerShake(5); }
          if (a.pierce > 0) { a.pierce--; a.hitIds.push(_boss); }
          else { _arrows.splice(i, 1); }
          if (_boss.hp <= 0) {
            if (_mode === 'archery') _killArcheryBoss();
            else _killDefenseBoss();
            if (_pickingUpgrade) return;
          }
          continue;
        }
      }

      // Shoot down enemy plasma bolts in defense!
      if (_mode === 'defense') {
        for (var ebi = _enemyBolts.length - 1; ebi >= 0; ebi--) {
          if (_segCircleDist(a.px, a.py, a.x, a.y, _enemyBolts[ebi].x, _enemyBolts[ebi].y) < 14) {
            _burst(_enemyBolts[ebi].x, _enemyBolts[ebi].y, '#38bdf8', 8, 0.7);
            _enemyBolts.splice(ebi, 1);
            _score += 10;
            break;
          }
        }
      }

      if (a.x < -55 || a.x > W + 55 || a.y < -55 || a.y > H + 55) {
        if (_mode === 'archery') {
          if (a.volley) {
            a.volley.remaining--;
            if (a.volley.remaining <= 0 && !a.volley.hit) { _streak = 0; _combo = 1; }
          } else if (!a.scored) {
            _streak = 0; _combo = 1;
          }
        }
        _arrows.splice(i, 1);
      }
    }

    // Update targets & swept arrow collisions
    for (var j = _targets.length - 1; j >= 0; j--) {
      if (_pickingUpgrade || !_running) break;
      var t = _targets[j];
      if (!t || t._dead) continue;
      if (t.flash > 0) t.flash = Math.max(0, t.flash - rawDt * 7);

      if (_mode === 'archery') {
        t.x += t.vx * dt;
        t.baseY += t.vy * dt;
        if (t.baseY < 62 || t.baseY > H * 0.58) {
          t.baseY = Math.max(62, Math.min(H * 0.58, t.baseY));
          t.vy *= -1;
        }
        t.y = t.baseY + Math.sin(_elapsed * t.bobFreq + t.phase) * t.bobAmp;
        t.rot += dt * (t.kind === 'gold' ? 2.4 : 1.1);
        if (t.kind === 'gold' && Math.random() < dt * 24) _burst(t.x, t.y, '#fde047', 1, 0.28);
        if (t.x < -75 || t.x > W + 75) { t._dead = true; continue; }
      } else {
        var dCenter = Math.hypot(t.x - cx, t.y - cy);
        if (t.kind === 'gold') {
          // Weaving fast striker
          var baseA = Math.atan2(cy - t.y, cx - t.x);
          var weave = Math.sin(_elapsed * 7 + t.phase) * 0.55;
          t.vx = Math.cos(baseA + weave) * t.spd;
          t.vy = Math.sin(baseA + weave) * t.spd;
        } else if (t.kind === 'orbiter') {
          var oAng = Math.atan2(t.y - cy, t.x - cx);
          if (dCenter > 158) {
            t.vx = -Math.cos(oAng) * t.spd;
            t.vy = -Math.sin(oAng) * t.spd;
          } else {
            // Orbit around shield & fire bolt
            t.vx = -Math.sin(oAng) * 72;
            t.vy = Math.cos(oAng) * 72;
            t.fireCd -= dt;
            if (t.fireCd <= 0) {
              t.fireCd = 2.6;
              var toC = Math.atan2(cy - t.y, cx - t.x);
              _enemyBolts.push({ x: t.x, y: t.y, vx: Math.cos(toC) * 165, vy: Math.sin(toC) * 165 });
            }
          }
        }
        t.x += t.vx * dt; t.y += t.vy * dt;
        t.rot = Math.atan2(t.vy, t.vx);

        if (t.kind === 'heal') {
          if (t.x < -80 || t.x > W + 80 || t.y < -80 || t.y > H + 80) { _targets.splice(j, 1); continue; }
        } else if (dCenter < 44 + t.r * 0.65) {
          _targets.splice(j, 1);
          if (_shieldInvuln <= 0) {
            _hearts--; _streak = 0; _combo = 1;
            _shieldFlash = 1; _shieldInvuln = 0.7;
            _triggerShake(10);
            _burst(cx, cy, '#f43f5e', 24, 1.15);
            _addRing(cx, cy, '#fb7185', 120, 4);
            _addFloat(cx, cy - 52, 'פגיעה במגן!', '#fda4af', true);
            _sfx('damage');
            var kbRange = 175 + (_upg.aegis || 0) * 45;
            for (var kb = 0; kb < _targets.length; kb++) {
              var ot = _targets[kb];
              if (ot.kind === 'heal') continue;
              var kd = Math.hypot(ot.x - cx, ot.y - cy);
              if (kd < kbRange && kd > 1) {
                ot.x += ((ot.x - cx) / kd) * 68;
                ot.y += ((ot.y - cy) / kd) * 68;
              }
            }
            if (_hearts <= 0) { _endGame(); return; }
          }
          continue;
        }
      }

      // Swept collision with player arrows
      var destroyed = false;
      for (var k = _arrows.length - 1; k >= 0; k--) {
        var ar = _arrows[k];
        if (ar.hitIds && ar.hitIds.indexOf(t) !== -1) continue;
        var dist = _segCircleDist(ar.px, ar.py, ar.x, ar.y, t.x, t.y);
        if (dist <= t.r + 8) {
          ar.scored = true;
          if (ar.volley) ar.volley.hit = true;
          if (t.kind !== 'decoy') _shotsHit++;
          var isBullseye = (_mode === 'archery' && (t.kind === 'shield' || t.kind === 'armored') && dist < t.r * (0.44 + (_upg.charge || 0) * 0.08));

          if (ar.pierce > 0 && t.kind !== 'decoy') { ar.pierce--; ar.hitIds.push(t); }
          else _arrows.splice(k, 1);

          t.hp -= (isBullseye ? 2 : 1);
          t.flash = 1;
          if (ar.blast > 0 && t.kind !== 'decoy' && t.kind !== 'heal') {
            _applySplashDamage(t.x, t.y, 48 + ar.blast * 18, t);
          }
          if (t.hp > 0) {
            if (_mode === 'defense') {
              var kAng = Math.atan2(t.y - cy, t.x - cx);
              t.x += Math.cos(kAng) * 16; t.y += Math.sin(kAng) * 16;
            }
            _burst(t.x, t.y, '#cbd5e1', 10, 0.85);
            _addRing(t.x, t.y, '#f59e0b', 34, 2.5);
            _sfx('armor');
            break;
          }

          destroyed = true;
          if (t.kind === 'decoy') {
            _score = Math.max(0, _score - 15); _streak = 0; _combo = 1;
            _triggerShake(7);
            _burst(t.x, t.y, '#ef4444', 20, 1.1);
            _addRing(t.x, t.y, '#ef4444', 56, 3.5);
            _addFloat(t.x, t.y - 6, '-15 הטעיה!', '#fca5a5', true);
            _sfx('decoy');
          } else if (t.kind === 'heal') {
            _hearts = Math.min(_maxHearts, _hearts + 1); _score += 30; _shieldHealFlash = 1;
            _burst(t.x, t.y, '#34d399', 22, 1.1);
            _addRing(t.x, t.y, '#34d399', 64, 3.5);
            _addRing(cx, cy, '#34d399', 90, 3);
            _addFloat(t.x, t.y - 8, '+1 ❤️ שיקום מגן!', '#6ee7b7', true);
            _sfx('heal');
          } else {
            _streak++;
            _combo = _streak >= 8 ? 5 : (_streak >= 5 ? 3 : (_streak >= 3 ? 2 : 1));
            if (_combo > _maxCombo) _maxCombo = _combo;
            var ultGain = (t.kind === 'gold' ? 16 : (isBullseye ? 14 : 8)) * (1 + (_upg.charge || 0) * 0.65);
            _ultCharge = Math.min(100, _ultCharge + ultGain);

            var basePts = t.kind === 'gold' ? (_mode === 'archery' ? 50 : 40)
              : (isBullseye ? 28 : (t.kind === 'heavy' || t.kind === 'armored' ? 35 : (t.kind === 'orbiter' ? 30 : 12)));
            var pts = basePts * _combo;
            if (isBullseye && _upg.crit) pts = Math.round(pts * 1.4);
            _score += pts;

            // Splitter spawns 2 fast mini-drones in defense!
            if (_mode === 'defense' && t.kind === 'splitter') {
              for (var sp = -1; sp <= 1; sp += 2) {
                var sAng = Math.atan2(cy - t.y, cx - t.x) + sp * 0.48;
                _targets.push({
                  x: t.x + sp * 10, y: t.y,
                  vx: Math.cos(sAng) * 112, vy: Math.sin(sAng) * 112,
                  spd: 112, r: 13, kind: 'enemy', hp: 1, maxHp: 1, flash: 0, phase: sp, rot: sAng
                });
              }
            }

            if (_mode === 'archery') {
              _stageProgress += pts;
            } else {
              _waveKills++;
            }

            if (t.kind === 'gold') {
              if (_mode === 'archery') {
                _timeLeft = Math.min(75, _timeLeft + 3);
                _lastTickSec = Math.max(_lastTickSec, Math.ceil(_timeLeft));
              }
              _triggerShake(5);
              _burst(t.x, t.y, '#fbbf24', 24, 1.2);
              _addRing(t.x, t.y, '#fde047', 68, 3.5);
              _addFloat(t.x, t.y - 8, (_mode === 'archery' ? '⚡ +' + pts + ' (+3s)' : '⚡ +' + pts), '#fde047', true);
              _sfx('gold');
            } else if (isBullseye) {
              _bullseyes++;
              _hitStop = 0.028;
              _triggerShake(6);
              _burst(t.x, t.y, '#fbbf24', 24, 1.2);
              _burst(t.x, t.y, '#818cf8', 10, 0.9);
              _addRing(t.x, t.y, '#fbbf24', 66, 3.8);
              _addFloat(t.x, t.y - 10, 'בול יהונתן! +' + pts, '#fde047', true);
              _sfx('bullseye');
            } else {
              _burst(t.x, t.y, t.kind === 'heavy' || t.kind === 'armored' ? '#f59e0b' : (t.kind === 'splitter' ? '#c084fc' : '#818cf8'), 14, 0.95);
              _addRing(t.x, t.y, t.kind === 'splitter' ? '#c084fc' : '#a5b4fc', 42, 2.5);
              _addFloat(t.x, t.y - 4, '+' + pts, t.kind === 'heavy' ? '#fcd34d' : '#c7d2fe', false);
              _sfx('hit', _streak);
            }
          }
          break;
        }
      }
      if (destroyed) t._dead = true;
    }

    // Single safe compaction pass for dead targets (prevents mid-loop splash splice crash!)
    for (var ci = _targets.length - 1; ci >= 0; ci--) {
      if (!_targets[ci] || _targets[ci]._dead) _targets.splice(ci, 1);
    }

    // Check Stage / Wave Advancement (when no active boss)
    if (_mode === 'archery' && !_boss && _stageProgress >= _stageGoal) {
      _advanceArcheryStage();
    } else if (_mode === 'defense' && !_boss && _waveKills >= _waveGoal) {
      _advanceDefenseWave();
    }

    _updateHud(false);
  }

  // ==================== RENDERING ====================
  function _drawArcheryBg(ctx) {
    // Stage-themed dynamic sky gradient
    var palette = _boss
      ? ['#140514', '#2a0b24', '#3b1530', '#1e1024']
      : (_stage % 3 === 2
        ? ['#0a091c', '#1e1b4b', '#432145', '#2a1830']
        : ['#050914', '#0f1b38', '#1e294a', '#262545']);
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, palette[0]);
    g.addColorStop(0.55, palette[1]);
    g.addColorStop(0.85, palette[2]);
    g.addColorStop(1, palette[3]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    var glow = ctx.createRadialGradient(W * 0.5, H * 0.88, 10, W * 0.5, H * 0.88, W * 0.55);
    glow.addColorStop(0, _combo >= 5 ? 'rgba(251,191,36,0.2)' : (_boss ? 'rgba(244,63,94,0.18)' : 'rgba(99,102,241,0.15)'));
    glow.addColorStop(1, 'rgba(15,23,42,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // Moon
    ctx.save();
    ctx.fillStyle = 'rgba(254,243,199,0.22)';
    ctx.beginPath(); ctx.arc(82, 64, 24, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(254,249,195,0.85)';
    ctx.beginPath(); ctx.arc(82, 64, 15, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = palette[0];
    ctx.beginPath(); ctx.arc(89, 59, 13.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // Stars
    for (var s = 0; s < _stars.length; s++) {
      var st = _stars[s];
      ctx.globalAlpha = 0.24 + 0.64 * (0.5 + 0.5 * Math.sin(_elapsed * st.speed + st.phase));
      ctx.fillStyle = st.tint;
      ctx.beginPath(); ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Live wind streaks when windy
    if (Math.abs(_wind) > 5) {
      ctx.strokeStyle = 'rgba(186,230,253,0.16)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      var sgn = _wind > 0 ? 1 : -1;
      for (var w = 0; w < _windMotes.length; w++) {
        var mt = _windMotes[w];
        ctx.moveTo(mt.x, mt.y);
        ctx.lineTo(mt.x + mt.len * sgn, mt.y);
      }
      ctx.stroke();
    }

    // Mountain ridges
    ctx.fillStyle = '#0d152b';
    ctx.beginPath(); ctx.moveTo(_ridgeFar[0][0], _ridgeFar[0][1]);
    for (var r1 = 1; r1 < _ridgeFar.length; r1++) ctx.lineTo(_ridgeFar[r1][0], _ridgeFar[r1][1]);
    ctx.closePath(); ctx.fill();

    ctx.fillStyle = '#080e1f';
    ctx.beginPath(); ctx.moveTo(_ridgeNear[0][0], _ridgeNear[0][1]);
    for (var r2 = 1; r2 < _ridgeNear.length; r2++) ctx.lineTo(_ridgeNear[r2][0], _ridgeNear[r2][1]);
    ctx.closePath(); ctx.fill();

    // Parapet
    var platY = H - 24;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, platY, W, 24);
    ctx.strokeStyle = _combo >= 3 ? 'rgba(251,191,36,0.45)' : 'rgba(129,140,248,0.3)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(0, platY); ctx.lineTo(W, platY); ctx.stroke();

    // Bullet-Time Focus blue vignette when slowed down
    if (_timeScale < 0.85) {
      var fa = (1 - _timeScale) * 0.42;
      var vig = ctx.createRadialGradient(W / 2, H / 2, H * 0.28, W / 2, H / 2, W * 0.62);
      vig.addColorStop(0, 'rgba(56,189,248,0)');
      vig.addColorStop(1, 'rgba(56,189,248,' + fa.toFixed(3) + ')');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, W, H);
    }
  }

  function _drawDefenseBg(ctx) {
    var cx = W / 2, cy = H / 2;
    if (!_defGrad) {
      _defGrad = ctx.createRadialGradient(cx, cy, 24, cx, cy, W * 0.62);
      _defGrad.addColorStop(0, '#132042');
      _defGrad.addColorStop(0.55, '#091124');
      _defGrad.addColorStop(1, '#040812');
    }
    ctx.fillStyle = _defGrad;
    ctx.fillRect(0, 0, W, H);

    for (var s = 0; s < _stars.length; s += 2) {
      var st = _stars[s];
      ctx.globalAlpha = 0.16 + 0.3 * (0.5 + 0.5 * Math.sin(_elapsed * st.speed + st.phase));
      ctx.fillStyle = st.tint;
      ctx.beginPath(); ctx.arc(st.x, (st.y * 1.38) % H, st.r * 0.9, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Radar sweep
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(_radarAngle);
    var sweep = ctx.createRadialGradient(0, 0, 44, 0, 0, 340);
    sweep.addColorStop(0, _boss ? 'rgba(244,63,94,0.18)' : 'rgba(99,102,241,0.17)');
    sweep.addColorStop(1, 'rgba(99,102,241,0)');
    ctx.fillStyle = sweep;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 340, -0.42, 0); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = _boss ? 'rgba(244,63,94,0.35)' : 'rgba(129,140,248,0.3)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(46, 0); ctx.lineTo(340, 0); ctx.stroke();
    ctx.restore();

    ctx.strokeStyle = 'rgba(148,163,184,0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    var radii = [92, 168, 244, 320];
    for (var ri = 0; ri < radii.length; ri++) {
      ctx.moveTo(cx + radii[ri], cy);
      ctx.arc(cx, cy, radii[ri], 0, Math.PI * 2);
    }
    ctx.moveTo(cx, 0); ctx.lineTo(cx, H);
    ctx.moveTo(0, cy); ctx.lineTo(W, cy);
    ctx.stroke();

    // Expanding Golden Shield Nova wave
    if (_novaWave > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(251,191,36,0.85)';
      ctx.lineWidth = 6;
      ctx.shadowColor = '#fbbf24'; ctx.shadowBlur = 20;
      ctx.beginPath(); ctx.arc(cx, cy, _novaWave, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }

    if (_running && _hearts === 1) {
      var pulse = 0.14 + 0.11 * Math.sin(_elapsed * 6.5);
      var vig = ctx.createRadialGradient(cx, cy, H * 0.25, cx, cy, W * 0.62);
      vig.addColorStop(0, 'rgba(244,63,94,0)');
      vig.addColorStop(1, 'rgba(244,63,94,' + pulse.toFixed(3) + ')');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, W, H);
    }
  }

  function _drawArcheryBow(ctx) {
    var bx = W / 2, by = H - 44;
    var pullRatio = 0;

    if (_dragging && _dragStart && _dragCurr) {
      var dx = _dragStart.x - _dragCurr.x;
      var dy = _dragStart.y - _dragCurr.y;
      var mag = Math.min(155, Math.hypot(dx, dy));
      pullRatio = Math.max(0, Math.min(1, (mag - 12) / 143));

      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 1.5; ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(_dragStart.x, _dragStart.y); ctx.lineTo(_dragCurr.x, _dragCurr.y); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath(); ctx.arc(_dragStart.x, _dragStart.y, 4, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = pullRatio > 0.75 ? '#fbbf24' : '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(_dragCurr.x, _dragCurr.y, 9, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();

      if (mag > 14) {
        var ang = Math.atan2(dy, dx);
        _aimAngle = ang;
        var v0 = mag * 6.2;
        var dots = 13 + (_upg.crit || 0) * 6;
        for (var step = 1; step <= dots; step++) {
          var st = step * 0.044;
          var px = bx + Math.cos(ang) * v0 * st + 0.5 * _wind * st * st;
          var py = by + Math.sin(ang) * v0 * st + 0.5 * 410 * st * st;
          if (py > H + 10) break;
          var dotAlpha = Math.max(0.08, 0.9 - step * (0.8 / dots));
          ctx.fillStyle = _timeScale < 0.8
            ? 'rgba(56,189,248,' + dotAlpha.toFixed(2) + ')'
            : (pullRatio > 0.78 ? 'rgba(251,191,36,' + dotAlpha.toFixed(2) + ')' : 'rgba(165,180,252,' + dotAlpha.toFixed(2) + ')');
          ctx.beginPath();
          ctx.arc(px, py, Math.max(1.5, 4.3 - step * 0.16), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Power + Focus arcs under bow
    if (pullRatio > 0.02) {
      ctx.save();
      var pCol = pullRatio > 0.8 ? '#fbbf24' : (pullRatio > 0.45 ? '#38bdf8' : '#34d399');
      ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(bx, by + 6, 44, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
      ctx.strokeStyle = pCol; ctx.shadowColor = pCol; ctx.shadowBlur = 10;
      ctx.beginPath(); ctx.arc(bx, by + 6, 44, Math.PI * 1.15, Math.PI * (1.15 + 0.7 * pullRatio)); ctx.stroke();
      ctx.restore();
    }

    if (_running && !_paused && !_hasShot && !_dragging && _hintTimer > 1.2) {
      ctx.save();
      ctx.globalAlpha = 0.35 + 0.35 * Math.sin(_elapsed * 4);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '700 13px Rubik, Assistant, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('↓ משוך אחורה להאטת זמן ושחרר לירי ↓', bx, by - 58);
      ctx.restore();
    }

    // Recurve Bow
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(_aimAngle + Math.PI / 2);
    var flex = pullRatio * 7.5;
    var stringPull = pullRatio * 24 + Math.sin(_bowTwang * 28) * _bowTwang * 7;
    var hot = _combo >= 3 || !!_upg.blast;
    if (hot) { ctx.shadowColor = _upg.blast ? '#fb923c' : '#fbbf24'; ctx.shadowBlur = 14; }

    ctx.strokeStyle = _timeScale < 0.8 ? 'rgba(125,211,252,0.9)' : 'rgba(226,232,240,0.75)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-34 + flex * 0.55, 2 + flex * 0.45);
    ctx.lineTo(0, 4 + stringPull);
    ctx.lineTo(34 - flex * 0.55, 2 + flex * 0.45);
    ctx.stroke();

    ctx.strokeStyle = hot ? '#fbbf24' : '#e2e8f0';
    ctx.lineWidth = 4.5; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-34 + flex * 0.55, 2 + flex * 0.45);
    ctx.quadraticCurveTo(-24, -18 + flex * 0.2, 0, -16);
    ctx.quadraticCurveTo(24, -18 + flex * 0.2, 34 - flex * 0.55, 2 + flex * 0.45);
    ctx.stroke();

    ctx.strokeStyle = hot ? '#f59e0b' : '#6366f1';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(-7, -15.5); ctx.lineTo(7, -15.5); ctx.stroke();

    if (_dragging && pullRatio > 0.03) {
      var tailY = 4 + stringPull, tipY = tailY - 34;
      var arrowCol = _upg.blast ? '#fb923c' : (_upg.pierce ? '#38bdf8' : '#fde047');
      ctx.strokeStyle = arrowCol; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(0, tailY); ctx.lineTo(0, tipY); ctx.stroke();
      ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(0, tailY - 2); ctx.lineTo(-4.5, tailY + 3); ctx.moveTo(0, tailY - 2); ctx.lineTo(4.5, tailY + 3); ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.moveTo(0, tipY - 7); ctx.lineTo(-4.5, tipY + 2); ctx.lineTo(4.5, tipY + 2); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  function _drawDefenseShield(ctx) {
    var cx = W / 2, cy = H / 2;
    ctx.save();
    if (_running && !_paused && !_pickingUpgrade) {
      ctx.save();
      ctx.strokeStyle = _combo >= 5 ? 'rgba(251,191,36,0.22)' : 'rgba(129,140,248,0.18)';
      ctx.lineWidth = 1.5; ctx.setLineDash([5, 7]);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(_aimAngle) * 52, cy + Math.sin(_aimAngle) * 52);
      ctx.lineTo(cx + Math.cos(_aimAngle) * 265, cy + Math.sin(_aimAngle) * 265);
      ctx.stroke();
      ctx.restore();
    }

    var auraCol = _shieldFlash > 0 ? 'rgba(244,63,94,0.36)'
      : (_shieldHealFlash > 0 ? 'rgba(52,211,153,0.34)'
      : (_combo >= 5 ? 'rgba(251,191,36,0.24)' : 'rgba(79,70,229,0.22)'));
    var aura = ctx.createRadialGradient(cx, cy, 16, cx, cy, 58);
    aura.addColorStop(0, auraCol); aura.addColorStop(1, 'rgba(15,23,42,0)');
    ctx.fillStyle = aura;
    ctx.beginPath(); ctx.arc(cx, cy, 58, 0, Math.PI * 2); ctx.fill();

    ctx.beginPath(); ctx.arc(cx, cy, 38, 0, Math.PI * 2);
    ctx.fillStyle = _shieldFlash > 0 ? 'rgba(225,29,72,0.35)' : 'rgba(15,23,42,0.88)';
    ctx.fill();

    // Segmented energy shield matching _maxHearts
    var segColor = _hearts >= 3 ? (_combo >= 3 ? '#fbbf24' : '#34d399') : (_hearts === 2 ? '#f59e0b' : '#fb7185');
    var segArc = (Math.PI * 2) / _maxHearts;
    for (var s = 0; s < _maxHearts; s++) {
      var startA = -Math.PI / 2 + s * segArc + 0.12;
      var endA = startA + segArc - 0.24;
      ctx.beginPath(); ctx.arc(cx, cy, 42, startA, endA);
      ctx.lineWidth = 4; ctx.lineCap = 'round';
      if (s < _hearts) { ctx.strokeStyle = segColor; ctx.shadowColor = segColor; ctx.shadowBlur = 9; }
      else { ctx.strokeStyle = 'rgba(148,163,184,0.18)'; ctx.shadowBlur = 0; }
      ctx.stroke();
    }
    ctx.shadowBlur = 0;

    if (_crestImg.complete && _crestImg.naturalWidth > 0) {
      var breathe = 1 + Math.sin(_elapsed * 3) * 0.025;
      var cw = 50 * breathe, ch = 54 * breathe;
      ctx.drawImage(_crestImg, cx - cw / 2, cy - ch / 2, cw, ch);
    }

    // Autonomous Wingman Drones + Lasers
    for (var l = 0; l < _lasers.length; l++) {
      var ls = _lasers[l];
      ctx.save();
      ctx.strokeStyle = 'rgba(56,189,248,' + Math.min(1, ls.life * 8).toFixed(2) + ')';
      ctx.lineWidth = 2.6;
      ctx.shadowColor = '#38bdf8'; ctx.shadowBlur = 10;
      ctx.beginPath(); ctx.moveTo(ls.x1, ls.y1); ctx.lineTo(ls.x2, ls.y2); ctx.stroke();
      ctx.restore();
    }
    for (var w = 0; w < _wingmen.length; w++) {
      var wm = _wingmen[w];
      var wx = cx + Math.cos(wm.angle) * 68;
      var wy = cy + Math.sin(wm.angle) * 68;
      ctx.save();
      ctx.translate(wx, wy);
      ctx.rotate(wm.angle + Math.PI / 2);
      ctx.shadowColor = '#38bdf8'; ctx.shadowBlur = 12;
      ctx.fillStyle = '#0ea5e9'; ctx.strokeStyle = '#e0f2fe'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(8, 7); ctx.lineTo(0, 3); ctx.lineTo(-8, 7); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.restore();
    }

    // Rotating orbital bow turret
    ctx.translate(cx, cy);
    ctx.rotate(_aimAngle);
    var rec = _bowRecoil * 4.5;
    var tipX = 33 - rec + 17 * Math.cos(Math.PI * 0.44);
    var tipY = 17 * Math.sin(Math.PI * 0.44);
    ctx.strokeStyle = _combo >= 3 ? '#fbbf24' : '#a5b4fc';
    ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(33 - rec, 0, 17, -Math.PI * 0.44, Math.PI * 0.44); ctx.stroke();

    var strX = 30 - rec - Math.sin(_bowRecoil * 20) * _bowRecoil * 4;
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(tipX, -tipY); ctx.lineTo(strX, 0); ctx.lineTo(tipX, tipY); ctx.stroke();

    if (_bowRecoil < 0.35) {
      ctx.strokeStyle = _combo >= 3 ? '#fde047' : '#e2e8f0'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(strX, 0); ctx.lineTo(52, 0); ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.moveTo(57, 0); ctx.lineTo(50, -3.2); ctx.lineTo(50, 3.2); ctx.closePath(); ctx.fill();
    }
    if (_muzzleFlash > 0) {
      ctx.fillStyle = 'rgba(254,240,138,' + _muzzleFlash.toFixed(2) + ')';
      ctx.beginPath(); ctx.arc(52, 0, 5 + _muzzleFlash * 5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function _drawBoss(ctx) {
    if (!_boss) return;
    var b = _boss;
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.shadowColor = '#f43f5e';
    ctx.shadowBlur = 22;

    // Rotating outer armor arcs
    ctx.save();
    ctx.rotate(_elapsed * 1.6);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 4;
    for (var s = 0; s < 4; s++) {
      ctx.beginPath();
      ctx.arc(0, 0, b.r + 7, s * Math.PI / 2 + 0.15, s * Math.PI / 2 + 1.05);
      ctx.stroke();
    }
    ctx.restore();

    // Octagonal dreadnought hull
    ctx.fillStyle = b.flash > 0 ? '#ffffff' : '#1e293b';
    ctx.strokeStyle = '#fb7185';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    for (var k = 0; k < 8; k++) {
      var a = (Math.PI / 4) * k + _elapsed * 0.4;
      if (k === 0) ctx.moveTo(Math.cos(a) * b.r, Math.sin(a) * b.r);
      else ctx.lineTo(Math.cos(a) * b.r, Math.sin(a) * b.r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing golden weak-point core (2x Crit target!)
    var corePulse = 1 + Math.sin(_elapsed * 9) * 0.12;
    ctx.fillStyle = '#fbbf24';
    ctx.shadowColor = '#fde047'; ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(0, 0, b.r * 0.38 * corePulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, b.r * 0.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function _drawTargets(ctx) {
    for (var i = 0; i < _targets.length; i++) {
      var t = _targets[i];
      ctx.save();
      ctx.translate(t.x, t.y);
      if (t.kind === 'gold') {
        var pulse = 1 + Math.sin(_elapsed * 9 + t.phase) * 0.08;
        ctx.shadowColor = '#fbbf24'; ctx.shadowBlur = 16;
        ctx.save(); ctx.rotate(_elapsed * 3.2);
        ctx.strokeStyle = 'rgba(254,240,138,0.65)'; ctx.lineWidth = 1.8; ctx.setLineDash([5, 5]);
        ctx.beginPath(); ctx.arc(0, 0, (t.r + 5) * pulse, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
        var gg = ctx.createRadialGradient(-4, -4, 2, 0, 0, t.r);
        gg.addColorStop(0, '#fef08a'); gg.addColorStop(0.55, '#f59e0b'); gg.addColorStop(1, '#b45309');
        ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(0, 0, t.r, 0, Math.PI * 2); ctx.fill();
        ctx.shadowBlur = 0; ctx.fillStyle = '#451a03';
        ctx.beginPath();
        ctx.moveTo(2, -9); ctx.lineTo(-6, 1); ctx.lineTo(-0.5, 1); ctx.lineTo(-3, 9); ctx.lineTo(6, -1); ctx.lineTo(0.5, -1);
        ctx.closePath(); ctx.fill();
      } else if (t.kind === 'decoy') {
        var dp = 1 + Math.sin(_elapsed * 8 + t.phase) * 0.07;
        ctx.shadowColor = '#ef4444'; ctx.shadowBlur = 14;
        ctx.save(); ctx.rotate(-_elapsed * 2.2);
        ctx.strokeStyle = 'rgba(248,113,113,0.75)'; ctx.lineWidth = 2;
        for (var k = 0; k < 4; k++) {
          ctx.beginPath(); ctx.arc(0, 0, (t.r + 4) * dp, k * Math.PI / 2 + 0.2, k * Math.PI / 2 + 0.95); ctx.stroke();
        }
        ctx.restore();
        var dg = ctx.createRadialGradient(-4, -4, 2, 0, 0, t.r);
        dg.addColorStop(0, '#f87171'); dg.addColorStop(0.5, '#dc2626'); dg.addColorStop(1, '#7f1d1d');
        ctx.fillStyle = dg; ctx.beginPath(); ctx.arc(0, 0, t.r, 0, Math.PI * 2); ctx.fill();
        ctx.shadowBlur = 0; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(-7, -7); ctx.lineTo(7, 7); ctx.moveTo(7, -7); ctx.lineTo(-7, 7); ctx.stroke();
      } else if (t.kind === 'heal') {
        var hpPulse = 1 + Math.sin(_elapsed * 6 + t.phase) * 0.08;
        ctx.shadowColor = '#34d399'; ctx.shadowBlur = 16;
        var hg = ctx.createRadialGradient(-3, -3, 2, 0, 0, t.r);
        hg.addColorStop(0, '#a7f3d0'); hg.addColorStop(0.55, '#10b981'); hg.addColorStop(1, '#047857');
        ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(0, 0, t.r * hpPulse, 0, Math.PI * 2); ctx.fill();
        ctx.shadowBlur = 0; ctx.fillStyle = '#ffffff';
        ctx.fillRect(-3, -8, 6, 16); ctx.fillRect(-8, -3, 16, 6);
      } else if (t.kind === 'splitter') {
        ctx.save(); ctx.rotate(_elapsed * 2.2);
        ctx.shadowColor = '#c084fc'; ctx.shadowBlur = 14;
        ctx.fillStyle = t.flash > 0 ? '#ffffff' : '#9333ea';
        ctx.strokeStyle = '#e9d5ff'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(0, -t.r); ctx.lineTo(t.r, 0); ctx.lineTo(0, t.r); ctx.lineTo(-t.r, 0); ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fde047'; ctx.beginPath(); ctx.arc(0, 0, 4.5, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      } else if (t.kind === 'orbiter') {
        ctx.shadowColor = '#38bdf8'; ctx.shadowBlur = 14;
        ctx.fillStyle = t.flash > 0 ? '#ffffff' : '#0284c7';
        ctx.strokeStyle = '#7dd3fc'; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.arc(0, 0, t.r * 0.85, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#f43f5e'; ctx.beginPath(); ctx.arc(0, 0, 5.5, 0, Math.PI * 2); ctx.fill();
      } else if (t.kind === 'heavy' || t.kind === 'armored') {
        ctx.save(); ctx.rotate(_elapsed * 0.9);
        ctx.fillStyle = t.flash > 0 ? '#f8fafc' : '#334155';
        ctx.strokeStyle = t.hp > 1 ? '#f59e0b' : '#fb7185';
        ctx.lineWidth = 3; ctx.shadowColor = t.hp > 1 ? '#f59e0b' : '#f43f5e'; ctx.shadowBlur = 10;
        ctx.beginPath();
        for (var hx = 0; hx < 6; hx++) {
          var ha = (Math.PI / 3) * hx;
          if (hx === 0) ctx.moveTo(Math.cos(ha) * t.r, Math.sin(ha) * t.r);
          else ctx.lineTo(Math.cos(ha) * t.r, Math.sin(ha) * t.r);
        }
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.shadowBlur = 0; ctx.fillStyle = t.hp > 1 ? '#fbbf24' : '#f43f5e';
        ctx.beginPath(); ctx.arc(0, 0, t.r * 0.36, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        var barW = 30, barH = 4.5, bx0 = -barW / 2, by0 = -t.r - 11;
        ctx.fillStyle = 'rgba(15,23,42,0.85)'; ctx.fillRect(bx0 - 1, by0 - 1, barW + 2, barH + 2);
        var segW = (barW - (t.maxHp - 1) * 2) / t.maxHp;
        for (var hs = 0; hs < t.maxHp; hs++) {
          ctx.fillStyle = hs < t.hp ? '#fbbf24' : 'rgba(148,163,184,0.25)';
          ctx.fillRect(bx0 + hs * (segW + 2), by0, segW, barH);
        }
      } else if (t.kind === 'enemy') {
        ctx.save(); ctx.rotate(t.rot);
        ctx.shadowColor = '#f43f5e'; ctx.shadowBlur = 10;
        var flLen = 10 + Math.sin(_elapsed * 30 + t.phase) * 4;
        ctx.fillStyle = 'rgba(251,146,60,0.85)';
        ctx.beginPath(); ctx.moveTo(-t.r * 0.7, -5); ctx.lineTo(-t.r * 0.7 - flLen, 0); ctx.lineTo(-t.r * 0.7, 5); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#e11d48'; ctx.strokeStyle = '#fda4af'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(t.r, 0); ctx.lineTo(-t.r * 0.78, -t.r * 0.78); ctx.lineTo(-t.r * 0.42, 0); ctx.lineTo(-t.r * 0.78, t.r * 0.78); ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.shadowBlur = 0; ctx.fillStyle = '#fef08a';
        ctx.beginPath(); ctx.arc(3, 0, 3.5, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      } else {
        ctx.shadowColor = 'rgba(99,102,241,0.45)'; ctx.shadowBlur = 12;
        ctx.fillStyle = '#dc2626'; ctx.beginPath(); ctx.arc(0, 0, t.r, 0, Math.PI * 2); ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#f8fafc'; ctx.beginPath(); ctx.arc(0, 0, t.r * 0.74, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#4338ca'; ctx.beginPath(); ctx.arc(0, 0, t.r * 0.50, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fbbf24'; ctx.beginPath(); ctx.arc(0, 0, t.r * 0.25, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.beginPath(); ctx.ellipse(-t.r * 0.22, -t.r * 0.28, t.r * 0.42, t.r * 0.2, -0.45, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }

    // Enemy plasma bolts
    for (var eb = 0; eb < _enemyBolts.length; eb++) {
      var bt = _enemyBolts[eb];
      ctx.save();
      ctx.fillStyle = '#fb7185'; ctx.shadowColor = '#f43f5e'; ctx.shadowBlur = 10;
      ctx.beginPath(); ctx.arc(bt.x, bt.y, 5.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(bt.x, bt.y, 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }

  function _drawArrows(ctx) {
    for (var i = 0; i < _arrows.length; i++) {
      var a = _arrows[i];
      if (a.trail && a.trail.length > 1) {
        for (var ti = 1; ti < a.trail.length; ti++) {
          var frac = ti / a.trail.length;
          ctx.strokeStyle = a.ult
            ? 'rgba(253,224,71,' + (frac * 0.78).toFixed(2) + ')'
            : (a.blast > 0 ? 'rgba(251,146,60,' + (frac * 0.62).toFixed(2) + ')'
            : (a.powered ? 'rgba(251,191,36,' + (frac * 0.55).toFixed(2) + ')' : 'rgba(165,180,252,' + (frac * 0.45).toFixed(2) + ')'));
          ctx.lineWidth = frac * (a.ult ? 5 : (a.powered ? 4.2 : 3));
          ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(a.trail[ti - 1].x, a.trail[ti - 1].y); ctx.lineTo(a.trail[ti].x, a.trail[ti].y); ctx.stroke();
        }
      }
      var ang = Math.atan2(a.vy, a.vx);
      ctx.save(); ctx.translate(a.x, a.y); ctx.rotate(ang);
      if (a.powered || a.ult) { ctx.shadowColor = a.blast ? '#fb923c' : '#fbbf24'; ctx.shadowBlur = 10; }
      ctx.strokeStyle = a.powered || a.ult ? '#fde047' : '#f8fafc'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-18, 0); ctx.lineTo(9, 0); ctx.stroke();
      ctx.strokeStyle = a.blast ? '#f97316' : '#818cf8'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(-20, -4.5); ctx.moveTo(-14, 0); ctx.lineTo(-20, 4.5); ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(5, -4.2); ctx.lineTo(7, 0); ctx.lineTo(5, 4.2); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }

  function _drawCanvasHUD(ctx) {
    if (!_running) return;
    ctx.save();

    // 1. Top Stage Progress Bar OR Boss HP Bar
    var barW = 240, barH = 12, bx = W / 2 - barW / 2, by = 14;
    if (_boss) {
      ctx.fillStyle = 'rgba(15,23,42,0.85)';
      ctx.strokeStyle = 'rgba(244,63,94,0.75)';
      ctx.lineWidth = 1.5;
      if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(bx - 20, by, barW + 40, 18, 9); ctx.fill(); ctx.stroke(); }
      else { ctx.fillRect(bx - 20, by, barW + 40, 18); }
      var hpFrac = Math.max(0, _boss.hp / _boss.maxHp);
      ctx.fillStyle = '#f43f5e';
      if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(bx - 18, by + 2, (barW + 36) * hpFrac, 14, 7); ctx.fill(); }
      else { ctx.fillRect(bx - 18, by + 2, (barW + 36) * hpFrac, 14); }
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 10px Rubik, Assistant, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('💀 ' + _boss.name + ' (' + _boss.hp + '/' + _boss.maxHp + ')', W / 2, by + 9.5);
    } else {
      var frac = _mode === 'archery'
        ? Math.min(1, _stageProgress / Math.max(1, _stageGoal))
        : Math.min(1, _waveKills / Math.max(1, _waveGoal));
      ctx.fillStyle = 'rgba(15,23,42,0.72)';
      ctx.strokeStyle = 'rgba(148,163,184,0.28)';
      ctx.lineWidth = 1;
      if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(bx, by, barW, barH, 6); ctx.fill(); ctx.stroke(); }
      else ctx.fillRect(bx, by, barW, barH);
      var pg = ctx.createLinearGradient(bx, by, bx + barW, by);
      pg.addColorStop(0, '#6366f1'); pg.addColorStop(1, '#38bdf8');
      ctx.fillStyle = pg;
      if (frac > 0.02) {
        if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(bx + 1.5, by + 1.5, (barW - 3) * frac, barH - 3, 5); ctx.fill(); }
        else ctx.fillRect(bx + 1.5, by + 1.5, (barW - 3) * frac, barH - 3);
      }
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '800 9.5px Rubik, Assistant, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(_mode === 'archery' ? ('שלב ' + _stage + ' • התקדמות לשדרוג') : ('גל ' + _wave + ' • ' + _waveKills + '/' + _waveGoal), W / 2, by + barH / 2 + 0.5);
    }

    // 2. Wind badge in Archery (Stage 2+)
    if (_mode === 'archery' && Math.abs(_wind) > 5) {
      var wStr = Math.round(Math.abs(_wind) / 10);
      var wText = _wind > 0 ? ('\u2066💨 רוח ימינה ' + wStr + ' ❯\u2069') : ('\u2066❮ ' + wStr + ' רוח שמאלה 💨\u2069');
      ctx.fillStyle = 'rgba(15,23,42,0.75)';
      ctx.strokeStyle = 'rgba(56,189,248,0.4)';
      ctx.lineWidth = 1;
      if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(14, 14, 126, 22, 11); ctx.fill(); ctx.stroke(); }
      else { ctx.fillRect(14, 14, 126, 22); ctx.strokeRect(14, 14, 126, 22); }
      ctx.fillStyle = '#bae6fd';
      ctx.font = '800 10px Assistant, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(wText, 77, 25.5);
    }

    // 3. Active Upgrade Icons (top-right)
    if (_upgIcons.length > 0) {
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '13px sans-serif';
      for (var ui = 0; ui < _upgIcons.length; ui++) {
        var ux = W - 24 - ui * 26, uy = 24;
        ctx.fillStyle = 'rgba(15,23,42,0.78)';
        ctx.strokeStyle = 'rgba(251,191,36,0.45)';
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(ux, uy, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fef08a';
        ctx.fillText(_upgIcons[ui], ux, uy + 1);
      }
    }

    // 4. Interactive Ultimate Gauge / Button (bottom-left)
    var ultReady = _ultCharge >= 100;
    var uw = 158, uh = 24, ux0 = 14, uy0 = H - 34;
    ctx.fillStyle = 'rgba(15,23,42,0.88)';
    ctx.strokeStyle = ultReady ? '#fbbf24' : 'rgba(148,163,184,0.32)';
    ctx.lineWidth = ultReady ? 2 : 1.2;
    if (ultReady) { ctx.shadowColor = '#fbbf24'; ctx.shadowBlur = 12 + Math.sin(_elapsed * 10) * 5; }
    if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(ux0, uy0, uw, uh, 12); ctx.fill(); ctx.stroke(); }
    else ctx.fillRect(ux0, uy0, uw, uh);
    ctx.shadowBlur = 0;

    var uf = Math.max(0, (uw - 4) * (_ultCharge / 100));
    if (uf > 2) {
      var ug = ctx.createLinearGradient(ux0, uy0, ux0 + uw, uy0);
      ug.addColorStop(0, ultReady ? '#f59e0b' : '#4f46e5');
      ug.addColorStop(1, ultReady ? '#fde047' : '#38bdf8');
      ctx.fillStyle = ug;
      if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(ux0 + 2, uy0 + 2, uf, uh - 4, 10); ctx.fill(); }
      else ctx.fillRect(ux0 + 2, uy0 + 2, uf, uh - 4);
    }
    ctx.fillStyle = ultReady ? '#0f172a' : '#e2e8f0';
    ctx.font = '900 10.5px Rubik, Assistant, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var ultLbl = _mode === 'archery' ? '⚡ מטר חיצים! (E)' : '⚡ פעימת מגן! (E)';
    ctx.fillText(ultReady ? ultLbl : ('⚡ אולטימייט: ' + Math.floor(_ultCharge) + '%'), ux0 + uw / 2, uy0 + uh / 2 + 0.5);

    // 5. Focus Stamina indicator in Archery (bottom-right)
    if (_mode === 'archery') {
      var fw = 112, fh = 16, fx = W - fw - 14, fy = H - 30;
      ctx.fillStyle = 'rgba(15,23,42,0.8)';
      ctx.strokeStyle = 'rgba(56,189,248,0.35)';
      ctx.lineWidth = 1;
      if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(fx, fy, fw, fh, 8); ctx.fill(); ctx.stroke(); }
      else { ctx.fillRect(fx, fy, fw, fh); ctx.strokeRect(fx, fy, fw, fh); }
      var ff = Math.max(0, (fw - 4) * (_focusEnergy / 100));
      if (ff > 2) {
        ctx.fillStyle = '#38bdf8';
        if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(fx + 2, fy + 2, ff, fh - 4, 6); ctx.fill(); }
        else ctx.fillRect(fx + 2, fy + 2, ff, fh - 4);
      }
      ctx.fillStyle = '#f8fafc';
      ctx.font = '800 9px Assistant, sans-serif';
      ctx.fillText('⏱️ מיקוד', fx + fw / 2, fy + fh / 2 + 0.5);
    }

    ctx.restore();
  }

  function _drawEffects(ctx) {
    for (var ri = 0; ri < _rings.length; ri++) {
      var ring = _rings[ri];
      var a = Math.max(0, ring.life / ring.maxLife);
      ctx.save(); ctx.globalAlpha = a * 0.85; ctx.strokeStyle = ring.color; ctx.lineWidth = ring.width * a;
      ctx.beginPath(); ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    for (var p = 0; p < _particles.length; p++) {
      var pt = _particles[p];
      var pa = Math.max(0, pt.life / pt.maxLife);
      ctx.globalAlpha = pa; ctx.fillStyle = pt.color;
      if (pt.spark) {
        ctx.strokeStyle = pt.color; ctx.lineWidth = Math.max(1.2, pt.r * 0.7);
        ctx.beginPath(); ctx.moveTo(pt.x, pt.y); ctx.lineTo(pt.x - pt.vx * 0.03, pt.y - pt.vy * 0.03); ctx.stroke();
      } else {
        ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r * (0.4 + 0.6 * pa), 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (var f = 0; f < _floats.length; f++) {
      var fl = _floats[f];
      var prog = 1 - fl.life / fl.maxLife;
      var scale = prog < 0.16 ? (0.65 + (prog / 0.16) * 0.5) : (prog < 0.28 ? 1.15 - ((prog - 0.16) / 0.12) * 0.15 : 1);
      ctx.save();
      ctx.globalAlpha = Math.min(1, fl.life * 1.8);
      ctx.translate(fl.x, fl.y); ctx.scale(scale, scale);
      ctx.font = (fl.big ? '900 16.5px' : '800 14px') + ' Rubik, Assistant, sans-serif';
      ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(2,6,23,0.88)';
      ctx.strokeText(fl.text, 0, 0); ctx.fillStyle = fl.color; ctx.fillText(fl.text, 0, 0);
      ctx.restore();
    }

    for (var b = 0; b < _banners.length; b++) {
      var bn = _banners[b];
      var bp = 1 - bn.life / bn.maxLife;
      var ba = bp < 0.15 ? bp / 0.15 : (bp > 0.75 ? (1 - bp) / 0.25 : 1);
      ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, ba));
      var by = 62 - (1 - ba) * 10;
      ctx.fillStyle = 'rgba(15,23,42,0.88)'; ctx.strokeStyle = bn.color; ctx.lineWidth = 1.6;
      var bw = 300, bh = bn.sub ? 48 : 34;
      if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(W / 2 - bw / 2, by - bh / 2, bw, bh, 14); ctx.fill(); ctx.stroke(); }
      else { ctx.fillRect(W / 2 - bw / 2, by - bh / 2, bw, bh); }
      ctx.fillStyle = '#ffffff'; ctx.font = '900 14.5px Rubik, Assistant, sans-serif';
      ctx.fillText(bn.title, W / 2, bn.sub ? by - 7 : by + 1);
      if (bn.sub) { ctx.fillStyle = '#cbd5e1'; ctx.font = '700 11px Assistant, sans-serif'; ctx.fillText(bn.sub, W / 2, by + 12); }
      ctx.restore();
    }

    if (_running && _paused && !_pickingUpgrade) {
      ctx.save();
      ctx.fillStyle = 'rgba(2,6,23,0.58)'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#ffffff'; ctx.font = '900 26px Rubik, Assistant, sans-serif';
      ctx.fillText('⏸ המשחק מושהה', W / 2, H / 2 - 8);
      ctx.fillStyle = '#cbd5e1'; ctx.font = '700 13px Assistant, sans-serif';
      ctx.fillText('לחץ ▶ או גע במסך כדי להמשיך', W / 2, H / 2 + 22);
      ctx.restore();
    }
  }

  function _render() {
    var d = _getDom();
    var canvas = d.canvas;
    if (!canvas) return;
    if (!canvas.width || !canvas.height) _syncCanvasResolution();
    var ctx = canvas._ygCtx || (canvas._ygCtx = canvas.getContext('2d'));
    if (!ctx) return;

    var sx = canvas.width / W;
    var sy = canvas.height / H;
    ctx.setTransform(sx, 0, 0, sy, _shakeX * sx, _shakeY * sy);

    if (_mode === 'archery') {
      _drawArcheryBg(ctx);
      _drawTargets(ctx);
      _drawBoss(ctx);
      _drawArrows(ctx);
      _drawArcheryBow(ctx);
    } else {
      _drawDefenseBg(ctx);
      _drawTargets(ctx);
      _drawBoss(ctx);
      _drawArrows(ctx);
      _drawDefenseShield(ctx);
    }
    _drawEffects(ctx);
    _drawCanvasHUD(ctx);
  }

  function _loop(ts) {
    if (!_modalOpen) { _rafId = null; return; }
    var dt = _lastTs ? Math.min(0.05, Math.max(0.001, (ts - _lastTs) / 1000)) : 0.016;
    _lastTs = ts;
    _updatePhysics(dt);
    _render();
    if (_running && !_paused && !_pickingUpgrade) {
      _rafId = requestAnimationFrame(_loop);
    } else {
      _rafId = null;
    }
  }

  function _ensureLoop() {
    if (!_rafId && _modalOpen) {
      _lastTs = performance.now();
      _rafId = requestAnimationFrame(_loop);
    }
  }

  // ==================== INPUTS ====================
  function _bindInputs() {
    var d = _getDom();
    var canvas = d.canvas;
    if (!canvas || canvas.dataset.ygBound) return;
    canvas.dataset.ygBound = '1';

    function getPos(ev) {
      var rect = canvas.getBoundingClientRect();
      var cx = ev.touches && ev.touches[0] ? ev.touches[0].clientX : ev.clientX;
      var cy = ev.touches && ev.touches[0] ? ev.touches[0].clientY : ev.clientY;
      return {
        x: ((cx - rect.left) / (rect.width || 1)) * W,
        y: ((cy - rect.top) / (rect.height || 1)) * H
      };
    }

    function onDown(ev) {
      if (!_running || _pickingUpgrade) return;
      if (_paused) {
        ev.preventDefault();
        window.toggleYonatanGamePause(false);
        return;
      }
      if (ev.button !== undefined && ev.button !== 0 && ev.pointerType === 'mouse') return;
      ev.preventDefault();
      var p = getPos(ev);

      // Check interactive Ultimate button click (bottom-left)
      if (_ultCharge >= 100 && p.x >= 8 && p.x <= 182 && p.y >= H - 44) {
        _triggerUltimate();
        return;
      }

      if (ev.pointerId !== undefined && canvas.setPointerCapture) {
        try { canvas.setPointerCapture(ev.pointerId); } catch (e) {}
      }
      _activePointerId = ev.pointerId !== undefined ? ev.pointerId : null;
      _pointerDown = true;

      if (_mode === 'archery') {
        _dragging = true; _dragStart = p; _dragCurr = p; _lastPullTick = 0;
      } else {
        _targetAimAngle = Math.atan2(p.y - H / 2, p.x - W / 2);
        _aimAngle = _targetAimAngle;
        _fireDefenseArrow();
        var baseCd = 0.215 / (1 + (_upg.rapid || 0) * 0.26);
        _autoFireTimer = _combo >= 3 ? baseCd * 0.85 : baseCd;
      }
    }

    function onMove(ev) {
      if (!_running || _paused || _pickingUpgrade) return;
      if (_activePointerId !== null && ev.pointerId !== undefined && ev.pointerId !== _activePointerId && _dragging) return;
      var p = getPos(ev);
      if (_mode === 'archery') {
        if (_dragging) {
          ev.preventDefault();
          _dragCurr = p;
          var pull = Math.min(1, Math.hypot(_dragStart.x - p.x, _dragStart.y - p.y) / 150);
          var step = Math.floor(pull * 4);
          if (step > _lastPullTick) { _lastPullTick = step; _sfx('draw', pull); }
        }
      } else {
        _targetAimAngle = Math.atan2(p.y - H / 2, p.x - W / 2);
      }
    }

    function onUp(ev) {
      if (_activePointerId !== null && ev.pointerId !== undefined && ev.pointerId !== _activePointerId) return;
      _activePointerId = null;
      _pointerDown = false;
      if (!_running || _paused || _pickingUpgrade || _mode !== 'archery' || !_dragging) return;
      _dragging = false;
      if (_dragStart && _dragCurr) {
        var dx = _dragStart.x - _dragCurr.x;
        var dy = _dragStart.y - _dragCurr.y;
        var mag = Math.min(155, Math.hypot(dx, dy));
        if (mag > 16) _fireArcheryShot(Math.atan2(dy, dx), mag);
      }
      _dragStart = null; _dragCurr = null;
    }

    if (window.PointerEvent) {
      canvas.addEventListener('pointerdown', onDown);
      canvas.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    } else {
      canvas.addEventListener('mousedown', onDown);
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
      canvas.addEventListener('touchstart', onDown, { passive: false });
      canvas.addEventListener('touchmove', onMove, { passive: false });
      window.addEventListener('touchend', onUp);
    }

    window.addEventListener('resize', function() { if (_modalOpen) _syncCanvasResolution(); });
    document.addEventListener('visibilitychange', function() {
      if (document.hidden && _running && !_paused && !_pickingUpgrade) window.toggleYonatanGamePause(true);
    });
    document.addEventListener('keydown', function(e) {
      if (!_modalOpen) return;
      if (e.key === 'Escape') { e.preventDefault(); window.closeYonatanGameModal(); return; }
      if (!_running || _pickingUpgrade) return;
      if (e.key === 'e' || e.key === 'E' || e.key === 'ק' || e.key === 'q' || e.key === 'Q') {
        e.preventDefault();
        _triggerUltimate();
      } else if (e.key === ' ' && _mode === 'defense') {
        e.preventDefault();
        if (_ultCharge >= 100 && !_paused) _triggerUltimate();
      } else if (e.key === 'p' || e.key === 'P' || e.key === 'פ' || e.key === ' ') {
        e.preventDefault();
        window.toggleYonatanGamePause();
      }
    });
  }

  // ==================== PUBLIC API ====================
  window.triggerYonatanGameUlt = _triggerUltimate;
  window.toggleYonatanGameSound = function() {
    window._relashonSoundMuted = !window._relashonSoundMuted;
    try { localStorage.setItem('relashon_sound_muted', window._relashonSoundMuted ? 'true' : 'false'); } catch (e) {}
    _updateSoundButton();
    if (!window._relashonSoundMuted) _sfx('start');
  };

  window.toggleYonatanGamePause = function(forcePause) {
    if (!_running || _pickingUpgrade) return;
    _paused = typeof forcePause === 'boolean' ? forcePause : !_paused;
    _dragging = false; _pointerDown = false; _dragStart = null; _dragCurr = null;
    _updatePauseButton();
    if (!_paused && _running) _ensureLoop();
    else _render();
  };

  window.openYonatanGameModal = function(mode) {
    _initEnv();
    _mode = mode === 'defense' ? 'defense' : 'archery';
    var d = _getDom();
    if (!d.modal) return;
    d.modal.classList.remove('hidden');
    if (window.M && typeof window.M.registerOverlay === 'function') {
      window.M.registerOverlay('game');
    }
    _modalOpen = true;
    _running = false; _paused = false; _pickingUpgrade = false;
    _boss = null; _wingmen = []; _lasers = []; _enemyBolts = [];
    _arrows = []; _targets = []; _particles = []; _rings = []; _floats = []; _banners = [];
    _dragging = false; _pointerDown = false;
    _aimAngle = -Math.PI / 2; _targetAimAngle = -Math.PI / 2;
    _timeScale = 1; _wind = 0;
    _syncCanvasResolution();
    _bindInputs();
    if (d.upgOverlay) d.upgOverlay.classList.add('hidden');
    if (d.oStats) d.oStats.classList.add('hidden');
    if (d.overlay) d.overlay.classList.remove('hidden');
    _updateSoundButton();
    _updatePauseButton();
    _updateModeUI();
    _ensureLoop();
  };

  window.switchYonatanGameMode = function(mode) { window.openYonatanGameModal(mode); };

  window.startYonatanGame = function() {
    _initEnv();
    var d = _getDom();
    if (!d.canvas) return;
    _syncCanvasResolution();
    _score = 0; _combo = 1; _streak = 0; _maxCombo = 1;
    _shotsFired = 0; _shotsHit = 0; _bullseyes = 0; _bossesDefeated = 0;
    _stage = 1; _stageProgress = 0; _stageGoal = 220;
    _timeLeft = 55; _lastTickSec = 6;
    _hearts = 3; _maxHearts = 3; _wave = 1; _waveKills = 0; _waveGoal = 10; _healCooldown = 14;
    _ultCharge = 0; _focusEnergy = 100; _timeScale = 1; _hitStop = 0; _wind = 0; _novaWave = 0;
    _boss = null; _wingmen = []; _lasers = []; _enemyBolts = [];
    _upg = {}; _upgIcons = []; _pendingChoices = [];
    _arrows = []; _targets = []; _particles = []; _rings = []; _floats = []; _banners = [];
    _shake = 0; _shieldFlash = 0; _shieldHealFlash = 0; _shieldInvuln = 0;
    _bowTwang = 0; _bowRecoil = 0; _muzzleFlash = 0;
    _spawnTimer = 0.25; _dragging = false; _pointerDown = false; _hasShot = false; _hintTimer = 0;
    _paused = false; _pickingUpgrade = false;
    _cachedBest = _readBest();

    if (d.upgOverlay) d.upgOverlay.classList.add('hidden');
    if (d.overlay) d.overlay.classList.add('hidden');
    _running = true;
    _updatePauseButton();
    _updateHud(true);
    _sfx('start');

    if (_mode === 'archery') {
      _addBanner('🎯 שלב 1 — קשת יהונתן 2.0', 'מתיחה חזקה מאטה את הזמן • התקדם לשדרוגים ובוסים!', '#fbbf24');
    } else {
      _addBanner('🛡️ גל 1 — הגן על המגן 2.0', 'הדוף את הגל לשדרוג טקטי • טען ⚡ פעימת מגן!', '#818cf8');
    }
    _ensureLoop();
  };

  window.closeYonatanGameModal = function() {
    _running = false; _paused = false; _pickingUpgrade = false; _modalOpen = false;
    _dragging = false; _pointerDown = false;
    if (_rafId) { cancelAnimationFrame(_rafId); _rafId = null; }
    try { if (window._ygAudioCtx && window._ygAudioCtx.state === 'running' && window._ygAudioCtx.suspend) window._ygAudioCtx.suspend().catch(function(){}); } catch (e) {}
    var d = _getDom();
    if (d.upgOverlay) d.upgOverlay.classList.add('hidden');
    if (d.modal) d.modal.classList.add('hidden');
    if (window.M && typeof window.M.unregisterOverlay === 'function') {
      window.M.unregisterOverlay('game');
    }
  };
})();
