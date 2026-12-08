/* ==========================================================================
   Relashon 187 — Mobile Core Engine (v17.0.0)
   Auth, Firestore real-time listeners, Apps Script sync, DST/Israel helpers,
   RSVP + Daily Task auto-purge, Notifications, Sheet/Drawer/History router.
   ========================================================================== */

(function () {
  'use strict';

  const APP_VERSION = '18.10.1';
  const CACHE_TTL_MS = 8 * 60 * 60 * 1000;
  const FCM_VAPID_KEY = 'BCidUjVH1FYcbgNWykvLZtHilnCeLJnYDyZYEEqoDRCnsW3_wGkT2FsLwpYRZXzQnbx8oYofM2gfPbcplMHPUYY';
  const FIREBASE_CONFIG = {
    apiKey: 'AIzaSyAJXZeDUJH4rmfzK4aWBa_TqPjwVrik36g',
    authDomain: 'relashon-187.firebaseapp.com',
    projectId: 'relashon-187',
    storageBucket: 'relashon-187.firebasestorage.app',
    messagingSenderId: '114510775755',
    appId: '1:114510775755:web:ab59ee7fdec76a3ab8a24e',
    measurementId: 'G-NLX084F3MY'
  };

  if (!firebase.apps.length) firebase.initializeApp(FIREBASE_CONFIG);
  const auth = firebase.auth();
  const db = firebase.firestore();
  try { db.settings({ experimentalAutoDetectLongPolling: true, merge: true }); } catch (e) {}

  const M = (window.M = {
    version: APP_VERSION,
    auth,
    db,
    unsubs: [],
    intervals: [],
    swReg: null,
    swWaiting: null,
    toastTimer: null,
    alertTimer: null,
    alertAction: null,
    syncing: false,
    renderers: {},
    state: {
      user: null,
      email: '',
      displayName: '',
      role: null, // 'admin' | 'viewer'
      isSuperAdmin: false,
      isDelegatedAdmin: false,
      myAdminRequestStatus: '',
      myProfile: {},
      profiles: {},
      cloudUrl: '',
      viewerSyncUrl: '',
      calendarId: '',
      operationalMode: false,
      contacts: [],
      events: [],
      rsvpOverrides: {},
      tasks: [],
      openSchedules: [],
      customTemplates: [],
      rsvpChangeRequests: [],
      siteIdeas: [],
      accessRequests: [],
      chatUnreadCount: 0,
      lastSyncedAt: '',
      // UI navigation & view state
      activeTab: 'overview',
      calView: 'day', // 'day' | 'week' | 'month' | 'agenda' | 'embed'
      calDate: '',
      calCat: 'all',
      calPerson: '',
      calSearch: '',
      showPast: false,
      rsvpMode: 'meetings', // 'meetings' | 'officers'
      rsvpEventId: '',
      rsvpStatusFilter: 'all',
      rsvpSearch: '',
      rsvpOfficerSearch: '',
      pbFilter: 'all',
      pbSearch: '',
      taskView: 'list', // 'list' | 'kanban'
      taskFilter: 'pending',
      taskAssignee: 'all',
      taskSearch: '',
      taskKanbanCol: 'urgent',
      tplCategory: 'all',
      tplSearch: ''
    }
  });

  // ==================== SAFE ESCAPING & FORMATTING ====================
  M.esc = function (v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  };

  M.safeUrl = function (url) {
    if (!url) return '';
    const s = String(url).trim();
    if (/^https?:\/\//i.test(s)) return s;
    return '';
  };

  M.isTrustedAppsScriptUrl = function (url) {
    if (typeof url !== 'string') return false;
    const s = url.trim();
    return /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{20,120}\/exec$/.test(s);
  };

  M.safeAvatarUrl = function (u) {
    if (typeof u !== 'string') return '';
    const s = u.trim();
    if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(s)) return s;
    if (/^https:\/\/([a-z0-9-]+\.)?googleusercontent\.com\/[^"'<>\s]+$/i.test(s)) return s;
    if (/^https:\/\/firebasestorage\.googleapis\.com\/[^"'<>\s]+$/i.test(s)) return s;
    return '';
  };

  M.isBrigadeCalendarEmail = function (em) {
    const low = M.normEmail(em);
    if (!low) return false;
    const cid = M.normEmail(M.state.calendarId);
    if (cid && low === cid) return true;
    return low.endsWith('@group.calendar.google.com');
  };

  M.normEmail = function (e) {
    return String(e || '').trim().toLowerCase();
  };

  M.normPhone = function (p) {
    return String(p || '').replace(/[^0-9+]/g, '');
  };

  M.waUrl = function (phone, text) {
    let digits = String(phone || '').replace(/[^0-9]/g, '');
    if (digits.startsWith('0')) digits = '972' + digits.slice(1);
    else if (digits && !digits.startsWith('972') && digits.length === 9) digits = '972' + digits;
    const msg = text ? '?text=' + encodeURIComponent(text) : '';
    if (!digits) return 'https://wa.me/' + msg;
    return 'https://wa.me/' + digits + msg;
  };

  M.copyText = async function (text, okMsg) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      M.toast(okMsg || 'הועתק ללוח ✓');
      return true;
    } catch (e) {
      M.toast('לא ניתן להעתיק אוטומטית');
      return false;
    }
  };

  // ==================== ISRAEL TIMEZONE & DST HELPERS (MEMOIZED INTL) ====================
  let FMT_DATE_IL = null, FMT_CLOCK_IL = null, FMT_HEB_CAL = null, FMT_HMS_IL = null, FMT_OFF_IL = null;
  try {
    FMT_DATE_IL = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit' });
    FMT_CLOCK_IL = new Intl.DateTimeFormat('he-IL', { timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    FMT_HEB_CAL = new Intl.DateTimeFormat('he-IL-u-ca-hebrew', { day: 'numeric', month: 'long', year: 'numeric' });
    FMT_HMS_IL = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
    FMT_OFF_IL = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jerusalem', timeZoneName: 'shortOffset' });
  } catch (e) {}

  function formatDatePartsIl(dateObj) {
    if (FMT_DATE_IL) {
      const parts = FMT_DATE_IL.formatToParts(dateObj);
      return `${parts.find(p => p.type === 'year').value}-${parts.find(p => p.type === 'month').value}-${parts.find(p => p.type === 'day').value}`;
    }
    return `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, '0')}-${String(dateObj.getDate()).padStart(2, '0')}`;
  }

  M.getTodayIsoIl = function () {
    return formatDatePartsIl(new Date());
  };

  M.getNowClockIl = function () {
    try {
      if (FMT_CLOCK_IL) return FMT_CLOCK_IL.format(new Date());
    } catch (e) {}
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };

  M.getIsraelOffsetForDate = function (dateStr) {
    try {
      const base = dateStr ? new Date(dateStr + 'T12:00:00Z') : new Date();
      const parts = (FMT_OFF_IL || new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jerusalem', timeZoneName: 'shortOffset' })).formatToParts(base);
      const tz = (parts.find(p => p.type === 'timeZoneName') || {}).value || 'GMT+2';
      const m = tz.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/);
      if (m) return `${m[1]}${String(m[2]).padStart(2, '0')}:${m[3] || '00'}`;
    } catch (e) {}
    return '+02:00';
  };

  M.formatIsoClockIl = function (iso) {
    if (!iso || String(iso).length <= 10) return 'כל היום';
    try {
      const d = new Date(iso);
      if (isNaN(d.getTime())) return '';
      if (FMT_CLOCK_IL) return FMT_CLOCK_IL.format(d);
    } catch (e) {}
    return String(iso).slice(11, 16);
  };

  M.getEventDateIso = function (ev) {
    if (!ev || !ev.start) return '';
    const s = String(ev.start);
    if (s.length === 10) return s;
    if (ev._cachedDateIso && ev._cachedDateSrc === s) return ev._cachedDateIso;
    let out = s.slice(0, 10);
    try {
      const d = new Date(s);
      if (!isNaN(d.getTime())) out = formatDatePartsIl(d);
    } catch (e) {}
    ev._cachedDateSrc = s;
    ev._cachedDateIso = out;
    return out;
  };

  M.addDaysIso = function (iso, days) {
    const [y, m, d] = String(iso || M.getTodayIsoIl()).split('-').map(Number);
    const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + days, 12, 0, 0));
    return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
  };

  M.getDayOfWeekIso = function (iso) {
    const [y, m, d] = String(iso).split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d, 12, 0, 0)).getUTCDay(); // 0=Sun..6=Sat
  };

  M.getWeekStartIso = function (iso) {
    const dow = M.getDayOfWeekIso(iso);
    return M.addDaysIso(iso, -dow);
  };

  const HE_DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
  const HE_DAYS_SHORT = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];
  const HE_MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
  M.HE_DAYS = HE_DAYS;
  M.HE_DAYS_SHORT = HE_DAYS_SHORT;
  M.HE_MONTHS = HE_MONTHS;

  M.formatHeDate = function (iso) {
    if (!iso) return '';
    const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number);
    if (!y || !m || !d) return iso;
    const dow = M.getDayOfWeekIso(`${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
    return `יום ${HE_DAYS[dow]}, ${d} ב${HE_MONTHS[m - 1]} ${y}`;
  };

  M.formatHeShort = function (iso) {
    if (!iso) return '';
    const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number);
    if (!y || !m || !d) return iso;
    const dow = M.getDayOfWeekIso(`${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
    return `${HE_DAYS_SHORT[dow]} ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`;
  };

  const _hebDateCache = {};
  M.getHebrewCalendarDate = function (iso) {
    const key = String(iso || M.getTodayIsoIl()).slice(0, 10);
    if (_hebDateCache[key]) return _hebDateCache[key];
    try {
      const [y, m, d] = key.split('-').map(Number);
      const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
      const out = (FMT_HEB_CAL || new Intl.DateTimeFormat('he-IL-u-ca-hebrew', { day: 'numeric', month: 'long', year: 'numeric' })).format(dt);
      _hebDateCache[key] = out;
      return out;
    } catch (e) {
      return '';
    }
  };

  // ==================== TOAST, ALERT, CONFIRM SHEET & SOUND ====================
  M.toast = function (msg, ms) {
    const el = document.getElementById('mToast');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(M.toastTimer);
    M.toastTimer = setTimeout(() => el.classList.add('hidden'), ms || 2400);
  };

  M.confirmSheet = function (title, msg, confirmLabel, isDanger) {
    return new Promise(resolve => {
      let settled = false;
      const done = val => {
        if (settled) return;
        settled = true;
        M.closeSheet();
        resolve(val);
      };
      M.openSheet({
        title: title || 'אישור פעולה',
        html: `<p style="margin:0;font-size:15px;line-height:1.5">${M.esc(msg || '')}</p>`,
        footerHtml: `<button type="button" class="m-btn m-btn-soft" id="mConfNo">ביטול</button><button type="button" class="m-btn ${isDanger !== false ? 'm-btn-danger' : 'm-btn-primary'}" id="mConfYes">${M.esc(confirmLabel || 'אשר')}</button>`,
        onMount(body, foot) {
          foot.querySelector('#mConfNo').addEventListener('click', () => done(false));
          foot.querySelector('#mConfYes').addEventListener('click', () => done(true));
        },
        onClose() { if (!settled) { settled = true; resolve(false); } }
      });
    });
  };

  M._audioCtx = null;
  M.playChime = function () {
    if (localStorage.getItem('relashon_sound_muted') === 'true') return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!M._audioCtx) M._audioCtx = new Ctx();
      if (M._audioCtx.state === 'suspended') M._audioCtx.resume().catch(() => {});
      const ctx = M._audioCtx;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(784, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(1046, ctx.currentTime + 0.14);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.25);
    } catch (e) {}
  };

  M._lastAlertAt = 0;
  M.showLiveAlert = function (title, msg, onClick) {
    M._lastAlertAt = Date.now();
    const box = document.getElementById('mLiveAlert');
    const tEl = document.getElementById('mLiveAlertTitle');
    const mEl = document.getElementById('mLiveAlertMsg');
    if (!box) return;
    tEl.textContent = title || 'התראה';
    mEl.textContent = msg || '';
    M.alertAction = typeof onClick === 'function' ? onClick : null;
    box.classList.remove('hidden');
    M.playChime();
    clearTimeout(M.alertTimer);
    M.alertTimer = setTimeout(() => box.classList.add('hidden'), 5500);
  };

  M.sendOsNotification = async function (title, body, opts) {
    const o = opts || {};
    if (!('Notification' in window)) return { ok: false, error: 'הדפדפן אינו תומך ב-Notification API (באייפון חובה להוסיף קודם למסך הבית)' };
    if (Notification.permission !== 'granted') return { ok: false, error: 'הרשאת ההתראות אינה מאושרת (' + Notification.permission + ')' };
    const iconUrl = new URL('./icon-192.png', location.href).href;
    const delayMs = Number(o.delayMs) || 0;

    // 1. Prefer active Service Worker (works on Android Chrome & iOS 16.4+ Standalone PWA)
    try {
      if ('serviceWorker' in navigator) {
        let reg = M.swReg || await navigator.serviceWorker.getRegistration();
        if (!reg) reg = await navigator.serviceWorker.register('./sw.js?v=' + APP_VERSION);
        const readyReg = await Promise.race([
          navigator.serviceWorker.ready,
          new Promise(r => setTimeout(() => r(reg), 2500))
        ]) || reg;
        M.swReg = readyReg;

        if (delayMs > 0 && readyReg && readyReg.active) {
          readyReg.active.postMessage({
            type: 'SHOW_NOTIFICATION',
            title: title || 'רל״שון 187',
            body: body || '',
            url: './mobile.html',
            tag: o.tag || ('relashon-' + Date.now()),
            delayMs
          });
          return { ok: true, via: 'sw-delayed' };
        }

        if (readyReg && typeof readyReg.showNotification === 'function') {
          try {
            await readyReg.showNotification(title || 'רל״שון 187', {
              body: body || '',
              icon: iconUrl,
              badge: iconUrl,
              dir: 'rtl',
              lang: 'he',
              tag: o.tag || ('relashon-' + Date.now())
            });
            return { ok: true, via: 'sw' };
          } catch (iosErr) {
            await readyReg.showNotification(title || 'רל״שון 187', { body: body || '', icon: iconUrl });
            return { ok: true, via: 'sw-min' };
          }
        }
      }
    } catch (swErr) {
      console.warn('SW showNotification failed:', swErr);
    }

    // 2. Fallback to window Notification API (non-SW browsers)
    try {
      const fire = () => new Notification(title || 'רל״שון 187', { body: body || '', icon: iconUrl, dir: 'rtl' });
      if (delayMs > 0) setTimeout(fire, delayMs);
      else fire();
      return { ok: true, via: 'window' };
    } catch (winErr) {
      return { ok: false, error: (winErr && winErr.message) || 'שגיאה בהצגת התראת מערכת' };
    }
  };

  M.getDeviceId = function () {
    let id = '';
    try { id = localStorage.getItem('relashon_device_id') || ''; } catch (e) {}
    if (!/^[a-zA-Z0-9_-]{8,36}$/.test(id)) {
      id = 'dev_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
      try { localStorage.setItem('relashon_device_id', id); } catch (e) {}
    }
    return id;
  };

  M.registerFcmToken = async function (silent) {
    if (!M.state.email || !M.state.role) return { ok: false, error: 'לא מחובר' };
    if (!('Notification' in window) || Notification.permission !== 'granted') {
      return { ok: false, error: 'הרשאת התראות אינה מאושרת' };
    }
    if (!firebase.messaging) return { ok: false, error: 'Firebase Messaging SDK לא נטען' };
    try {
      const supported = firebase.messaging.isSupported ? await firebase.messaging.isSupported() : true;
      if (!supported) return { ok: false, error: 'הדפדפן אינו תומך ב-Web Push (באייפון יש לפתוח מהאייקון במסך הבית)' };

      let reg = M.swReg || await navigator.serviceWorker.getRegistration();
      if (!reg) reg = await navigator.serviceWorker.register('./sw.js?v=' + APP_VERSION);
      const readyReg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise(r => setTimeout(() => r(reg), 2500))
      ]) || reg;
      M.swReg = readyReg;

      const messaging = firebase.messaging();
      const fcmToken = await messaging.getToken({
        vapidKey: FCM_VAPID_KEY,
        serviceWorkerRegistration: M.swReg
      });
      if (!fcmToken || fcmToken.length < 20) return { ok: false, error: 'לא התקבל טוקן Push מהמכשיר' };

      const isIos = /iPhone|iPad|iPod/i.test(navigator.userAgent);
      const isAndroid = /Android/i.test(navigator.userAgent);
      const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
      const platform = isIos ? (isStandalone ? 'ios-pwa' : 'ios-web') : isAndroid ? (isStandalone ? 'android-pwa' : 'android-web') : 'web';

      const docId = `${M.state.email}__${M.getDeviceId()}`;
      await db.collection('push_tokens').doc(docId).set({
        token: fcmToken,
        email: M.state.email,
        role: M.state.role === 'admin' ? 'admin' : 'viewer',
        platform,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      });

      M.state.fcmToken = fcmToken;
      try { localStorage.setItem('relashon_fcm_registered', '1'); } catch (e) {}
      if (typeof M.updateNotifBellDot === 'function') M.updateNotifBellDot();

      // Listen for foreground FCM messages once (skip if Firestore already displayed an alert in last 3s)
      if (!M._fcmOnMessageBound) {
        M._fcmOnMessageBound = true;
        messaging.onMessage(payload => {
          if (Date.now() - (M._lastAlertAt || 0) < 3000) return;
          const n = (payload && payload.notification) || (payload && payload.data) || {};
          const linkUrl = (payload && payload.data && payload.data.url) || (payload && payload.fcmOptions && payload.fcmOptions.link) || '';
          if (n.title) M.showLiveAlert(n.title, n.body || '', linkUrl ? () => M.handleDeepLinkUrl(linkUrl) : null);
        });
      }
      if (!silent) M.toast('☁️ המכשיר נרשם להתראות Push ברקע ✓');
      return { ok: true, token: fcmToken };
    } catch (e) {
      console.warn('registerFcmToken failed:', e);
      return { ok: false, error: (e && e.message) || 'שגיאה ברישום טוקן Push' };
    }
  };

  M.getPushBackendUrl = function () {
    const cand = M.state.role === 'admin'
      ? (M.state.cloudUrl || localStorage.getItem('relashon_cloud_url') || '')
      : (M.state.viewerSyncUrl || M.state.cloudUrl || '');
    return M.isTrustedAppsScriptUrl(cand) ? cand.trim() : '';
  };

  M.sendCloudPush = async function (payload) {
    try {
      const url = M.getPushBackendUrl();
      if (!M.isTrustedAppsScriptUrl(url) || !auth.currentUser) return { status: 'error', error: 'שרת Push לא מחובר' };
      const idToken = await M.getIdToken();
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(Object.assign({ action: 'send_push', idToken }, payload || {}))
      });
      return await res.json();
    } catch (e) {
      return { status: 'error', error: 'שגיאת רשת' };
    }
  };

  M.checkFcmServerStatus = async function () {
    try {
      const url = M.getPushBackendUrl();
      if (!M.isTrustedAppsScriptUrl(url) || !auth.currentUser) return { configured: false };
      const idToken = await M.getIdToken();
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'fcm_status', idToken })
      });
      return await res.json();
    } catch (e) {
      return { configured: false };
    }
  };

  // Admin-only: fetch all site-registered users & their live Push device counts from Firestore
  M.fetchRegisteredPushUsers = async function () {
    if (M.state.role !== 'admin') return [];
    const byEmail = new Map();
    const ensure = (rawEmail) => {
      const em = M.normEmail(rawEmail);
      if (!em || !em.includes('@')) return null;
      let u = byEmail.get(em);
      if (!u) {
        const c = M.findContactForAttendee({ email: em });
        const prof = M.state.profiles[em] || {};
        u = {
          email: em,
          name: (c ? M.contactFullName(c) : '') || prof.displayName || em.split('@')[0],
          role: (c && c.role) || (em === M.state.email ? 'רל״ש (מנהל)' : ''),
          devices: 0,
          platforms: [],
          isAdmin: em === M.state.email
        };
        byEmail.set(em, u);
      }
      return u;
    };

    // 1. Admin self + approved viewers + user profiles
    ensure(M.state.email);
    (M.state.accessRequests || []).forEach(r => {
      if (r && r.status === 'approved' && r.email) {
        const u = ensure(r.email);
        if (u && r.displayName && u.name === u.email.split('@')[0]) u.name = r.displayName;
      }
    });
    Object.keys(M.state.profiles || {}).forEach(em => ensure(em));

    // 2. Live push_tokens collection (exact devices with Push enabled)
    try {
      const snap = await db.collection('push_tokens').get();
      snap.forEach(doc => {
        const d = doc.data() || {};
        const u = ensure(d.email);
        if (u && d.token) {
          u.devices++;
          if (d.platform && !u.platforms.includes(d.platform)) u.platforms.push(d.platform);
        }
      });
    } catch (e) {
      console.warn('fetchRegisteredPushUsers push_tokens read failed:', e);
    }

    const list = Array.from(byEmail.values()).sort((a, b) => {
      if (b.devices !== a.devices) return b.devices - a.devices;
      return a.name.localeCompare(b.name, 'he');
    });
    M.state.pushDevicesByEmail = {};
    list.forEach(u => { M.state.pushDevicesByEmail[u.email] = u.devices; });
    return list;
  };

  M.triggerNotification = async function (title, body, onClick, opts) {
    const enabled = localStorage.getItem('relashon_notif_enabled') !== 'false';
    if (!enabled) return;
    if (localStorage.getItem('relashon_notif_vibrate') !== 'false' && navigator.vibrate) {
      try { navigator.vibrate([120, 60, 120]); } catch (e) {}
    }
    if (document.visibilityState === 'visible') {
      M.showLiveAlert(title, body, onClick);
      // Also push OS notification on mobile if user granted permission and enabled OS-in-foreground
      const osWhenOpen = localStorage.getItem('relashon_notif_os_open') !== 'false';
      if ((opts && opts.forceOs) || osWhenOpen) {
        await M.sendOsNotification(title, body, opts);
      }
      return;
    }
    await M.sendOsNotification(title, body, opts);
  };

  // ==================== CONTACTS, REDACTION & RSVP HELPERS ====================
  M.normalizeContact = function (c) {
    if (!c) return null;
    const forums = { reduced: false, expanded: false, ramat: false, num1: false };
    if (c.forums && typeof c.forums === 'object' && !Array.isArray(c.forums)) {
      forums.reduced = !!c.forums.reduced;
      forums.expanded = !!c.forums.expanded;
      forums.ramat = !!c.forums.ramat;
      forums.num1 = !!c.forums.num1;
    } else if (Array.isArray(c.forums)) {
      const joined = c.forums.join(' ');
      forums.reduced = joined.includes('מצומצם') || !!c.forumReduced;
      forums.expanded = joined.includes('מורחב') || !!c.forumExpanded;
      forums.ramat = joined.includes('רמ״ט') || joined.includes('רמט') || !!c.forumRamat;
      forums.num1 = joined.includes('מספרי 1') || joined.includes('מספר 1') || !!c.forumNum1;
    } else {
      forums.reduced = !!c.forumReduced;
      forums.expanded = !!c.forumExpanded;
      forums.ramat = !!c.forumRamat;
      forums.num1 = !!c.forumNum1;
    }
    let firstName = String(c.firstName || '').trim();
    let lastName = String(c.lastName || '').trim();
    if (!firstName && !lastName && c.name) {
      const pts = String(c.name).trim().split(/\s+/);
      firstName = pts[0] || '';
      lastName = pts.slice(1).join(' ');
    }
    const role = String(c.role || '').trim();
    let category = c.category || '';
    if (!category) {
      const sec = String(c.section || '') + ' ' + role;
      if (/מח״ט|מח"ט|סמח״ט|סמח"ט|רמ״ט|רמ"ט|מפקד החטיבה/.test(sec) && !/רל״ש|עוזר/.test(sec)) category = 'command';
      else if (/גדוד|מג״ד|מג"ד|סמג״ד|פלס״ר|יחמ״ם|גדס״ר|1873|71|72|73|74|75/.test(sec)) category = 'battalions';
      else category = 'hq';
    }
    return {
      role,
      firstName,
      lastName,
      phone: String(c.phone || c.whatsapp || '').trim(),
      email: String(c.email || '').trim(),
      workEmail: String(c.workEmail || '').trim(),
      assistant: String(c.assistant || '').trim(),
      assistantPhone: String(c.assistantPhone || '').trim(),
      category,
      forums,
      redacted: !!c.redacted || !!c.redactedForViewer
    };
  };

  M.contactFullName = function (c) {
    if (!c) return '';
    return `${c.firstName || ''} ${c.lastName || ''}`.trim() || c.role || '';
  };

  M.isSeniorContact = function (c) {
    if (!c) return false;
    const role = String(c.role || '').replace(/["׳']/g, '״');
    if (/רל״ש|ראש לשכה|עוזר רמ״ט|עוזרת|ע׳ רמ״ט/.test(role)) return false;
    if (c.category === 'command') return true;
    return /(^|\s)(מח״ט|סמח״ט|רמ״ט)(\s|$)|מפקד החטיבה|סגן מפקד|ראש המטה/.test(role);
  };

  M.redactContactForViewer = function (c) {
    if (!M.isSeniorContact(c)) return c;
    return Object.assign({}, c, {
      phone: '',
      whatsapp: '',
      email: '',
      workEmail: '',
      assistant: '',
      assistantPhone: '',
      redacted: true
    });
  };

  M.scrubSeniorTextForViewer = function (raw, seniorEmails, seniorPhones) {
    let out = String(raw || '');
    if (!out) return '';
    if (seniorEmails && seniorEmails.size) {
      seniorEmails.forEach(em => {
        if (!em) return;
        const escRe = em.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        out = out.replace(new RegExp(escRe, 'gi'), '[מוסתר]');
      });
    }
    if (seniorPhones && seniorPhones.size) {
      seniorPhones.forEach(digits => {
        if (!digits || digits.length < 7) return;
        const tail = digits.startsWith('972') ? digits.slice(3) : (digits.startsWith('0') ? digits.slice(1) : digits);
        if (tail.length < 7) return;
        const pattern = '(?:\\+?972|0)?[\\s\\-]*' + tail.split('').join('[\\s\\-]*');
        out = out.replace(new RegExp(pattern, 'g'), '[מוסתר]');
      });
    }
    return out;
  };

  M.buildPublicViewerMirror = function () {
    const s = M.state;
    const seniorEmails = new Set();
    const seniorPhones = new Set();
    s.contacts.forEach(c => {
      if (M.isSeniorContact(c)) {
        if (c.email) seniorEmails.add(M.normEmail(c.email));
        if (c.workEmail) seniorEmails.add(M.normEmail(c.workEmail));
        [c.phone, c.whatsapp, c.assistantPhone].forEach(p => {
          const d = String(p || '').replace(/[^0-9]/g, '');
          if (d.length >= 7) seniorPhones.add(d);
        });
      }
    });
    const overrides = s.rsvpOverrides || {};
    const pubOverrides = {};
    Object.keys(overrides).forEach(k => {
      const kLow = String(k || '').toLowerCase();
      let isSeniorKey = false;
      seniorEmails.forEach(em => {
        if (kLow === em || kLow.endsWith('_' + em)) isSeniorKey = true;
      });
      if (isSeniorKey) return;
      const val = overrides[k];
      if (val && typeof val === 'object' && !Array.isArray(val) && !('status' in val)) {
        const cleanedNested = {};
        Object.keys(val).forEach(subK => {
          if (!seniorEmails.has(M.normEmail(subK))) cleanedNested[subK] = val[subK];
        });
        pubOverrides[k] = cleanedNested;
      } else {
        pubOverrides[k] = val;
      }
    });
    const pubContacts = s.contacts.map(M.redactContactForViewer);
    const pubEvents = s.events.map(ev => {
      const isClosed = M.classifyEvent(ev) === 'closed';
      const atts = Array.isArray(ev.attendees)
        ? ev.attendees.map(a => {
            const em = M.normEmail(a.email);
            if (em && seniorEmails.has(em)) {
              const ov = overrides[`${ev.id}_${em}`];
              const ovStatus = ov && ov.status ? M.normalizeRsvpStatus(ov.status) : null;
              return Object.assign({}, a, {
                email: '',
                displayName: a.displayName || a.name || 'פיקוד בכיר',
                responseStatus: ovStatus || a.responseStatus || a.status,
                status: ovStatus || a.status || a.responseStatus,
                comment: (ov && ov.comment) || a.comment || ''
              });
            }
            return a;
          })
        : [];
      return Object.assign({}, ev, {
        summary: M.scrubSeniorTextForViewer(ev.summary || '', seniorEmails, seniorPhones),
        description: isClosed ? '' : M.scrubSeniorTextForViewer(ev.description || '', seniorEmails, seniorPhones),
        location: isClosed ? '' : M.scrubSeniorTextForViewer(ev.location || '', seniorEmails, seniorPhones),
        attendees: atts
      });
    });
    const mirror = {
      lastUpdated: new Date().toISOString(),
      brigade: 'חטיבת יהונתן 187',
      operationalMode: !!s.operationalMode,
      contacts: pubContacts,
      events: pubEvents,
      rsvpOverrides: pubOverrides,
      openSchedules: window.RelashonScheduleWF && typeof window.RelashonScheduleWF.buildPublicOpenSchedules === 'function'
        ? window.RelashonScheduleWF.buildPublicOpenSchedules(s.tasks)
        : []
    };
    if (s.isSuperAdmin) {
      const syncCand = s.cloudUrl || s.viewerSyncUrl || '';
      if (!syncCand || M.isTrustedAppsScriptUrl(syncCand)) mirror.viewerSyncUrl = syncCand;
      if (s.calendarId) mirror.calendarId = s.calendarId;
    }
    return mirror;
  };

  M._dataVersion = 1;
  M._contactIdxVer = 0;
  M._contactByEmail = new Map();
  M._contactByName = new Map();
  M._contactByRole = new Map();
  M._unifyCache = new WeakMap();
  M._conflictsCache = { ver: 0, list: [] };

  M.bumpDataVersion = function () {
    M._dataVersion++;
    M._unifyCache = new WeakMap();
    M._conflictsCache.ver = 0;
  };

  function ensureContactIndex() {
    if (M._contactIdxVer === M._dataVersion) return;
    M._contactByEmail.clear();
    M._contactByName.clear();
    M._contactByRole.clear();
    for (const c of M.state.contacts) {
      const e1 = M.normEmail(c.email);
      const e2 = M.normEmail(c.workEmail);
      if (e1) M._contactByEmail.set(e1, c);
      if (e2) M._contactByEmail.set(e2, c);
      const fn = M.contactFullName(c).toLowerCase();
      if (fn) M._contactByName.set(fn, c);
      if (c.role) M._contactByRole.set(c.role.toLowerCase(), c);
    }
    M._contactIdxVer = M._dataVersion;
  }

  M.findContactForAttendee = function (att) {
    if (!att) return null;
    ensureContactIndex();
    const em = M.normEmail(att.email);
    if (em && M._contactByEmail.has(em)) return M._contactByEmail.get(em);
    const name = String(att.displayName || att.name || '').trim().toLowerCase();
    if (!name) return null;
    if (M._contactByName.has(name)) return M._contactByName.get(name);
    if (M._contactByRole.has(name)) return M._contactByRole.get(name);
    for (const [fn, c] of M._contactByName.entries()) {
      if (name.includes(fn) || fn.includes(name)) return c;
    }
    return null;
  };

  M.findMyContact = function () {
    const em = M.state.email;
    const dn = String(M.state.displayName || '').trim().toLowerCase();
    for (const c of M.state.contacts) {
      if (em && (M.normEmail(c.email) === em || M.normEmail(c.workEmail) === em)) return c;
    }
    if (dn) {
      for (const c of M.state.contacts) {
        const fn = M.contactFullName(c).toLowerCase();
        if (fn && (dn.includes(fn) || fn.includes(dn))) return c;
      }
    }
    return null;
  };

  M.normalizeRsvpStatus = function (st) {
    const s = String(st || 'needsAction').trim();
    if (s.toLowerCase() === 'accepted') return 'accepted';
    if (s.toLowerCase() === 'declined') return 'declined';
    if (s.toLowerCase() === 'tentative') return 'tentative';
    return 'needsAction';
  };

  M.unifyAttendees = function (ev) {
    if (!ev || !Array.isArray(ev.attendees)) return [];
    const cached = M._unifyCache.get(ev);
    if (cached && cached.ver === M._dataVersion) return cached.list;
    const map = new Map();
    const overrides = M.state.rsvpOverrides || {};
    ev.attendees.forEach(a => {
      const em = M.normEmail(a.email);
      if (em && M.isBrigadeCalendarEmail(em)) return;
      const contact = M.findContactForAttendee(a);
      const key = contact
        ? 'c:' + M.normEmail(contact.email || contact.workEmail || contact.role + '|' + contact.firstName)
        : 'e:' + (em || a.displayName || a.name || Math.random());

      const ov = em ? overrides[`${ev.id}_${em}`] : null;
      let status = M.normalizeRsvpStatus((ov && ov.status) || a.responseStatus || a.status);
      let comment = (ov && ov.comment) || a.comment || '';

      if (!map.has(key)) {
        map.set(key, {
          key,
          contact,
          name: contact ? M.contactFullName(contact) : (a.displayName || a.name || em || 'מוזמן'),
          role: contact ? contact.role : '',
          emails: em ? [em] : [],
          status,
          comment,
          mergedCount: 1
        });
      } else {
        const cur = map.get(key);
        if (em && !cur.emails.includes(em)) cur.emails.push(em);
        cur.mergedCount += 1;
        const rank = { accepted: 3, declined: 2, tentative: 2, needsAction: 1 };
        if (rank[status] > rank[cur.status]) cur.status = status;
        if (comment && !cur.comment) cur.comment = comment;
      }
    });
    const list = Array.from(map.values());
    M._unifyCache.set(ev, { ver: M._dataVersion, list });
    return list;
  };

  M.setRsvpStatus = async function (eventId, emails, newStatus, comment) {
    if (M.state.role !== 'admin') return;
    const ev = M.state.events.find(e => e.id === eventId);
    const normEmails = (Array.isArray(emails) ? emails : [emails]).map(M.normEmail).filter(Boolean);
    const overrides = Object.assign({}, M.state.rsvpOverrides);
    const cleanComment = String(comment || '').trim().slice(0, 240);
    const now = new Date().toISOString();

    normEmails.forEach(em => {
      overrides[`${eventId}_${em}`] = {
        status: newStatus,
        comment: newStatus === 'declined' || newStatus === 'tentative' ? cleanComment : '',
        updatedAt: now
      };
    });

    if (ev && Array.isArray(ev.attendees)) {
      ev.attendees.forEach(a => {
        if (normEmails.includes(M.normEmail(a.email))) {
          a.responseStatus = newStatus;
          a.status = newStatus;
          a.comment = newStatus === 'declined' || newStatus === 'tentative' ? cleanComment : '';
        }
      });
    }

    M.state.rsvpOverrides = overrides;
    M.bumpDataVersion();
    await M.saveBureauData({ rsvpOverrides: overrides, events: M.state.events });
    M.renderCurrentView();
  };

  M.submitRsvpChangeRequest = async function (ev, requestedStatus, reason, targetAtt) {
    if (!M.state.email || !ev) return;
    const myContact = M.findMyContact();
    const doc = {
      eventId: String(ev.id || '').slice(0, 200),
      eventTitle: String(ev.summary || 'דיון').slice(0, 200),
      eventStart: String(ev.start || '').slice(0, 60),
      requesterEmail: M.state.email,
      requesterName: String(myContact ? M.contactFullName(myContact) : M.state.displayName || M.state.email).slice(0, 120),
      requesterRole: String(myContact ? myContact.role : '').slice(0, 120),
      requestedStatus: requestedStatus, // 'accepted' | 'declined' | 'tentative'
      reason: String(reason || '').trim().slice(0, 300),
      status: 'pending',
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    };
    if (targetAtt) {
      const tEmail = M.normEmail((targetAtt.emails && targetAtt.emails[0]) || (targetAtt.contact && (targetAtt.contact.email || targetAtt.contact.workEmail)) || '');
      const tName = String(targetAtt.name || (targetAtt.contact ? M.contactFullName(targetAtt.contact) : '') || '').trim().slice(0, 120);
      const tRole = String(targetAtt.role || (targetAtt.contact && targetAtt.contact.role) || '').trim().slice(0, 120);
      if (tEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(tEmail)) doc.targetEmail = tEmail;
      else doc.targetEmail = '';
      if (tName) doc.targetName = tName;
      if (tRole) doc.targetRole = tRole;
    }
    await db.collection('rsvp_change_requests').add(doc);
    M.toast('בקשת שינוי הסטטוס נשלחה לרל״ש ✓');
    const stTxt = requestedStatus === 'accepted' ? 'מגיע' : requestedStatus === 'tentative' ? 'שולח נציג' : 'לא מגיע';
    const forWho = doc.targetName && doc.targetName !== doc.requesterName ? ` עבור ${doc.targetName}` : '';
    M.sendCloudPush({
      target: 'admin',
      title: '📋 בקשת שינוי אישור הגעה',
      body: `${doc.requesterName} מבקש לעדכן${forWho} ל"${stTxt}" ב-${doc.eventTitle}`,
      url: `https://achiyasasson.github.io/relashon-1871/?tab=rsvp&ev=${encodeURIComponent(doc.eventId)}`,
      tag: 'rsvp-req-' + Date.now()
    });
  };

  M.resolveRsvpChangeRequest = async function (reqId, approve) {
    if (M.state.role !== 'admin') return;
    const req = M.state.rsvpChangeRequests.find(r => r.id === reqId);
    if (!req) return;
    if (approve) {
      const hasTarget = Boolean((req.targetEmail && req.targetEmail.trim()) || (req.targetName && req.targetName.trim()));
      const primaryEmail = M.normEmail(hasTarget ? (req.targetEmail || '') : req.requesterEmail);
      const primaryName = (hasTarget && req.targetName) ? req.targetName : req.requesterName;
      const primaryRole = (hasTarget && req.targetRole) ? req.targetRole : (req.requesterRole || '');

      const targetEmails = [];
      if (primaryEmail) targetEmails.push(primaryEmail);
      const matched = M.findContactForAttendee({ email: primaryEmail, displayName: primaryName });
      if (matched) {
        if (matched.email) targetEmails.push(M.normEmail(matched.email));
        if (matched.workEmail) targetEmails.push(M.normEmail(matched.workEmail));
      }

      const ev = M.state.events.find(e => e.id === req.eventId);
      // If target was a redacted senior officer (no email from viewer), match by name/role in Admin's full event attendees!
      if (ev && Array.isArray(ev.attendees) && (!targetEmails.length || hasTarget)) {
        const nameLow = String(primaryName || '').trim().toLowerCase();
        const roleLow = String(primaryRole || '').trim().toLowerCase();
        const unified = M.unifyAttendees(ev);
        const hitAtt = unified.find(a =>
          (primaryEmail && a.emails.includes(primaryEmail)) ||
          (nameLow && a.name && a.name.trim().toLowerCase() === nameLow) ||
          (roleLow && a.role && a.role.trim().toLowerCase() === roleLow)
        );
        if (hitAtt && hitAtt.emails) hitAtt.emails.forEach(em => { if (em) targetEmails.push(M.normEmail(em)); });
      }

      const uniqueEmails = Array.from(new Set(targetEmails.filter(Boolean)));
      const finalStatus = req.requestedStatus === 'tentative' ? 'tentative' : req.requestedStatus;
      const finalComment = req.requestedStatus === 'tentative'
        ? ('שולח נציג' + (req.reason ? ': ' + req.reason : ''))
        : (req.reason || '');

      if (ev && uniqueEmails.length) {
        if (!Array.isArray(ev.attendees)) ev.attendees = [];
        const exists = ev.attendees.some(a => uniqueEmails.includes(M.normEmail(a.email)));
        if (!exists) {
          ev.attendees.push({
            email: uniqueEmails[0],
            displayName: primaryName,
            name: primaryName,
            responseStatus: finalStatus,
            status: finalStatus,
            comment: finalComment
          });
        }
        await M.setRsvpStatus(req.eventId, uniqueEmails, finalStatus, finalComment);
      } else if (uniqueEmails.length) {
        await M.setRsvpStatus(req.eventId, uniqueEmails, finalStatus, finalComment);
      } else {
        M.toast('לא נמצא מייל תואם לעדכון — יש לעדכן ידנית באישורי ההגעה');
        return;
      }
    }

    await db.collection('rsvp_change_requests').doc(reqId).update({
      status: approve ? 'approved' : 'rejected',
      resolvedAt: firebase.firestore.FieldValue.serverTimestamp()
    });
    M.toast(approve ? 'הבקשה אושרה והסטטוס עודכן לצמיתות ✓' : 'הבקשה נדחתה');
  };

  // ==================== EVENT CATEGORIES, ZOOM, CONFLICTS & ICS ====================
  M.classifyEvent = function (ev) {
    const txt = `${ev.summary || ''} ${ev.description || ''} ${ev.location || ''}`.toLowerCase();
    if (ev.category && ['training', 'meeting', 'operational', 'ceremony', 'birthday', 'zoom', 'closed'].includes(ev.category)) {
      return ev.category;
    }
    if (/יום הולדת|יומולדת|מזל טוב/.test(txt)) return 'birthday';
    if (/zoom\.us|זום|zoom/.test(txt)) return 'zoom';
    if (/אימון|תרגיל|בוחן|מטווח|הכשרה|גיבוש/.test(txt)) return 'training';
    if (/תע״מ|תע"מ|מבצעי|קו |חמ״ל|כוננות|סיור גזרה/.test(txt)) return 'operational';
    if (/טקס|אזכרה|הענקת דרגות|פרידה|החלפת/.test(txt)) return 'ceremony';
    if (/סגור|אישי|בית עלמין|רפואי/.test(txt)) return 'closed';
    return 'meeting';
  };

  M.cleanBirthdayName = function (raw) {
    return String(raw || '')
      .replace(/\([^)]*\)/g, ' ')
      .replace(/\[[^\]]*\]/g, ' ')
      .replace(/מ\.?\s*א\.?\s*[:\-]?\s*\d+/g, ' ')
      .replace(/\+?\d[\d\s\-]{4,}/g, ' ')
      .replace(/יום הולדת|יומולדת|מזל טוב|birthday/gi, ' ')
      .replace(/[🎂🎉🎈🥳🎁]/g, ' ')
      .replace(/^[\s\-–—:,|]+|[\s\-–—:,|]+$/g, '')
      .replace(/^ל(?:־|-|\s)+/, '')
      .replace(/\s+/g, ' ')
      .trim();
  };

  M.encodeShortBdayName = function (name) {
    const s = String(name || '').trim();
    if (!s) return '';
    const toB64Url = bytes => {
      let bin = '';
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    };
    let bits = '';
    let allCompact = true;
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      const code = ch.charCodeAt(0);
      let v = 0;
      if (code >= 0x05D0 && code <= 0x05EA) v = code - 0x05D0 + 1;
      else if (ch === ' ') v = 28;
      else if (ch === "'" || ch === '׳') v = 29;
      else if (ch === '"' || ch === '״') v = 30;
      else if (ch === '-' || ch === '–') v = 31;
      else { allCompact = false; break; }
      bits += v.toString(2).padStart(5, '0');
    }
    if (allCompact) {
      while (bits.length % 8 !== 0) bits += '0';
      const bytes = new Uint8Array(bits.length / 8);
      for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(bits.slice(i * 8, i * 8 + 8), 2);
      return toB64Url(bytes);
    }
    return '~' + toB64Url(new TextEncoder().encode(s));
  };

  M.buildBirthdayShareUrl = function (cleanName) {
    const base = new URL('./b/', location.href).href;
    const k = M.encodeShortBdayName(cleanName);
    return k ? `${base}?k=${k}` : base;
  };

  M.CAT_LABELS = {
    all: 'הכל',
    meeting: 'דיונים',
    training: 'אימונים',
    operational: 'תע״מ ומבצעי',
    ceremony: 'טקסים',
    zoom: 'Zoom',
    birthday: 'ימי הולדת',
    closed: 'סגור/אישי'
  };

  // Filter strictly relevant events for RSVP (exclude birthdays, holidays, personal/off days)
  M.isRelevantRsvpEvent = function (ev) {
    if (!ev) return false;
    const cat = M.classifyEvent(ev);
    if (cat === 'birthday' || cat === 'closed') return false;
    const title = String(ev.summary || '').trim().toLowerCase();
    if (!title) return false;
    if (/יום הולדת|יומולדת|מזל טוב|כניסת שבת|יציאת שבת|ערב חג|חופשה|חופש |רגילה|גימלים|ימי חופש|פגרה|צום |יום כיפור|ראש השנה|פסח|סוכות|שבועות|חנוכה|פורים|תזכורת אישית|אישי|רופא|שיניים|חופשת/.test(title)) {
      return false;
    }
    const atts = M.unifyAttendees(ev);
    if (!atts.length) return false;
    if (ev.allDay && atts.length < 2 && !/דיון|אימון|תרגיל|הערכ|סיור|כנס|השתלמות|פ״ע|פ"ע|טקס|בוחן|גיבוש/.test(title)) {
      return false;
    }
    return true;
  };

  M.extractZoomUrl = function (ev) {
    const txt = `${ev.location || ''} ${ev.description || ''}`;
    const m = txt.match(/https?:\/\/(?:[a-z0-9-]+\.)*zoom\.us\/[^\s"'<>]+/i);
    return m ? m[0] : '';
  };

  M.detectConflicts = function () {
    if (M._conflictsCache.ver === M._dataVersion) return M._conflictsCache.list;
    const today = M.getTodayIsoIl();
    const limit = M.addDaysIso(today, 30);
    const timed = M.state.events
      .filter(ev => !ev.allDay && ev.start && ev.end && String(ev.start).length > 10)
      .filter(ev => {
        const d = M.getEventDateIso(ev);
        return d >= today && d <= limit;
      })
      .map(ev => ({
        ev,
        s: new Date(ev.start).getTime(),
        e: new Date(ev.end).getTime(),
        emails: new Set((ev.attendees || []).map(a => M.normEmail(a.email)).filter(em => em && !M.isBrigadeCalendarEmail(em))),
        roles: (String(ev.summary || '').match(/סמח״ט|סמח"ט|מח״ט|מח"ט|רמ״ט|רמ"ט|מג״ד|מג"ד/g) || []).map(r => r.replace('"', '״'))
      }))
      .filter(x => !isNaN(x.s) && !isNaN(x.e) && x.e > x.s)
      .sort((a, b) => a.s - b.s);

    const conflicts = [];
    for (let i = 0; i < timed.length; i++) {
      for (let j = i + 1; j < timed.length; j++) {
        if (timed[j].s >= timed[i].e) break;
        const sharedPeople = [];
        timed[i].emails.forEach(em => {
          if (timed[j].emails.has(em)) {
            const c = M.findContactForAttendee({ email: em });
            sharedPeople.push(c ? (c.role || M.contactFullName(c)) : em);
          }
        });
        const sharedRoles = timed[i].roles.filter(r => timed[j].roles.includes(r));
        const reasons = Array.from(new Set([...sharedPeople, ...sharedRoles]));
        if (reasons.length) {
          conflicts.push({ a: timed[i].ev, b: timed[j].ev, reasons });
        }
      }
    }
    M._conflictsCache = { ver: M._dataVersion, list: conflicts };
    return conflicts;
  };

  M.exportIcs = function (eventsList, filename) {
    const fmt = (iso, allDay) => {
      if (allDay || String(iso).length <= 10) return String(iso).slice(0, 10).replace(/-/g, '');
      const d = new Date(iso);
      return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    };
    const escIcs = s => String(s || '').replace(/\r/g, '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Relashon 187//Mobile v17//HE',
      'CALSCALE:GREGORIAN',
      'X-WR-CALNAME:יומן חטיבת יהונתן 187'
    ];
    (eventsList || []).forEach(ev => {
      if (!ev.start) return;
      const allDay = !!ev.allDay || String(ev.start).length <= 10;
      lines.push('BEGIN:VEVENT');
      lines.push('UID:' + escIcs(ev.id || 'ev-' + Math.random()));
      lines.push('SUMMARY:' + escIcs(ev.summary || 'אירוע חטיבתי'));
      lines.push((allDay ? 'DTSTART;VALUE=DATE:' : 'DTSTART:') + fmt(ev.start, allDay));
      if (ev.end) lines.push((allDay ? 'DTEND;VALUE=DATE:' : 'DTEND:') + fmt(ev.end, allDay));
      if (ev.location) lines.push('LOCATION:' + escIcs(ev.location));
      if (ev.description) lines.push('DESCRIPTION:' + escIcs(ev.description));
      lines.push('END:VEVENT');
    });
    lines.push('END:VCALENDAR');
    const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename || 'relashon-187-calendar.ics';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    M.toast('קובץ יומן (.ics) הורד ✓');
  };

  // ==================== TASKS ENGINE + END-OF-DAY DAILY PURGE ====================
  M.isDailyAutoTask = function (tk) {
    if (!tk) return false;
    if (tk.isDailyTask === true) return true;
    const t = String(tk.title || '');
    return /תדריך בוקר|אישור לו״ז יומי|אישור לו"ז יומי|לו״ז יומי|לו"ז יומי/.test(t);
  };

  M.getTaskDateIso = function (tk) {
    if (!tk) return '';
    if (tk.dailyDate && /^\d{4}-\d{2}-\d{2}$/.test(tk.dailyDate)) return tk.dailyDate;
    if (tk.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(tk.dueDate)) return tk.dueDate;
    const m = String(tk.title || '').match(/(\d{1,2})[./](\d{1,2})(?:[./](\d{2,4}))?/);
    if (m) {
      const today = M.getTodayIsoIl();
      const [ty, tm] = today.split('-').map(Number);
      const dd = Number(m[1]), mm = Number(m[2]);
      let yy = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : ty;
      if (!m[3] && mm > tm + 6) yy = ty - 1;
      return `${yy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
    }
    if (tk.createdAt) {
      try {
        const d = new Date(tk.createdAt);
        if (!isNaN(d.getTime())) {
          const parts = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit'
          }).formatToParts(d);
          return `${parts.find(p => p.type === 'year').value}-${parts.find(p => p.type === 'month').value}-${parts.find(p => p.type === 'day').value}`;
        }
      } catch (e) {}
    }
    return '';
  };

  M.calculateTaskDueInfo = function (dueDate, completed) {
    if (!dueDate) return { label: '', overdue: false, diffDays: 999 };
    const today = M.getTodayIsoIl();
    let iso = '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) iso = dueDate;
    else {
      const m = String(dueDate).match(/^(\d{1,2})[./](\d{1,2})(?:[./](\d{2,4}))?$/);
      if (m) {
        const [ty, tm] = today.split('-').map(Number);
        const dd = Number(m[1]), mm = Number(m[2]);
        let yy = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : ty;
        if (!m[3] && mm < tm - 6) yy = ty + 1;
        iso = `${yy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
      }
    }
    if (!iso) return { label: dueDate, overdue: false, diffDays: 999 };
    const t0 = new Date(today + 'T12:00:00Z').getTime();
    const t1 = new Date(iso + 'T12:00:00Z').getTime();
    const diff = Math.round((t1 - t0) / 86400000);
    if (completed) return { label: `${iso.slice(8, 10)}/${iso.slice(5, 7)}`, overdue: false, diffDays: diff };
    if (diff < 0) return { label: `באיחור ${Math.abs(diff)} ימים`, overdue: true, diffDays: diff };
    if (diff === 0) return { label: 'היום', overdue: false, diffDays: 0 };
    if (diff === 1) return { label: 'מחר', overdue: false, diffDays: 1 };
    return { label: `${iso.slice(8, 10)}/${iso.slice(5, 7)} (בעוד ${diff} ימים)`, overdue: false, diffDays: diff };
  };

  M.purgeExpiredDailyTasks = async function (silent) {
    if (M.state.role !== 'admin') return 0;
    const today = M.getTodayIsoIl();
    const before = M.state.tasks.length;
    const kept = M.state.tasks.filter(tk => {
      if (!M.isDailyAutoTask(tk)) return true;
      const d = M.getTaskDateIso(tk);
      return !d || d >= today;
    });
    const removed = before - kept.length;
    if (removed > 0) {
      M.state.tasks = kept;
      await M.saveBureauData({ tasks: kept });
      if (!silent) M.toast(`נוקו ${removed} משימות יומיות ישנות ✓`);
    }
    return removed;
  };

  M.scheduleMidnightPurge = function () {
    if (M._midnightTimer) clearTimeout(M._midnightTimer);
    try {
      const now = new Date();
      const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
      }).formatToParts(now);
      const h = Number(parts.find(p => p.type === 'hour').value) % 24;
      const mi = Number(parts.find(p => p.type === 'minute').value);
      const se = Number(parts.find(p => p.type === 'second').value);
      const secToMidnight = Math.max(10, (24 * 3600) - (h * 3600 + mi * 60 + se) + 10);
      M._midnightTimer = setTimeout(async () => {
        await M.purgeExpiredDailyTasks(false);
        M.renderCurrentView();
        M.scheduleMidnightPurge();
      }, secToMidnight * 1000);
    } catch (e) {}
  };

  M.buildDailyBriefingText = function (dateIso) {
    const iso = dateIso || M.getTodayIsoIl();
    const dayEvs = M.state.events
      .filter(ev => M.getEventDateIso(ev) === iso)
      .sort((a, b) => String(a.start).localeCompare(String(b.start)));
    const lines = [`*📋 תדריך בוקר ולו״ז חטיבת יהונתן 187*`, `📅 ${M.formatHeDate(iso)}`, ''];
    if (!dayEvs.length) {
      lines.push('אין אירועים רשומים להיום ביומן.');
    } else {
      dayEvs.forEach(ev => {
        const time = ev.allDay ? 'כל היום' : `${M.formatIsoClockIl(ev.start)}–${M.formatIsoClockIl(ev.end)}`;
        lines.push(`• *${time}* — ${ev.summary || 'אירוע'}${ev.location ? ' (' + ev.location + ')' : ''}`);
      });
    }
    return lines.join('\n');
  };

  M.triggerDailyBriefingTask = async function (copyToClip) {
    if (M.state.role !== 'admin') return;
    await M.purgeExpiredDailyTasks(true);
    const today = M.getTodayIsoIl();
    const shortD = `${today.slice(8, 10)}/${today.slice(5, 7)}`;
    const briefing = M.buildDailyBriefingText(today);
    const existing = M.state.tasks.find(tk => M.isDailyAutoTask(tk) && M.getTaskDateIso(tk) === today && /תדריך בוקר/.test(tk.title || ''));
    if (existing) {
      existing.notes = briefing;
      existing.isDailyTask = true;
      existing.dailyDate = today;
    } else {
      M.state.tasks.unshift({
        id: Date.now(),
        title: `תדריך בוקר ואישור לו״ז יומי (${shortD})`,
        assignee: 'רל״ש',
        priority: 'urgent',
        dueDate: today,
        notes: briefing,
        isDailyTask: true,
        dailyDate: today,
        completed: false,
        createdAt: new Date().toISOString()
      });
    }
    await M.saveBureauData({ tasks: M.state.tasks });
    if (copyToClip) await M.copyText(briefing, 'תדריך הבוקר עודכן והועתק לוואטסאפ ✓');
    M.renderCurrentView();
  };

  // ==================== FIRESTORE SAVE & APPS SCRIPT SYNC ====================
  M.cacheLocally = function () {
    try {
      const uid = auth.currentUser ? auth.currentUser.uid : '';
      const payload = {
        savedAt: new Date().toISOString(),
        uid,
        role: M.state.role,
        operationalMode: M.state.operationalMode,
        contacts: M.state.contacts,
        events: M.state.events,
        rsvpOverrides: M.state.rsvpOverrides,
        tasks: M.state.role === 'admin' ? M.state.tasks : [],
        openSchedules: M.state.openSchedules || []
      };
      localStorage.setItem('relashon_m_cache_v17', JSON.stringify(payload));
    } catch (e) {}
  };

  M.loadLocalCache = function () {
    try {
      const raw = localStorage.getItem('relashon_m_cache_v17');
      if (!raw) return false;
      const d = JSON.parse(raw);
      const uid = auth.currentUser ? auth.currentUser.uid : '';
      if (!d || d.role !== M.state.role || (d.uid && uid && d.uid !== uid)) return false;
      const savedMs = d.savedAt ? Date.parse(d.savedAt) : 0;
      if (!savedMs || (Date.now() - savedMs) > CACHE_TTL_MS) {
        try { localStorage.removeItem('relashon_m_cache_v17'); } catch (e) {}
        return false;
      }
      if (Array.isArray(d.contacts)) M.state.contacts = d.contacts.map(M.normalizeContact).filter(Boolean);
      if (Array.isArray(d.events)) M.state.events = d.events;
      if (d.rsvpOverrides) M.state.rsvpOverrides = d.rsvpOverrides;
      if (Array.isArray(d.tasks) && M.state.role === 'admin') M.state.tasks = d.tasks;
      if (Array.isArray(d.openSchedules)) M.state.openSchedules = d.openSchedules;
      if (typeof d.operationalMode === 'boolean') M.applyOpsModeUI(d.operationalMode);
      M.state.lastSyncedAt = d.savedAt || '';
      M.bumpDataVersion();
      return true;
    } catch (e) {
      return false;
    }
  };

  M.saveBureauData = async function (partial) {
    if (M.state.role !== 'admin') return;
    const update = Object.assign({ lastUpdated: new Date().toISOString() }, partial);
    M.cacheLocally();
    try {
      await db.collection('bureau_data').doc('state_187').set(update, { merge: true });
      // Keep sanitized viewer mirror fresh whenever contacts/events/rsvpOverrides/tasks/operationalMode/cloudUrl change
      if ('contacts' in partial || 'events' in partial || 'rsvpOverrides' in partial || 'tasks' in partial || 'operationalMode' in partial || 'cloudUrl' in partial) {
        await db.collection('public_view').doc('state_187').set(M.buildPublicViewerMirror(), { merge: true });
      }
    } catch (e) {
      console.error('saveBureauData error:', e);
      M.toast('שגיאה בשמירה לענן — השינוי נשמר מקומית');
    }
  };

  M.getIdToken = async function () {
    if (!auth.currentUser) throw new Error('לא מחובר');
    return await auth.currentUser.getIdToken();
  };

  M.postAppsScript = async function (action, payload) {
    const url = M.state.cloudUrl || localStorage.getItem('relashon_cloud_url') || '';
    if (!M.isTrustedAppsScriptUrl(url)) throw new Error('כתובת Apps Script לא תקינה או לא מוגדרת');
    const idToken = await M.getIdToken();
    const res = await fetch(url.trim(), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(Object.assign({ action, idToken }, payload || {}))
    });
    const data = await res.json();
    if (data && data.status === 'error') throw new Error(data.error || 'שגיאת שרת');
    return data;
  };

  M.syncLiveFromAppsScript = async function (manual) {
    if (M.syncing || !navigator.onLine) {
      if (manual && !navigator.onLine) M.toast('אין חיבור לרשת — עובד במצב שטח');
      return;
    }
    const url = M.state.role === 'admin'
      ? (M.state.cloudUrl || localStorage.getItem('relashon_cloud_url') || '')
      : (M.state.viewerSyncUrl || '');
    if (!M.isTrustedAppsScriptUrl(url)) {
      if (manual) M.toast('כתובת סנכרון ענן לא מוגדרת או לא מאומתת');
      return;
    }

    M.syncing = true;
    const icon = document.getElementById('mSyncIcon');
    if (icon) icon.classList.add('m-spinning');

    try {
      const idToken = await M.getIdToken();
      const action = M.state.role === 'admin' ? 'get_all' : 'get_viewer_bundle';
      const reqBody = { action, idToken };
      if (manual && M.state.role === 'admin') reqBody.nocache = true;
      const res = await fetch(url.trim(), {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(reqBody)
      });
      const data = await res.json();
      if (!data || data.status === 'error') throw new Error((data && data.error) || 'שגיאת סנכרון');

      if (typeof data.calendarId === 'string' && data.calendarId.trim()) {
        M.state.calendarId = data.calendarId.trim();
      }
      if (Array.isArray(data.contacts) && data.contacts.length) {
        M.state.contacts = data.contacts.map(M.normalizeContact).filter(Boolean);
      }
      if (Array.isArray(data.events)) {
        M.state.events = data.events;
      }
      M.state.lastSyncedAt = data.syncedAt || new Date().toISOString();
      M.bumpDataVersion();
      M.cacheLocally();

      if (M.state.role === 'admin') {
        const bureauUpdate = {
          contacts: M.state.contacts,
          events: M.state.events
        };
        if (M.state.isSuperAdmin && M.state.calendarId) bureauUpdate.calendarId = M.state.calendarId;
        await M.saveBureauData(bureauUpdate);
      }
      M.renderCurrentView();
      if (manual) M.toast('הנתונים סונכרנו בהצלחה ✓');
    } catch (e) {
      console.error('Sync error:', e);
      if (manual) M.toast('שגיאה בסנכרון — נסה שוב בעוד רגע');
    } finally {
      M.syncing = false;
      if (icon) icon.classList.remove('m-spinning');
    }
  };

  // ==================== FIRESTORE REAL-TIME LISTENERS ====================
  M.clearListeners = function () {
    M.unsubs.forEach(fn => { try { fn(); } catch (e) {} });
    M.unsubs = [];
    M.intervals.forEach(id => clearInterval(id));
    M.intervals = [];
    if (M._midnightTimer) { clearTimeout(M._midnightTimer); M._midnightTimer = null; }
    if (M.toastTimer) { clearTimeout(M.toastTimer); M.toastTimer = null; }
    if (M.alertTimer) { clearTimeout(M.alertTimer); M.alertTimer = null; }
  };

  M.upsertMyPresence = async function (extra) {
    if (!M.state.email || !M.state.role) return;
    try {
      const payload = Object.assign({
        email: M.state.email,
        displayName: String(M.state.displayName || M.state.email.split('@')[0]).slice(0, 100),
        role: M.state.role === 'admin' ? 'admin' : 'viewer',
        lastSeen: firebase.firestore.FieldValue.serverTimestamp()
      }, extra || {});
      await db.collection('user_profiles').doc(M.state.email).set(payload, { merge: true });
    } catch (e) {}
  };

  M.startRealtimeListeners = function () {
    M.clearListeners();
    const isAdmin = M.state.role === 'admin';

    // 1. Main brigade data (bureau_data for Admin, public_view for Viewer)
    const mainDocRef = isAdmin
      ? db.collection('bureau_data').doc('state_187')
      : db.collection('public_view').doc('state_187');

    let firstMainSnap = true;
    M.unsubs.push(mainDocRef.onSnapshot(async snap => {
      if (!snap.exists) return;
      const d = snap.data() || {};
      if (d.cloudUrl && M.isTrustedAppsScriptUrl(d.cloudUrl)) {
        M.state.cloudUrl = d.cloudUrl.trim();
        try { localStorage.setItem('relashon_cloud_url', M.state.cloudUrl); } catch (e) {}
      }
      if (d.viewerSyncUrl && M.isTrustedAppsScriptUrl(d.viewerSyncUrl)) M.state.viewerSyncUrl = d.viewerSyncUrl.trim();
      if (typeof d.calendarId === 'string' && d.calendarId.trim()) M.state.calendarId = d.calendarId.trim();
      if (Array.isArray(d.contacts)) M.state.contacts = d.contacts.map(M.normalizeContact).filter(Boolean);
      if (Array.isArray(d.events)) M.state.events = d.events;
      if (d.rsvpOverrides) M.state.rsvpOverrides = d.rsvpOverrides;
      if (isAdmin && Array.isArray(d.tasks)) M.state.tasks = d.tasks;
      if (!isAdmin && Array.isArray(d.openSchedules)) M.state.openSchedules = d.openSchedules;
      if (isAdmin && Array.isArray(d.customTemplates)) M.state.customTemplates = d.customTemplates;
      if (typeof d.operationalMode === 'boolean') M.applyOpsModeUI(d.operationalMode);
      M.state.lastSyncedAt = d.lastUpdated || new Date().toISOString();
      M.bumpDataVersion();
      M.cacheLocally();

      if (firstMainSnap) {
        firstMainSnap = false;
        if (isAdmin) {
          await M.purgeExpiredDailyTasks(true);
          M.scheduleMidnightPurge();
        }
        M.syncLiveFromAppsScript(false);
      }
      M.renderCurrentView();
      M.updateBadges();
    }, err => {
      console.warn('Main snapshot warning:', err);
    }));

    // 2. User profiles (avatars, statusText, online presence)
    M.unsubs.push(db.collection('user_profiles').onSnapshot(snap => {
      const map = {};
      snap.forEach(doc => { map[doc.id] = doc.data(); });
      M.state.profiles = map;
      M.state.myProfile = map[M.state.email] || {};
      if (M.state.myProfile.displayName) M.state.displayName = M.state.myProfile.displayName;
      M.refreshUserHeader();
    }, () => {}));

    // 3. RSVP Change Requests
    let firstRsvpReq = true;
    const rsvpReqQuery = isAdmin
      ? db.collection('rsvp_change_requests')
      : db.collection('rsvp_change_requests').where('requesterEmail', '==', M.state.email);

    M.unsubs.push(rsvpReqQuery.onSnapshot(snap => {
      const list = [];
      snap.forEach(doc => list.push(Object.assign({ id: doc.id }, doc.data())));
      list.sort((a, b) => ((b.createdAt && b.createdAt.seconds) || 0) - ((a.createdAt && a.createdAt.seconds) || 0));
      const prevPendingIds = new Set(M.state.rsvpChangeRequests.filter(r => r.status === 'pending').map(r => r.id));
      M.state.rsvpChangeRequests = list;

      if (!firstRsvpReq && isAdmin) {
        const newlyPending = list.filter(r => r.status === 'pending' && !prevPendingIds.has(r.id));
        if (newlyPending.length) {
          const r = newlyPending[0];
          const stTxt = r.requestedStatus === 'accepted' ? 'מגיע' : r.requestedStatus === 'tentative' ? 'שולח נציג' : 'לא מגיע';
          M.triggerNotification(
            '📋 בקשת שינוי אישור הגעה',
            `${r.requesterName} ביקש לעדכן ל"${stTxt}" ב-${r.eventTitle}`,
            () => M.switchTab('rsvp')
          );
        }
      }
      firstRsvpReq = false;
      M.updateBadges();
      if (M.state.activeTab === 'rsvp') M.renderCurrentView();
    }, () => {}));

    // 4. Admin-only listeners: Access Requests (Super-Admin ONLY) & Site Ideas (Admin)
    if (isAdmin) {
      if (M.state.isSuperAdmin) {
        let firstAcc = true;
        M.unsubs.push(db.collection('access_requests').onSnapshot(snap => {
          const list = [];
          snap.forEach(doc => list.push(Object.assign({ id: doc.id }, doc.data())));
          const prevPending = M.state.accessRequests.filter(x => x.status === 'pending').length;
          const prevAdminReqs = M.state.accessRequests.filter(x => x.status === 'approved' && x.adminRequestStatus === 'pending' && !x.adminGranted).length;
          M.state.accessRequests = list;
          const nowPending = list.filter(x => x.status === 'pending').length;
          const nowAdminReqs = list.filter(x => x.status === 'approved' && x.adminRequestStatus === 'pending' && !x.adminGranted).length;
          if (!firstAcc && nowAdminReqs > prevAdminReqs) {
            const topAdm = list.find(x => x.status === 'approved' && x.adminRequestStatus === 'pending' && !x.adminGranted);
            M.triggerNotification('👑 בקשה למצב ניהול', `${topAdm ? (topAdm.displayName || topAdm.email) : 'משתמש'} מבקש כניסה למצב ניהול`, () => M.openAccessControlSheet && M.openAccessControlSheet());
          } else if (!firstAcc && nowPending > prevPending) {
            M.triggerNotification('🔐 בקשת גישה חדשה', 'מפקד חדש מבקש אישור כניסה למערכת', () => M.openAccessControlSheet && M.openAccessControlSheet());
          }
          firstAcc = false;
          M.updateBadges();
        }, () => {}));
      }

      let firstIdeas = true;
      M.unsubs.push(db.collection('site_ideas').onSnapshot(snap => {
        const list = [];
        snap.forEach(doc => list.push(Object.assign({ id: doc.id }, doc.data())));
        list.sort((a, b) => ((b.createdAt && b.createdAt.seconds) || 0) - ((a.createdAt && a.createdAt.seconds) || 0));
        const prevNew = M.state.siteIdeas.filter(x => x.status === 'new').length;
        M.state.siteIdeas = list;
        const nowNew = list.filter(x => x.status === 'new').length;
        if (!firstIdeas && nowNew > prevNew) {
          const top = list.find(x => x.status === 'new');
          M.triggerNotification('💡 רעיון / בקשה חדשה', `${top ? top.authorName + ': ' + top.title : 'התקבלה פנייה חדשה'}`, () => M.openIdeasSheet && M.openIdeasSheet());
        }
        firstIdeas = false;
        M.updateBadges();
      }, () => {}));
    }

    // 5. Presence heartbeat, live overview clock, background sync & meeting alerts
    M.upsertMyPresence();
    M.intervals.push(setInterval(() => {
      const clk = document.getElementById('mOverviewClock');
      if (clk) clk.textContent = M.getNowClockIl();
    }, 30000));
    M.intervals.push(setInterval(() => M.upsertMyPresence(), 180000));
    M.intervals.push(setInterval(() => M.syncLiveFromAppsScript(false), 300000));
    M.intervals.push(setInterval(() => M.runMeetingReminderCheck(), 60000));

    // Prune stale daily notification keys in localStorage
    try {
      const todayKey = 'relashon_notified_' + M.getTodayIsoIl();
      Object.keys(localStorage).forEach(k => {
        if (k.startsWith('relashon_notified_') && k !== todayKey) localStorage.removeItem(k);
      });
    } catch (e) {}

    // Start background chat unread watcher (implemented in m-extra.js)
    if (typeof M.initChatWatcher === 'function') M.initChatWatcher();
    // Auto-register FCM Background Web Push token if permission already granted
    if ('Notification' in window && Notification.permission === 'granted') {
      setTimeout(() => M.registerFcmToken(true), 1200);
    }
  };

  M.runMeetingReminderCheck = function () {
    const today = M.getTodayIsoIl();
    const now = Date.now();
    const notifiedKey = 'relashon_notified_' + today;
    let notified = {};
    try { notified = JSON.parse(localStorage.getItem(notifiedKey) || '{}'); } catch (e) {}

    // 15-minute pre-meeting reminder
    M.state.events.forEach(ev => {
      if (ev.allDay || !ev.start || String(ev.start).length <= 10) return;
      const startMs = new Date(ev.start).getTime();
      const mins = (startMs - now) / 60000;
      if (mins >= 1 && mins <= 16 && !notified[ev.id]) {
        notified[ev.id] = true;
        try { localStorage.setItem(notifiedKey, JSON.stringify(notified)); } catch (e) {}
        const zoom = M.extractZoomUrl(ev) ? ' • 🎥 Zoom' : '';
        M.triggerNotification(
          `⏰ בעוד ${Math.round(mins)} דקות: ${ev.summary || 'דיון'}`,
          `${M.formatIsoClockIl(ev.start)}${ev.location ? ' • ' + ev.location : ''}${zoom}`,
          () => M.openEventSheet && M.openEventSheet(ev.id)
        );
      }
    });
  };

  // ==================== AUTH FLOW ====================
  function showAuthState(mode, errText, infoText) {
    const screen = document.getElementById('mAuthScreen');
    const shell = document.getElementById('mAppShell');
    const load = document.getElementById('mAuthLoading');
    const login = document.getElementById('mAuthLoginBox');
    const pend = document.getElementById('mAuthPendingBox');
    const errEl = document.getElementById('mAuthError');
    const infoEl = document.getElementById('mAuthInfo');

    if (mode === 'app') {
      screen.classList.add('hidden');
      shell.classList.remove('hidden');
      return;
    }
    shell.classList.add('hidden');
    screen.classList.remove('hidden');
    load.classList.toggle('hidden', mode !== 'loading');
    login.classList.toggle('hidden', mode !== 'login');
    pend.classList.toggle('hidden', mode !== 'pending');

    if (errText) { errEl.textContent = errText; errEl.classList.remove('hidden'); }
    else errEl.classList.add('hidden');

    if (infoText) { infoEl.textContent = infoText; infoEl.classList.remove('hidden'); }
    else infoEl.classList.add('hidden');
  }

  async function resolveUserRole(user) {
    showAuthState('loading');
    const email = M.normEmail(user.email);
    M.state.user = user;
    M.state.email = email;
    M.state.displayName = user.displayName || email.split('@')[0];

    if (!user.emailVerified) {
      try { await user.sendEmailVerification(); } catch (e) {}
      await auth.signOut();
      showAuthState('login', '', 'נשלח מייל אימות לכתובת שלך. אשר את הקישור במייל והתחבר שוב.');
      return;
    }

    // 1. Check Admin via bureau_data/state_187 (online verification required; never elevate from localStorage offline)
    let isAdmin = false;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        await db.collection('bureau_data').doc('state_187').get();
        isAdmin = true;
        break;
      } catch (e) {
        if (e && (e.code === 'permission-denied' || String(e.message).includes('permission'))) {
          isAdmin = false;
          break;
        }
      }
    }

    if (isAdmin) {
      let isSuper = false;
      try {
        await db.collection('access_requests').limit(1).get();
        isSuper = true;
      } catch (e) {
        isSuper = false;
      }
      enterAppWithRole('admin', user, false, isSuper);
      return;
    }

    // 2. Check Viewer approval in access_requests/{email}
    try {
      const reqRef = db.collection('access_requests').doc(email);
      const snap = await reqRef.get();
      if (!snap.exists) {
        await reqRef.set({
          email,
          displayName: String(M.state.displayName).slice(0, 120),
          status: 'pending',
          requestedAt: new Date().toISOString()
        });
        showPendingScreen(email, 'pending');
        return;
      }
      const d = snap.data() || {};
      if (d.status === 'approved') {
        enterAppWithRole('viewer', user, false, false);
      } else {
        showPendingScreen(email, d.status || 'pending');
      }
    } catch (e) {
      if (!navigator.onLine && localStorage.getItem('relashon_verified_uid') === user.uid) {
        try {
          const cachedRaw = localStorage.getItem('relashon_m_cache_v17');
          const cachedObj = cachedRaw ? JSON.parse(cachedRaw) : null;
          const savedMs = cachedObj && cachedObj.savedAt ? Date.parse(cachedObj.savedAt) : 0;
          if (savedMs && (Date.now() - savedMs) <= CACHE_TTL_MS && cachedObj.role === 'viewer') {
            enterAppWithRole('viewer', user, false, false);
            return;
          }
        } catch (err) {}
      }
      showAuthState('login', 'שגיאה בבדיקת ההרשאה. בדוק חיבור אינטרנט ונסה שוב.');
    }
  }

  function showPendingScreen(email, status) {
    document.getElementById('mPendingEmailBadge').textContent = email;
    document.getElementById('mPendingIcon').textContent = status === 'rejected' ? '⛔' : '⏳';
    document.getElementById('mPendingTitle').textContent = status === 'rejected' ? 'הגישה לא אושרה' : 'ממתין לאישור רל״ש';
    document.getElementById('mPendingDesc').textContent = status === 'rejected'
      ? 'בקשת הגישה שלך נדחתה. פנה לרל״ש חטיבת יהונתן 187 לבירור.'
      : 'בקשת הגישה שלך נשלחה לרל״ש החטיבה. ברגע שתאושר לחץ על "בדוק אם אושרתי".';
    showAuthState('pending');
  }

  M.handleDeepLinkUrl = function (rawUrl) {
    try {
      const u = new URL(rawUrl || location.href, location.href);
      const tParam = u.searchParams.get('tab');
      const evParam = u.searchParams.get('ev');
      if (evParam) {
        M.state.rsvpEventId = evParam;
        M.state.rsvpMode = 'meetings';
        M.state.rsvpSearch = '';
        M.state.rsvpStatusFilter = 'all';
        const hitEv = M.state.events.find(e => e.id === evParam);
        if (hitEv && M.getEventDateIso(hitEv) < M.getTodayIsoIl()) M.state.showPast = true;
      }
      if (tParam && ['overview', 'calendar', 'rsvp', 'phonebook', 'tasks', 'templates'].includes(tParam)) {
        if ((tParam !== 'tasks' && tParam !== 'templates') || M.state.role === 'admin') {
          M.closeSheet();
          M.closeDrawer();
          if (M.closeChatOverlay) M.closeChatOverlay();
          M.switchTab(tParam, true);
          return true;
        }
      }
    } catch (e) {}
    return false;
  };

  let _ownAccessUnsub = null;
  function stopOwnAccessListener() {
    if (_ownAccessUnsub) { try { _ownAccessUnsub(); } catch (e) {} _ownAccessUnsub = null; }
  }

  function startOwnAccessListener(email) {
    stopOwnAccessListener();
    if (!email || M.state.isSuperAdmin) return;
    _ownAccessUnsub = db.collection('access_requests').doc(email).onSnapshot(snap => {
      const revokeLocalSession = (statusLbl) => {
        try {
          db.collection('push_tokens').doc(`${email}__${M.getDeviceId()}`).delete().catch(() => {});
        } catch (e) {}
        try {
          ['relashon_m_cache_v17', 'relashon_verified_uid', 'relashon_verified_role', 'relashon_cloud_url', 'relashon_fcm_registered'].forEach(k => localStorage.removeItem(k));
        } catch (e) {}
        M.state.role = null;
        M.state.isDelegatedAdmin = false;
        M.state.myAdminRequestStatus = '';
        M.state.contacts = [];
        M.state.events = [];
        M.state.tasks = [];
        M.state.rsvpOverrides = {};
        M.state.rsvpChangeRequests = [];
        M.state.siteIdeas = [];
        M.state.accessRequests = [];
        M.state.profiles = {};
        M.bumpDataVersion();
        M.clearListeners();
        showPendingScreen(email, statusLbl || 'rejected');
      };
      if (!snap.exists) {
        revokeLocalSession('rejected');
        return;
      }
      const d = snap.data() || {};
      M.state.myAdminRequestStatus = d.adminRequestStatus || '';
      if (d.status !== 'approved') {
        revokeLocalSession(d.status || 'pending');
        return;
      }
      const granted = d.adminGranted === true;
      if (granted && M.state.role !== 'admin') {
        M.toast('👑 הרל״ש אישר לך מצב ניהול!');
        enterAppWithRole('admin', M.state.user, true);
      } else if (!granted && M.state.role === 'admin') {
        M.state.tasks = [];
        M.state.siteIdeas = [];
        M.state.accessRequests = [];
        M.toast('👁️ הוחזרת למצב צפייה בלבד');
        enterAppWithRole('viewer', M.state.user, true);
      }
    }, () => {});
  }

  M.toggleSuperAdminMode = function () {
    if (!M.state.isSuperAdmin || !M.state.user) return;
    const nextRole = M.state.role === 'admin' ? 'viewer' : 'admin';
    M.closeDrawer();
    M.closeSheet();
    if (nextRole === 'viewer') {
      M.state.tasks = [];
      M.toast('👁️ עברת למצב צפייה (תצוגת צופה)');
    } else {
      M.toast('👑 חזרת למצב ניהול מלא');
    }
    enterAppWithRole(nextRole, M.state.user, true);
  };

  M.requestAdminMode = async function (reason) {
    if (M.state.isSuperAdmin || M.state.role === 'admin' || !M.state.email) return;
    const cleanReason = String(reason || '').trim().slice(0, 300);
    await db.collection('access_requests').doc(M.state.email).update({
      adminRequestStatus: 'pending',
      adminRequestReason: cleanReason,
      adminRequestedAt: new Date().toISOString()
    });
    M.state.myAdminRequestStatus = 'pending';
    M.toast('👑 בקשתך למצב ניהול נשלחה למנהל הראשי ✓');
    M.sendCloudPush({
      target: 'admin',
      title: '👑 בקשה לכניסה למצב ניהול',
      body: `${M.state.displayName || M.state.email}${cleanReason ? ': ' + cleanReason.slice(0, 140) : ' מבקש הרשאת מצב ניהול'}`,
      tag: 'admin-req-' + Date.now()
    });
  };

  M.setDelegatedAdmin = async function (targetEmail, grant) {
    if (!M.state.isSuperAdmin || !targetEmail) return;
    const em = M.normEmail(targetEmail);
    await db.collection('access_requests').doc(em).update({
      adminGranted: !!grant,
      adminRequestStatus: grant ? 'approved' : 'revoked',
      adminUpdatedAt: new Date().toISOString()
    });
    M.toast(grant ? '👑 אושר מצב ניהול למשתמש ✓' : '⬇️ המשתמש הוצא ממצב ניהול ✓');
    M.sendCloudPush({
      target: 'emails',
      emails: [em],
      title: grant ? '👑 אושר לך מצב ניהול!' : '👁️ הוחזרת למצב צפייה',
      body: grant ? 'המנהל הראשי פתח לך גישה למצב ניהול ברל״שון 187.' : 'הרשאת מצב הניהול הסתיימה — המערכת חזרה למצב צפייה בלבד.',
      tag: 'admin-grant-' + Date.now()
    });
  };

  function enterAppWithRole(role, user, isModeSwitch, detectedSuperAdmin) {
    M.state.role = role;
    if (typeof detectedSuperAdmin === 'boolean') M.state.isSuperAdmin = detectedSuperAdmin;
    M.state.isDelegatedAdmin = !M.state.isSuperAdmin && role === 'admin';
    try {
      localStorage.setItem('relashon_verified_uid', user.uid);
      localStorage.setItem('relashon_verified_role', role);
    } catch (e) {}

    document.body.classList.toggle('is-admin', role === 'admin');
    document.body.classList.toggle('is-viewer', role !== 'admin');
    document.querySelectorAll('.m-admin-only').forEach(el => {
      el.classList.toggle('hidden', role !== 'admin');
    });
    const prevBan = document.getElementById('mPreviewViewerBanner');
    if (prevBan) prevBan.classList.toggle('hidden', !(M.state.isSuperAdmin && role === 'viewer'));

    if (!isModeSwitch) M.loadLocalCache();
    M.refreshUserHeader();
    showAuthState('app');
    M.startRealtimeListeners();
    if (!M.state.isSuperAdmin) startOwnAccessListener(M.state.email);
    if (isModeSwitch) {
      const curTab = M.state.activeTab || 'overview';
      const safeTab = (role !== 'admin' && (curTab === 'tasks' || curTab === 'templates')) ? 'overview' : curTab;
      M.switchTab(safeTab, true);
    } else if (!M.handleDeepLinkUrl(location.href)) {
      M.switchTab('overview', true);
    }
  }

  M.signOut = async function () {
    // Delete this device's FCM push token before signing out so logged-out device stops receiving pushes
    if (M.state.email && auth.currentUser) {
      try {
        await db.collection('push_tokens').doc(`${M.state.email}__${M.getDeviceId()}`).delete();
      } catch (e) {}
    }
    stopOwnAccessListener();
    M.clearListeners();
    if (M.closeChatOverlay) M.closeChatOverlay();
    if (M.closeBirthdayModal) M.closeBirthdayModal();
    try {
      ['relashon_m_cache_v17', 'relashon_verified_uid', 'relashon_verified_role', 'relashon_cloud_url', 'relashon_fcm_registered'].forEach(k => localStorage.removeItem(k));
    } catch (e) {}
    M.state.role = null;
    M.state.email = '';
    M.state.displayName = '';
    M.state.myProfile = null;
    M.state.isSuperAdmin = false;
    M.state.isDelegatedAdmin = false;
    M.state.myAdminRequestStatus = '';
    M.state.fcmToken = '';
    M.state.cloudUrl = '';
    M.state.viewerSyncUrl = '';
    M.state.contacts = [];
    M.state.events = [];
    M.state.tasks = [];
    M.state.rsvpOverrides = {};
    M.state.rsvpChangeRequests = [];
    M.state.accessRequests = [];
    M.state.siteIdeas = [];
    M.state.profiles = {};
    M.state.chatUnreadCount = 0;
    M.applyOpsModeUI(false);
    document.body.classList.remove('is-admin', 'is-viewer');
    M.bumpDataVersion();
    M.closeDrawer();
    M.closeSheet();
    await auth.signOut();
    showAuthState('login');
  };

  // ==================== NAVIGATION, HEADER, DRAWER & SHEETS ====================
  M.refreshUserHeader = function () {
    const name = M.state.displayName || M.state.email.split('@')[0] || 'משתמש';
    const roleLbl = M.state.isSuperAdmin
      ? (M.state.role === 'admin' ? '👑 מנהל ראשי (רל״ש)' : '👁️ תצוגת צופה (מנהל ראשי)')
      : (M.state.role === 'admin' ? '👑 מצב ניהול זמני' : '👁️ צופה מאושר');
    const dName = document.getElementById('mDrawerName');
    const dRole = document.getElementById('mDrawerRole');
    const dAv = document.getElementById('mDrawerAvatar');
    if (dName) dName.textContent = name;
    if (dRole) dRole.textContent = roleLbl;
    if (dAv) {
      const av = M.safeAvatarUrl(M.state.myProfile && M.state.myProfile.avatarData);
      if (av) {
        dAv.innerHTML = `<img src="${M.esc(av)}" alt="" />`;
      } else {
        dAv.textContent = name.charAt(0).toUpperCase() || '👤';
      }
    }
  };

  M.updateBadges = function () {
    const isAdmin = M.state.role === 'admin';
    const pendingRsvp = isAdmin ? M.state.rsvpChangeRequests.filter(r => r.status === 'pending').length : 0;
    const pendingAccess = M.state.isSuperAdmin
      ? M.state.accessRequests.filter(r => r.status === 'pending' || (r.status === 'approved' && r.adminRequestStatus === 'pending' && !r.adminGranted)).length
      : 0;
    const newIdeas = isAdmin ? M.state.siteIdeas.filter(i => i.status === 'new').length : 0;
    const chatUnread = M.state.chatUnreadCount || 0;

    const setBadge = (id, n) => {
      const el = document.getElementById(id);
      if (!el) return;
      if (n > 0) { el.textContent = n > 99 ? '99+' : String(n); el.classList.remove('hidden'); }
      else el.classList.add('hidden');
    };
    setBadge('mRsvpNavBadge', pendingRsvp);
    setBadge('mChatBadge', chatUnread);
    setBadge('mMenuBadge', pendingAccess + newIdeas);
  };

  const TAB_TITLES = {
    overview: ['רל״שון 187', 'חטיבת יהונתן • מסך ראשי'],
    calendar: ['יומן חטיבתי', 'לוח זמנים ואירועים'],
    rsvp: ['אישורי הגעה', 'מעקב התייצבות לדיונים'],
    tasks: ['משימות לשכה', 'ניהול שוטף ותדריכים'],
    phonebook: ['אלפון מפקדים', 'סגל חטיבת יהונתן 187'],
    templates: ['תבניות WhatsApp', 'בניית הודעות לשכה']
  };

  M.switchTab = function (tab, skipScroll) {
    if ((tab === 'tasks' || tab === 'templates') && M.state.role !== 'admin') {
      tab = 'overview';
    }
    M.state.activeTab = tab;
    document.querySelectorAll('.m-nav-item').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tab === tab);
    });
    const pair = TAB_TITLES[tab] || TAB_TITLES.overview;
    const hTitle = document.getElementById('mHeaderTitle');
    const hSub = document.getElementById('mHeaderSub');
    if (hTitle) hTitle.textContent = pair[0];
    if (hSub) hSub.textContent = M.state.role === 'viewer' ? `👁️ מצב צפייה • ${pair[1]}` : pair[1];

    M.renderCurrentView();
    if (!skipScroll) {
      const main = document.getElementById('mMain');
      if (main) main.scrollTop = 0;
    }
  };

  M.renderCurrentView = function () {
    const main = document.getElementById('mMain');
    if (!main || !M.state.role) return;
    const fn = M.renderers[M.state.activeTab];
    if (typeof fn === 'function') fn(main);
  };

  // ==================== SHEET & DRAWER WITH HARDWARE BACK ====================
  let _overlayStack = [];
  function pushOverlay(kind) {
    _overlayStack.push(kind);
    try { history.pushState({ relashonOverlay: kind }, ''); } catch (e) {}
  }

  M._sheetOnClose = null;
  M.openSheet = function (opts) {
    if (M._sheetOnClose) {
      const prevCb = M._sheetOnClose;
      M._sheetOnClose = null;
      try { prevCb(); } catch (e) {}
    }
    const bd = document.getElementById('mSheetBackdrop');
    const sh = document.getElementById('mSheet');
    const title = document.getElementById('mSheetTitle');
    const sub = document.getElementById('mSheetSub');
    const body = document.getElementById('mSheetBody');
    const foot = document.getElementById('mSheetFooter');
    title.textContent = opts.title || '';
    if (opts.sub) { sub.textContent = opts.sub; sub.classList.remove('hidden'); }
    else sub.classList.add('hidden');
    body.innerHTML = opts.html || '';
    body.scrollTop = 0;
    if (opts.footerHtml) { foot.innerHTML = opts.footerHtml; foot.classList.remove('hidden'); }
    else { foot.innerHTML = ''; foot.classList.add('hidden'); }

    M._sheetOnClose = typeof opts.onClose === 'function' ? opts.onClose : null;
    bd.classList.remove('hidden');
    sh.classList.remove('hidden');
    if (!_overlayStack.includes('sheet')) pushOverlay('sheet');
    if (typeof opts.onMount === 'function') opts.onMount(body, foot);
  };

  M.closeSheet = function () {
    document.getElementById('mSheetBackdrop').classList.add('hidden');
    document.getElementById('mSheet').classList.add('hidden');
    _overlayStack = _overlayStack.filter(x => x !== 'sheet');
    const cb = M._sheetOnClose;
    M._sheetOnClose = null;
    if (cb) try { cb(); } catch (e) {}
  };

  M.openDrawer = function () {
    if (typeof M.renderDrawerContent === 'function') M.renderDrawerContent();
    document.getElementById('mDrawerBackdrop').classList.remove('hidden');
    document.getElementById('mDrawer').classList.remove('hidden');
    if (!_overlayStack.includes('drawer')) pushOverlay('drawer');
  };

  M.closeDrawer = function () {
    document.getElementById('mDrawerBackdrop').classList.add('hidden');
    document.getElementById('mDrawer').classList.add('hidden');
    _overlayStack = _overlayStack.filter(x => x !== 'drawer');
  };

  M.registerOverlay = function (kind) {
    if (!_overlayStack.includes(kind)) pushOverlay(kind);
  };

  M.unregisterOverlay = function (kind) {
    _overlayStack = _overlayStack.filter(x => x !== kind);
  };

  // ==================== DARK MODE & OPS MODE ====================
  M.toggleDarkMode = function () {
    const isDark = document.documentElement.classList.toggle('dark');
    try { localStorage.setItem('relashon_dark_mode', isDark ? 'true' : 'false'); } catch (e) {}
    const btn = document.getElementById('mDrawerDarkBtn');
    if (btn) btn.textContent = isDark ? '☀️ מצב בהיר' : '🌙 מצב כהה';
  };

  M.applyOpsModeUI = function (active) {
    M.state.operationalMode = !!active;
    document.body.classList.toggle('ops-mode', !!active);
    const banner = document.getElementById('mOpsBanner');
    const exitBtn = document.getElementById('mOpsBannerExit');
    if (banner) banner.classList.toggle('hidden', !active);
    if (exitBtn) exitBtn.classList.toggle('hidden', M.state.role !== 'admin');
  };

  M.toggleOpsMode = async function () {
    if (M.state.role !== 'admin') return;
    const next = !M.state.operationalMode;
    M.applyOpsModeUI(next);
    await M.saveBureauData({ operationalMode: next });
    M.toast(next ? '🛡️ מצב חמ״ל הופעל לכלל המשתמשים' : 'מצב חמ״ל כובה');
  };

  // ==================== YONATAN GAME 2.0 LAZY LOADER ====================
  let _gameLoaded = false;
  let _gameLoading = null;
  function loadGameAndCall(fnName, args) {
    if (_gameLoaded && typeof window[fnName] === 'function') {
      return window[fnName].apply(window, args);
    }
    if (!_gameLoading) {
      _gameLoading = new Promise((resolve, reject) => {
        const sc = document.createElement('script');
        sc.src = './yonatan-game.js?v=' + APP_VERSION;
        sc.onload = () => { _gameLoaded = true; resolve(); };
        sc.onerror = reject;
        document.body.appendChild(sc);
      });
    }
    _gameLoading.then(() => {
      if (typeof window[fnName] === 'function') window[fnName].apply(window, args);
    }).catch(() => M.toast('שגיאה בטעינת המשחק'));
  }

  ['openYonatanGameModal', 'switchYonatanGameMode', 'startYonatanGame', 'closeYonatanGameModal', 'toggleYonatanGamePause', 'toggleYonatanGameSound', 'triggerYonatanGameUlt'].forEach(fn => {
    window[fn] = function () { return loadGameAndCall(fn, Array.prototype.slice.call(arguments)); };
  });

  // ==================== SERVICE WORKER & OFFLINE FIELD MODE ====================
  function initServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('./sw.js?v=' + APP_VERSION).then(reg => {
      M.swReg = reg;
      const showUpdate = worker => {
        M.swWaiting = worker;
        const b = document.getElementById('mSwUpdateBanner');
        if (b) b.classList.remove('hidden');
      };
      if (reg.waiting) showUpdate(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing;
        if (!nw) return;
        nw.addEventListener('statechange', () => {
          if (nw.state === 'installed' && navigator.serviceWorker.controller) showUpdate(nw);
        });
      });
    }).catch(() => {});

    navigator.serviceWorker.addEventListener('message', ev => {
      const d = ev && ev.data;
      if (d && d.type === 'RELASHON_NAVIGATE' && d.url) {
        M.handleDeepLinkUrl(d.url);
      }
    });

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (M._reloadingSw) return;
      M._reloadingSw = true;
      location.reload();
    });
  }

  M.forceAppUpdate = async function () {
    M._reloadingSw = true;
    M.toast('🚀 בודק ומוריד גרסה חדשה...', 4000);
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map(k => caches.delete(k)));
      }
    } catch (e) {}
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        for (const r of regs) {
          try { await r.update(); } catch (e) {}
          if (r.waiting) {
            try { r.waiting.postMessage({ type: 'SKIP_WAITING' }); } catch (e) {}
          }
        }
      }
    } catch (e) {}
    const url = new URL(location.href);
    url.searchParams.set('_upd', String(Date.now()));
    location.replace(url.toString());
  };

  function updateOfflineBanner() {
    const b = document.getElementById('mOfflineBanner');
    const t = document.getElementById('mOfflineText');
    if (!b) return;
    if (!navigator.onLine) {
      const hhmm = M.state.lastSyncedAt ? M.formatIsoClockIl(M.state.lastSyncedAt) : '';
      t.textContent = `📡 מצב שטח לא מקוון — מציג אלפון ולו״ז שמורים${hhmm ? ' • עודכן ' + hhmm : ''}`;
      b.classList.remove('hidden');
    } else {
      b.classList.add('hidden');
    }
  }

  // ==================== BOOTSTRAP DOM WIRING ====================
  function bootstrap() {
    M.state.calDate = M.getTodayIsoIl();
    initServiceWorker();
    updateOfflineBanner();
    window.addEventListener('online', () => {
      updateOfflineBanner();
      if (M.state.role) {
        M.toast('חזרת לחיבור — מסנכרן נתונים...');
        M.syncLiveFromAppsScript(false);
      }
    });
    window.addEventListener('offline', updateOfflineBanner);
    window.addEventListener('orientationchange', () => {
      setTimeout(() => window.dispatchEvent(new Event('resize')), 180);
    });
    document.addEventListener('keydown', ev => {
      if (ev.key !== 'Escape') return;
      const gm = document.getElementById('yonatanGameModal');
      if (gm && !gm.classList.contains('hidden') && window.closeYonatanGameModal) {
        window.closeYonatanGameModal();
      } else if (document.getElementById('mBirthdayModal') && M.closeBirthdayModal) {
        M.closeBirthdayModal();
      } else {
        const sh = document.getElementById('mSheet');
        const dr = document.getElementById('mDrawer');
        const ch = document.getElementById('mChatOverlay');
        if (sh && !sh.classList.contains('hidden')) M.closeSheet();
        else if (dr && !dr.classList.contains('hidden')) M.closeDrawer();
        else if (ch && !ch.classList.contains('hidden') && M.closeChatOverlay) M.closeChatOverlay();
      }
    });

    // Hardware Back Button support (handles game modal, birthday modal, sheet, drawer, and in-chat room back)
    window.addEventListener('popstate', () => {
      const gm = document.getElementById('yonatanGameModal');
      if (gm && !gm.classList.contains('hidden') && window.closeYonatanGameModal) {
        window.closeYonatanGameModal();
      } else if (document.getElementById('mBirthdayModal') && M.closeBirthdayModal) {
        M.closeBirthdayModal();
      } else if (!document.getElementById('mSheet').classList.contains('hidden')) {
        M.closeSheet();
      } else if (!document.getElementById('mDrawer').classList.contains('hidden')) {
        M.closeDrawer();
      } else if (!document.getElementById('mChatOverlay').classList.contains('hidden')) {
        if (M.handleChatBack && M.handleChatBack()) return;
        if (M.closeChatOverlay) M.closeChatOverlay();
      }
    });

    const brandBtn = document.getElementById('mHeaderBrand');
    if (brandBtn) brandBtn.addEventListener('click', () => M.openEmblemSheet && M.openEmblemSheet());

    // Auth controls
    document.getElementById('mAuthCrestBtn').addEventListener('click', () => window.openYonatanGameModal('defense'));
    document.getElementById('mAuthSwitchDesktopBtn').addEventListener('click', () => {
      try { sessionStorage.setItem('relashon_force_desktop', '1'); } catch (e) {}
      location.href = './index.html?desktop=1';
    });
    const authUpdBtn = document.getElementById('mAuthForceUpdateBtn');
    if (authUpdBtn) authUpdBtn.addEventListener('click', () => M.forceAppUpdate());

    document.getElementById('mGoogleSignInBtn').addEventListener('click', async () => {
      showAuthState('login');
      try {
        await auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL);
        const provider = new firebase.auth.GoogleAuthProvider();
        provider.setCustomParameters({ prompt: 'select_account' });
        await auth.signInWithPopup(provider);
      } catch (e) {
        const code = e && e.code ? e.code : '';
        if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
          showAuthState('login', 'חלון Google נחסם באפליקציית מסך הבית — התחבר עם אימייל וסיסמה למטה (או לחץ "שכחתי / הגדר סיסמה").');
        } else if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
          showAuthState('login', 'שגיאה בכניסה עם Google. נסה שוב או התחבר עם אימייל וסיסמה.');
        }
      }
    });

    document.getElementById('mTogglePassBtn').addEventListener('click', () => {
      const inp = document.getElementById('mLoginPass');
      inp.type = inp.type === 'password' ? 'text' : 'password';
    });

    document.getElementById('mEmailLoginForm').addEventListener('submit', async e => {
      e.preventDefault();
      const email = document.getElementById('mLoginEmail').value.trim();
      const pass = document.getElementById('mLoginPass').value;
      if (!email || !pass) return;
      showAuthState('loading');
      try {
        await auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL);
        await auth.signInWithEmailAndPassword(email, pass);
      } catch (err) {
        showAuthState('login', 'אימייל או סיסמה שגויים. ניתן ללחוץ על "שכחתי / הגדר סיסמה".');
      }
    });

    document.getElementById('mResetPassBtn').addEventListener('click', async () => {
      const email = document.getElementById('mLoginEmail').value.trim();
      if (!email) {
        showAuthState('login', 'הזן תחילה את כתובת האימייל שלך בשדה למעלה.');
        return;
      }
      try {
        await auth.sendPasswordResetEmail(email);
      } catch (err) {
        // Intentionally suppress user-enumeration errors
      }
      showAuthState('login', '', 'אם הכתובת רשומה במערכת, נשלח אליה קישור להגדרת/איפוס סיסמה (בדוק גם בתיקיית הספאם).');
    });

    document.getElementById('mRecheckApprovalBtn').addEventListener('click', () => {
      if (auth.currentUser) resolveUserRole(auth.currentUser);
    });
    document.getElementById('mPendingSignOutBtn').addEventListener('click', () => M.signOut());

    // App shell controls
    document.querySelectorAll('.m-nav-item').forEach(btn => {
      btn.addEventListener('click', () => M.switchTab(btn.dataset.tab));
    });
    document.getElementById('mMenuBtn').addEventListener('click', () => M.openDrawer());
    document.getElementById('mDrawerClose').addEventListener('click', () => M.closeDrawer());
    document.getElementById('mDrawerBackdrop').addEventListener('click', () => M.closeDrawer());
    document.getElementById('mSheetClose').addEventListener('click', () => M.closeSheet());
    document.getElementById('mSheetBackdrop').addEventListener('click', () => M.closeSheet());
    document.getElementById('mSyncBtn').addEventListener('click', () => M.syncLiveFromAppsScript(true));
    document.getElementById('mOpsToggleBtn').addEventListener('click', () => M.toggleOpsMode());
    document.getElementById('mOpsBannerExit').addEventListener('click', () => M.toggleOpsMode());
    document.getElementById('mQuickSearchBtn').addEventListener('click', () => M.openQuickSearch && M.openQuickSearch());
    const notifBtn = document.getElementById('mNotifBtn');
    if (notifBtn) notifBtn.addEventListener('click', () => M.openNotifGuideSheet && M.openNotifGuideSheet());
    M.updateNotifBellDot = function () {
      const dot = document.getElementById('mNotifDot');
      if (!dot) return;
      const active = ('Notification' in window) && Notification.permission === 'granted' && (!!M.state.fcmToken || localStorage.getItem('relashon_fcm_registered') === '1');
      dot.classList.toggle('hidden', active);
    };
    M.updateNotifBellDot();
    document.getElementById('mChatBtn').addEventListener('click', () => M.openChatOverlay && M.openChatOverlay());
    document.getElementById('mLiveAlertClose').addEventListener('click', () => document.getElementById('mLiveAlert').classList.add('hidden'));
    document.getElementById('mLiveAlertClick').addEventListener('click', () => {
      document.getElementById('mLiveAlert').classList.add('hidden');
      if (M.alertAction) M.alertAction();
    });
    document.getElementById('mSwReloadBtn').addEventListener('click', () => M.forceAppUpdate());
    const retAdmBtn = document.getElementById('mReturnAdminBtn');
    if (retAdmBtn) retAdmBtn.addEventListener('click', () => M.toggleSuperAdminMode());

    const darkBtn = document.getElementById('mDrawerDarkBtn');
    darkBtn.textContent = document.documentElement.classList.contains('dark') ? '☀️ מצב בהיר' : '🌙 מצב כהה';
    darkBtn.addEventListener('click', () => M.toggleDarkMode());
    document.getElementById('mDrawerDesktopBtn').addEventListener('click', () => {
      try { sessionStorage.setItem('relashon_force_desktop', '1'); } catch (e) {}
      location.href = './index.html?desktop=1';
    });
    document.getElementById('mDrawerSignOutBtn').addEventListener('click', () => M.signOut());

    // Start Auth Listener
    auth.onAuthStateChanged(user => {
      if (!user) {
        M.clearListeners();
        showAuthState('login');
      } else {
        resolveUserRole(user);
      }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootstrap);
  else bootstrap();
})();
