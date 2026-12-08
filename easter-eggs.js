/* ==========================================================================
   Relashon 187 — Brigade Fun & Secret Features Module (v18.7.0)
   1. Live Brigade 187 Game Leaderboard (Firestore `game_scores`)
   2. Secret Code "187" / 5-Tap Emblem -> Tactical Radar Mode + Morse Audio
   3. Brigade Chat Magic Words Animations ("187", "לא נסוג אחור", "שבת שלום", "מזל טוב")
   4. Night Owl Mode (23:00-04:59) + Warm Eye-Comfort Screen Filter
   Works identically on Mobile PWA & Desktop Web. Auto-hides in Ops Mode.
   ========================================================================== */
(function () {
  'use strict';

  var _lastMagicAt = 0;
  var _audioCtx = null;
  var _tapCount = 0;
  var _tapTimer = null;
  var _warmManualDay = false;

  function _isOpsMode() {
    return document.body && (document.body.classList.contains('ops-mode') || document.body.classList.contains('ops-mode-active'));
  }

  function _isMuted() {
    try { return localStorage.getItem('relashon_sound_muted') === 'true' || window._relashonSoundMuted === true; } catch (e) { return false; }
  }

  function _db() {
    try { return window.firebase && firebase.firestore ? firebase.firestore() : null; } catch (e) { return null; }
  }

  function _user() {
    try { return window.firebase && firebase.auth ? firebase.auth().currentUser : null; } catch (e) { return null; }
  }

  function _esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function _myDisplayName() {
    if (window.M && M.state && M.state.displayName) return String(M.state.displayName).trim().slice(0, 100);
    var u = _user();
    if (!u) return 'מפקד 187';
    var em = String(u.email || '').toLowerCase().trim();
    try {
      var custom = localStorage.getItem('relashon_custom_name_' + em);
      if (custom && custom.trim()) return custom.trim().slice(0, 100);
    } catch (e) {}
    return String(u.displayName || em.split('@')[0] || 'מפקד 187').trim().slice(0, 100);
  }

  function _toast(msg) {
    if (window.M && typeof M.toast === 'function') M.toast(msg);
    else if (typeof window.showToast === 'function') window.showToast(msg, 'info');
  }

  // ==================== INJECT SELF-CONTAINED CSS ====================
  function _injectStyles() {
    if (document.getElementById('relashonFxStyles')) return;
    var st = document.createElement('style');
    st.id = 'relashonFxStyles';
    st.textContent = [
      /* Warm Night Eye-Comfort Overlay */
      '#r187WarmOverlay{position:fixed;inset:0;z-index:99990;pointer-events:none;background:rgba(255,158,44,0.14);mix-blend-mode:multiply;opacity:0;transition:opacity .35s ease}',
      'html.warm-night-mode #r187WarmOverlay{opacity:1}',
      'html.dark.warm-night-mode #r187WarmOverlay{background:rgba(245,158,11,0.12);mix-blend-mode:screen}',
      '#r187WarmPill{position:fixed;bottom:82px;left:14px;z-index:99995;display:none;align-items:center;gap:8px;padding:7px 13px;border-radius:999px;background:rgba(120,53,15,0.94);color:#fef3c7;border:1px solid #fbbf24;font-size:12px;font-weight:800;box-shadow:0 6px 20px rgba(0,0,0,0.38);cursor:pointer;backdrop-filter:blur(8px)}',
      'html.warm-night-mode #r187WarmPill{display:inline-flex}',

      /* Tactical Radar 187 Mode */
      '#r187RadarHud{position:fixed;inset:0;z-index:99980;pointer-events:none;display:none;overflow:hidden}',
      'html.radar-187-mode #r187RadarHud{display:block}',
      'body.ops-mode #r187RadarHud,body.ops-mode-active #r187RadarHud,body.ops-mode #r187RadarPill,body.ops-mode-active #r187RadarPill{display:none !important}',
      '#r187RadarHud::before{content:"";position:absolute;inset:0;background:repeating-linear-gradient(0deg,rgba(16,185,129,0.045) 0px,rgba(16,185,129,0.045) 1px,transparent 1px,transparent 4px)}',
      '.r187-radar-disc{position:absolute;bottom:76px;left:16px;width:136px;height:136px;border-radius:50%;border:1.5px solid rgba(52,211,153,0.45);background:radial-gradient(circle,rgba(16,185,129,0.14) 0%,rgba(6,78,59,0.06) 65%,transparent 100%);box-shadow:0 0 24px rgba(16,185,129,0.22)}',
      '.r187-radar-disc::before{content:"";position:absolute;inset:22%;border-radius:50%;border:1px dashed rgba(52,211,153,0.35)}',
      '.r187-radar-disc::after{content:"";position:absolute;inset:0;border-radius:50%;background:conic-gradient(from 0deg,rgba(52,211,153,0.55) 0deg,rgba(52,211,153,0.02) 65deg,transparent 80deg);animation:r187Spin 3.4s linear infinite}',
      '@keyframes r187Spin{to{transform:rotate(360deg)}}',
      'html.radar-187-mode body{box-shadow:inset 0 0 0 2px rgba(52,211,153,0.45)}',
      '#r187RadarPill{position:fixed;bottom:82px;right:14px;z-index:99985;display:none;align-items:center;gap:8px;padding:7px 13px;border-radius:999px;background:rgba(6,78,59,0.92);color:#6ee7b7;border:1px solid #34d399;font-size:12px;font-weight:800;box-shadow:0 6px 20px rgba(0,0,0,0.35);cursor:pointer;backdrop-filter:blur(8px)}',
      'html.radar-187-mode #r187RadarPill{display:inline-flex}',

      /* Magic FX Layer (Chat & 187 Unlock) */
      '#r187FxLayer{position:fixed;inset:0;z-index:99988;pointer-events:none;overflow:hidden}',
      '.r187-fx-banner{position:absolute;top:16%;left:50%;transform:translateX(-50%) scale(0.85);padding:11px 20px;border-radius:999px;background:linear-gradient(135deg,#064e3b,#0f172a,#1e3a8a);color:#fef08a;border:1.5px solid #34d399;font-weight:900;font-size:15px;white-space:nowrap;box-shadow:0 12px 35px rgba(0,0,0,0.45);animation:r187BannerPop 2.2s cubic-bezier(.16,1,.3,1) forwards}',
      '@keyframes r187BannerPop{0%{opacity:0;transform:translateX(-50%) translateY(14px) scale(0.85)}16%{opacity:1;transform:translateX(-50%) translateY(0) scale(1)}82%{opacity:1;transform:translateX(-50%) translateY(-4px) scale(1)}100%{opacity:0;transform:translateX(-50%) translateY(-18px) scale(0.95)}}',
      '.r187-fx-part{position:absolute;font-size:22px;will-change:transform,opacity;animation:r187FloatUp var(--dur,1.9s) cubic-bezier(.2,.8,.2,1) forwards}',
      '@keyframes r187FloatUp{0%{opacity:0;transform:translate(0,0) scale(0.6) rotate(0deg)}15%{opacity:1}100%{opacity:0;transform:translate(var(--dx,0px),var(--dy,-240px)) scale(1.25) rotate(var(--rot,25deg))}}',

      /* Night Owl Pill */
      '.r187-owl-pill{display:inline-flex;align-items:center;gap:5px;padding:3px 10px;border-radius:999px;background:rgba(245,158,11,0.2);border:1px solid rgba(251,191,36,0.55);color:#fef3c7;font-size:11.5px;font-weight:800;cursor:pointer;transition:transform .15s}',
      'html:not(.dark) #r187DesktopOwlBtn{background:rgba(245,158,11,0.16);border-color:rgba(217,119,6,0.45);color:#92400e}',
      'html.dark #r187DesktopOwlBtn{color:#fef3c7}',
      '.r187-owl-pill:active{transform:scale(0.95)}',
      'html.warm-night-mode .r187-owl-pill{background:rgba(251,191,36,0.38);border-color:#fbbf24}',
      '@media (prefers-reduced-motion:reduce){.r187-radar-disc::after,.r187-fx-part,.r187-fx-banner{animation:none !important}}',

      /* Leaderboard Modal */
      '#r187LbModal{position:fixed;inset:0;z-index:99970;background:rgba(2,6,23,0.78);backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;padding:16px}',
      '#r187LbModal.hidden{display:none !important}',
      '.r187-lb-card{width:100%;max-width:440px;max-height:84vh;display:flex;flex-direction:column;border-radius:24px;background:#0f172a;color:#f8fafc;border:1.5px solid rgba(99,102,241,0.45);box-shadow:0 24px 60px rgba(0,0,0,0.55);overflow:hidden;direction:rtl;font-family:Rubik,Assistant,sans-serif}',
      '.r187-lb-head{padding:16px 18px;background:linear-gradient(135deg,#1e1b4b,#1e3a8a,#065f46);display:flex;align-items:center;justify-content:space-between;gap:10px}',
      '.r187-lb-tabs{display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:12px 14px 4px}',
      '.r187-lb-tab{padding:9px 10px;border-radius:12px;border:1px solid rgba(148,163,184,0.25);background:rgba(30,41,59,0.8);color:#cbd5e1;font-weight:800;font-size:13px;cursor:pointer}',
      '.r187-lb-tab.active{background:linear-gradient(135deg,#4f46e5,#2563eb);color:#fff;border-color:#818cf8}',
      '.r187-lb-body{padding:10px 14px 16px;overflow-y:auto;display:flex;flex-direction:column;gap:7px}',
      '.r187-lb-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 12px;border-radius:14px;background:rgba(30,41,59,0.75);border:1px solid rgba(148,163,184,0.16)}',
      '.r187-lb-row.me{border-color:#34d399;background:rgba(6,78,59,0.45)}',
      '.r187-lb-rank{width:28px;text-align:center;font-weight:900;font-size:16px;flex-shrink:0}',
      '.r187-lb-score{font-weight:900;font-size:16px;color:#fbbf24;font-variant-numeric:tabular-nums}'
    ].join('\n');
    document.head.appendChild(st);
  }

  function _ensureOverlays() {
    _injectStyles();
    if (!document.getElementById('r187WarmOverlay')) {
      var w = document.createElement('div');
      w.id = 'r187WarmOverlay';
      w.setAttribute('aria-hidden', 'true');
      document.body.appendChild(w);
    }
    if (!document.getElementById('r187WarmPill')) {
      var wp = document.createElement('button');
      wp.id = 'r187WarmPill';
      wp.type = 'button';
      wp.setAttribute('aria-label', 'כבה תאורה חמה (מצב צהוב)');
      wp.innerHTML = '<span>🕯️ תאורה חמה פעילה</span><span style="opacity:.85">• כבה ✕</span>';
      wp.addEventListener('click', function () {
        FX.toggleWarmNight(false);
        if (window.M && typeof M.renderCurrentView === 'function') {
          try { M.renderCurrentView(); } catch (e) {}
        }
      });
      document.body.appendChild(wp);
    }
    if (!document.getElementById('r187RadarHud')) {
      var r = document.createElement('div');
      r.id = 'r187RadarHud';
      r.setAttribute('aria-hidden', 'true');
      r.innerHTML = '<div class="r187-radar-disc"></div>';
      document.body.appendChild(r);
    }
    if (!document.getElementById('r187RadarPill')) {
      var p = document.createElement('button');
      p.id = 'r187RadarPill';
      p.type = 'button';
      p.setAttribute('aria-label', 'כבה מצב רדאר 187');
      p.innerHTML = '<span>🟢 רדאר 187 פעיל</span><span style="opacity:.8">• כבה ✕</span>';
      p.addEventListener('click', function () { FX.toggleRadarMode(false); });
      document.body.appendChild(p);
    }
    if (!document.getElementById('r187FxLayer')) {
      var l = document.createElement('div');
      l.id = 'r187FxLayer';
      l.setAttribute('aria-hidden', 'true');
      document.body.appendChild(l);
    }
  }

  // ==================== MORSE AUDIO ("187": .---- ---.. --...) ====================
  function _playMorse187() {
    if (_isMuted()) return;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!_audioCtx) _audioCtx = new AC();
      if (_audioCtx.state === 'suspended') _audioCtx.resume();
      var code = '.----   ---..   --...';
      var t = _audioCtx.currentTime + 0.05;
      var unit = 0.055;
      for (var i = 0; i < code.length; i++) {
        var ch = code[i];
        if (ch === '.' || ch === '-') {
          var dur = ch === '.' ? unit : unit * 2.6;
          var osc = _audioCtx.createOscillator();
          var g = _audioCtx.createGain();
          osc.type = 'sine';
          osc.frequency.value = 740;
          g.gain.setValueAtTime(0.001, t);
          g.gain.exponentialRampToValueAtTime(0.055, t + 0.01);
          g.gain.exponentialRampToValueAtTime(0.001, t + dur);
          osc.connect(g);
          g.connect(_audioCtx.destination);
          osc.start(t);
          osc.stop(t + dur + 0.01);
          t += dur + unit;
        } else {
          t += unit * 1.1;
        }
      }
    } catch (e) {}
  }

  // ==================== VISUAL PARTICLE / BANNER ENGINE ====================
  function _spawnFx(bannerText, emojis, count) {
    if (_isOpsMode()) return;
    _ensureOverlays();
    var layer = document.getElementById('r187FxLayer');
    if (!layer) return;

    if (bannerText) {
      var bn = document.createElement('div');
      bn.className = 'r187-fx-banner';
      bn.textContent = bannerText;
      layer.appendChild(bn);
      setTimeout(function () { if (bn.parentNode) bn.remove(); }, 2300);
    }

    var reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) return;

    var n = count || 14;
    for (var i = 0; i < n; i++) {
      var el = document.createElement('span');
      el.className = 'r187-fx-part';
      el.textContent = emojis[i % emojis.length];
      var left = 10 + Math.random() * 80;
      var top = 55 + Math.random() * 35;
      var dx = Math.round((Math.random() - 0.5) * 140) + 'px';
      var dy = Math.round(-160 - Math.random() * 200) + 'px';
      var rot = Math.round((Math.random() - 0.5) * 60) + 'deg';
      var dur = (1.4 + Math.random() * 0.9).toFixed(2) + 's';
      el.style.cssText = 'left:' + left + '%;top:' + top + '%;--dx:' + dx + ';--dy:' + dy + ';--rot:' + rot + ';--dur:' + dur;
      layer.appendChild(el);
      (function (node) { setTimeout(function () { if (node.parentNode) node.remove(); }, 2500); })(el);
    }
  }

  // ==================== PUBLIC API (window.RelashonFX) ====================
  var FX = (window.RelashonFX = {
    // 1. LIVE BRIGADE LEADERBOARD
    submitGameScore: function (mode, score) {
      var cleanScore = Math.max(0, Math.min(999999, Math.floor(Number(score) || 0)));
      if (cleanScore <= 0) return Promise.resolve(false);
      var cleanMode = mode === 'defense' ? 'defense' : 'archery';
      var db = _db(), u = _user();
      if (!db || !u || !u.email) return Promise.resolve(false);
      var em = String(u.email).toLowerCase().trim();
      var docId = cleanMode + '__' + em;
      var ref = db.collection('game_scores').doc(docId);
      return ref.get().then(function (snap) {
        var prev = snap.exists && snap.data() ? Number(snap.data().score || 0) : 0;
        if (snap.exists && cleanScore <= prev) return false;
        return ref.set({
          mode: cleanMode,
          email: em,
          displayName: _myDisplayName(),
          score: cleanScore,
          updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        }).then(function () { return true; });
      }).catch(function () { return false; });
    },

    openLeaderboardModal: function (initialMode) {
      if (_isOpsMode()) { _toast('טבלת השיאים מוסתרת במצב חמ״ל'); return; }
      _ensureOverlays();
      var curMode = initialMode === 'defense' ? 'defense' : 'archery';

      // Opportunistically sync local best scores if player already played earlier
      try {
        var la = parseInt(localStorage.getItem('relashon_hs_archery') || '0', 10) || 0;
        var ld = parseInt(localStorage.getItem('relashon_hs_defense') || '0', 10) || 0;
        if (la > 0) FX.submitGameScore('archery', la);
        if (ld > 0) FX.submitGameScore('defense', ld);
      } catch (e) {}

      var modal = document.getElementById('r187LbModal');
      if (!modal) {
        modal = document.createElement('div');
        modal.id = 'r187LbModal';
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        modal.setAttribute('aria-label', 'טבלת אלופי חטיבה 187');
        modal.addEventListener('click', function (e) { if (e.target === modal) modal.classList.add('hidden'); });
        document.body.appendChild(modal);
        document.addEventListener('keydown', function (e) {
          if (e.key === 'Escape' && !modal.classList.contains('hidden')) {
            modal.classList.add('hidden');
          }
        });
      }

      var lbRenderSeq = 0;

      function renderLb() {
        var mySeq = ++lbRenderSeq;
        modal.innerHTML =
          '<div class="r187-lb-card">' +
            '<div class="r187-lb-head">' +
              '<div><div style="font-size:16px;font-weight:900">🏆 אלופי חטיבה 187</div><div style="font-size:11.5px;color:#cbd5e1">טבלת השיאים החיה של החטיבה</div></div>' +
              '<button type="button" id="r187LbClose" aria-label="סגור טבלת שיאים" style="width:32px;height:32px;border-radius:999px;background:rgba(255,255,255,0.14);color:#fff;border:0;font-weight:900;cursor:pointer">✕</button>' +
            '</div>' +
            '<div class="r187-lb-tabs">' +
              '<button type="button" class="r187-lb-tab ' + (curMode === 'archery' ? 'active' : '') + '" data-lbm="archery">🎯 קשת יהונתן 2.0</button>' +
              '<button type="button" class="r187-lb-tab ' + (curMode === 'defense' ? 'active' : '') + '" data-lbm="defense">🛡️ הגן על המגן 2.0</button>' +
            '</div>' +
            '<div class="r187-lb-body" id="r187LbList"><div style="text-align:center;padding:24px;color:#94a3b8;font-size:13px">⏳ טוען טבלת שיאים...</div></div>' +
            '<div style="padding:10px 14px;border-top:1px solid rgba(148,163,184,0.16);display:flex;gap:8px">' +
              '<button type="button" id="r187LbPlay" style="flex:1;padding:10px;border-radius:12px;border:0;background:linear-gradient(135deg,#10b981,#059669);color:#fff;font-weight:900;font-size:13px;cursor:pointer">🎮 שחק לשבור את השיא!</button>' +
            '</div>' +
          '</div>';
        modal.classList.remove('hidden');

        modal.querySelector('#r187LbClose').onclick = function () { modal.classList.add('hidden'); };
        modal.querySelector('#r187LbPlay').onclick = function () {
          modal.classList.add('hidden');
          if (typeof window.openYonatanGameModal === 'function') window.openYonatanGameModal(curMode);
        };
        modal.querySelectorAll('[data-lbm]').forEach(function (b) {
          b.onclick = function () { curMode = b.getAttribute('data-lbm'); renderLb(); };
        });

        var db = _db(), u = _user();
        var myEm = u && u.email ? String(u.email).toLowerCase().trim() : '';
        var listEl = document.getElementById('r187LbList');
        if (!db || !u) {
          if (listEl) listEl.innerHTML = '<div style="text-align:center;padding:24px;color:#94a3b8;font-size:13px">התחבר למערכת כדי לצפות בטבלת השיאים</div>';
          return;
        }
        db.collection('game_scores').where('mode', '==', curMode).get().then(function (snap) {
          if (mySeq !== lbRenderSeq) return;
          var rows = [];
          snap.forEach(function (doc) {
            var d = doc.data() || {};
            if (typeof d.score === 'number' && d.score > 0) rows.push(d);
          });
          rows.sort(function (a, b) { return (b.score || 0) - (a.score || 0); });
          var top = rows.slice(0, 10);
          var curListEl = document.getElementById('r187LbList');
          if (!curListEl) return;
          if (!top.length) {
            curListEl.innerHTML = '<div style="text-align:center;padding:28px 12px;color:#94a3b8;font-size:13px">🎯 עדיין אין שיאים במצב זה — היה הראשון לכבוש את הפסגה!</div>';
            return;
          }
          var medals = ['🥇', '🥈', '🥉'];
          curListEl.innerHTML = top.map(function (r, idx) {
            var isMe = myEm && r.email === myEm;
            return '<div class="r187-lb-row ' + (isMe ? 'me' : '') + '">' +
              '<div style="display:flex;align-items:center;gap:10px;min-width:0">' +
                '<span class="r187-lb-rank">' + (medals[idx] || (idx + 1)) + '</span>' +
                '<div style="min-width:0"><strong style="font-size:14px;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + _esc(r.displayName || 'מפקד 187') + (isMe ? ' (אתה)' : '') + '</strong></div>' +
              '</div>' +
              '<span class="r187-lb-score">' + _esc(r.score) + '</span>' +
            '</div>';
          }).join('');
        }).catch(function () {
          if (mySeq !== lbRenderSeq) return;
          var curListEl = document.getElementById('r187LbList');
          if (curListEl) curListEl.innerHTML = '<div style="text-align:center;padding:24px;color:#f87171;font-size:13px">לא ניתן לטעון כרגע את הטבלה</div>';
        });
      }

      renderLb();
    },

    // 2. SECRET CODE 187 / TACTICAL RADAR MODE
    toggleRadarMode: function (forceState) {
      if (_isOpsMode()) return false;
      _ensureOverlays();
      var on = typeof forceState === 'boolean' ? forceState : !document.documentElement.classList.contains('radar-187-mode');
      document.documentElement.classList.toggle('radar-187-mode', on);
      try { localStorage.setItem('relashon_radar_187', on ? '1' : '0'); } catch (e) {}
      if (on) {
        _playMorse187();
        _spawnFx('🛡️ קוד 187 הופעל • לֹא נָשׂוֹג אָחוֹר!', ['🛡️', '⚡', '🟢', '✨', '🎯'], 18);
        _toast('🟢 מצב רדאר טקטי 187 הופעל!');
      } else {
        _toast('מצב רדאר 187 כובה');
      }
      return on;
    },

    // 3. CHAT MAGIC WORDS ANIMATIONS
    triggerChatMagic: function (text) {
      if (_isOpsMode() || !text) return;
      var now = Date.now();
      if (now - _lastMagicAt < 2500) return;
      var s = String(text);
      if (/187|לא\s*נ[שס]וג\s*אחור/.test(s)) {
        _lastMagicAt = now;
        _spawnFx('🛡️ חטיבת יהונתן 187 • לֹא נָשׂוֹג אָחוֹר!', ['🛡️', '⚔️', '✨', '⭐', '🔥'], 16);
      } else if (/שבת\s*שלום/.test(s)) {
        _lastMagicAt = now;
        _spawnFx('🕯️ שבת שלום ומבורכת לחטיבת יהונתן 187', ['🕯️', '✨', '🍷', '🌟', '🤍'], 14);
      } else if (/מזל\s*טוב/.test(s)) {
        _lastMagicAt = now;
        _spawnFx('🎉 מזל טוב!! 🎂', ['🎉', '🎈', '🎂', '✨', '🎊'], 16);
      }
    },

    // 4. NIGHT OWL MODE (23:00-04:59) + WARM EYE-COMFORT FILTER
    getIsraelHour: function () {
      try {
        var h = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', hour: '2-digit', hourCycle: 'h23' }).format(new Date());
        return parseInt(h, 10);
      } catch (e) { return new Date().getHours(); }
    },

    isNightOwlHour: function () {
      var h = FX.getIsraelHour();
      return h >= 23 || h < 5;
    },

    getNightOwlGreeting: function (firstName) {
      var nm = firstName || 'מפקד';
      var lines = [
        'עוד ער בלשכה, ' + nm + '? 🦉 מגיע לך קפה',
        'תורנות לילה ב-187, ' + nm + ' 🦉☕',
        'שקט בלילה, חמ״ל עובד — ' + nm + ' 🦉'
      ];
      var idx = Math.floor(Date.now() / 600000) % lines.length;
      return lines[idx];
    },

    isWarmNightOn: function () {
      return document.documentElement.classList.contains('warm-night-mode');
    },

    toggleWarmNight: function (force, opts) {
      _ensureOverlays();
      var on = typeof force === 'boolean' ? force : !document.documentElement.classList.contains('warm-night-mode');
      document.documentElement.classList.toggle('warm-night-mode', on);
      _warmManualDay = on && !FX.isNightOwlHour();
      try {
        if (on) localStorage.setItem('relashon_warm_night', '1');
        else localStorage.removeItem('relashon_warm_night');
      } catch (e) {}
      _syncWarmUi();
      if (!(opts && opts.silent)) {
        _toast(on ? '🕯️ תאורה חמה לעיניים הופעלה (ניתן לכבות בכל רגע מהכפתור למטה)' : '☀️ תאורה חמה כובתה — צבעי האתר חזרו לרגיל');
      }
      return on;
    }
  });

  function _syncWarmUi() {
    var on = FX.isWarmNightOn();
    var ob = document.getElementById('r187DesktopOwlBtn');
    if (ob) {
      if (!on && !FX.isNightOwlHour()) {
        ob.remove();
      } else {
        ob.textContent = on ? '🕯️ תאורה חמה פעילה • כבה ✕' : '🦉 ינשוף לילה • תאורה חמה';
      }
    }
    var cb = document.getElementById('mPaWarm');
    if (cb) cb.checked = on;
  }

  function _autoResetWarmIfDaytime() {
    if (!FX.isNightOwlHour() && !_warmManualDay) {
      var hadStorage = false;
      try { hadStorage = localStorage.getItem('relashon_warm_night') === '1'; } catch (e) {}
      if (FX.isWarmNightOn() || hadStorage) {
        document.documentElement.classList.remove('warm-night-mode');
        try { localStorage.removeItem('relashon_warm_night'); } catch (e) {}
        _syncWarmUi();
      }
    }
  }

  // ==================== AUTO-WIRING (5-TAP EMBLEM, DESKTOP CHAT, NIGHT OWL) ====================
  function _bootstrapFx() {
    _ensureOverlays();
    try {
      if (localStorage.getItem('relashon_warm_night') === '1') {
        if (FX.isNightOwlHour()) {
          document.documentElement.classList.add('warm-night-mode');
        } else {
          document.documentElement.classList.remove('warm-night-mode');
          localStorage.removeItem('relashon_warm_night');
        }
      }
      if (localStorage.getItem('relashon_radar_187') === '1' && !_isOpsMode()) document.documentElement.classList.add('radar-187-mode');
    } catch (e) {}

    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') _autoResetWarmIfDaytime();
    });
    setInterval(_autoResetWarmIfDaytime, 5 * 60 * 1000);

    // 5-tap secret emblem detector (works on both Mobile & Desktop!)
    document.addEventListener('click', function (ev) {
      var t = ev.target;
      if (!t || !t.closest) return;
      var isEmblem = t.closest('#mHeaderBrand') ||
                     t.closest('[onclick*="openEmblemModal"]') ||
                     (t.tagName === 'IMG' && String(t.getAttribute('src') || '').indexOf('icon-192') !== -1);
      if (!isEmblem) return;
      _tapCount++;
      clearTimeout(_tapTimer);
      _tapTimer = setTimeout(function () { _tapCount = 0; }, 2200);
      if (_tapCount >= 5) {
        _tapCount = 0;
        clearTimeout(_tapTimer);
        FX.toggleRadarMode();
      }
    }, true);

    // Inject "🏆 שיאי 187" button inside Yonatan Game overlay (Mobile + Desktop, including lazy-loaded modal after 30s)
    function _ensureGameLbBtn() {
      var startBtn = document.getElementById('ygStartBtn');
      if (startBtn && startBtn.parentElement && !document.getElementById('r187GameLbBtn')) {
        var btn = document.createElement('button');
        btn.id = 'r187GameLbBtn';
        btn.type = 'button';
        btn.className = 'm-btn m-btn-soft m-btn-full';
        btn.style.cssText = 'margin-top:8px;padding:9px 14px;border-radius:12px;background:rgba(251,191,36,0.16);border:1px solid rgba(251,191,36,0.55);color:#fde68a;font-weight:900;font-size:13px;cursor:pointer;width:100%';
        btn.textContent = '🏆 טבלת אלופי חטיבה 187';
        btn.onclick = function () { FX.openLeaderboardModal(); };
        startBtn.parentElement.appendChild(btn);
        return true;
      }
      return !!document.getElementById('r187GameLbBtn');
    }

    function _hookGameModalOpen() {
      if (typeof window.openYonatanGameModal === 'function' && !window.openYonatanGameModal.__r187LbWrapped) {
        var origOpen = window.openYonatanGameModal;
        var wrapped = function () {
          var res = origOpen.apply(this, arguments);
          _ensureGameLbBtn();
          setTimeout(_ensureGameLbBtn, 250);
          setTimeout(_ensureGameLbBtn, 900);
          return res;
        };
        wrapped.__r187LbWrapped = true;
        window.openYonatanGameModal = wrapped;
      }
    }

    _ensureGameLbBtn();
    _hookGameModalOpen();
    var lbInjectTimer = setInterval(function () {
      _hookGameModalOpen();
      if (_ensureGameLbBtn()) clearInterval(lbInjectTimer);
    }, 1000);
    setTimeout(function () { clearInterval(lbInjectTimer); }, 15000);

    // Desktop Night Owl pill + Desktop Chat Magic hook
    setTimeout(function () {
      _hookGameModalOpen();
      // Hook desktop sendBrigadeChatMessage if present
      if (typeof window.sendBrigadeChatMessage === 'function' && !window.__r187ChatHooked) {
        window.__r187ChatHooked = true;
        var origSend = window.sendBrigadeChatMessage;
        window.sendBrigadeChatMessage = function (ev) {
          try {
            var inp = document.getElementById('chatMessageInput');
            if (inp && inp.value) FX.triggerChatMagic(inp.value);
          } catch (e) {}
          return origSend.apply(this, arguments);
        };
      }

      // Desktop Night Owl indicator next to greeting after 23:00 (or whenever warm mode is active)
      if (FX.isNightOwlHour() || FX.isWarmNightOn()) {
        var gr = document.getElementById('headerTypewriterGreeting');
        if (gr && gr.parentElement && !document.getElementById('r187DesktopOwlBtn')) {
          var ob = document.createElement('button');
          ob.id = 'r187DesktopOwlBtn';
          ob.type = 'button';
          ob.className = 'r187-owl-pill';
          ob.textContent = FX.isWarmNightOn() ? '🕯️ תאורה חמה פעילה • כבה ✕' : '🦉 ינשוף לילה • תאורה חמה';
          ob.title = 'לחץ להפעלת/כיבוי תאורה חמה לעיניים בלילה';
          ob.onclick = function () { FX.toggleWarmNight(); };
          gr.parentElement.insertBefore(ob, gr.nextSibling);
        }
      }
    }, 1200);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', _bootstrapFx);
  else _bootstrapFx();
})();
