/* ==========================================================================
   Relashon 187 — Mobile Core Views (v17.0.0)
   Tabs: Overview, Calendar, RSVP, Phonebook, Tasks + their Bottom Sheets.
   ========================================================================== */

(function () {
  'use strict';
  const M = window.M;
  if (!M) return;

  // Smooth debounced search helper that preserves exact caret position & avoids IME drops
  let _searchDebounce = null;
  function bindDebouncedSearch(inputEl, inputId, setter) {
    if (!inputEl) return;
    inputEl.addEventListener('input', () => {
      const val = inputEl.value;
      const selStart = inputEl.selectionStart;
      const selEnd = inputEl.selectionEnd;
      setter(val);
      clearTimeout(_searchDebounce);
      _searchDebounce = setTimeout(() => {
        M.renderCurrentView();
        const el = document.getElementById(inputId);
        if (el) {
          el.focus({ preventScroll: true });
          try { el.setSelectionRange(selStart ?? el.value.length, selEnd ?? el.value.length); } catch (e) {}
        }
      }, 110);
    });
  }

  // ==================== SHARED EVENT CARD RENDERER ====================
  function renderEventCardHtml(ev) {
    const cat = M.classifyEvent(ev);
    const timeStart = ev.allDay ? 'כל היום' : M.formatIsoClockIl(ev.start);
    const timeEnd = ev.allDay ? '' : M.formatIsoClockIl(ev.end);
    const zoom = M.extractZoomUrl(ev);
    const atts = M.unifyAttendees(ev);
    const acc = atts.filter(a => a.status === 'accepted').length;
    return `
      <button type="button" class="m-ev-card cat-${M.esc(cat)}" data-open-ev="${M.esc(ev.id)}">
        <div class="m-ev-time">
          <strong>${M.esc(timeStart)}</strong>
          ${timeEnd ? `<span>${M.esc(timeEnd)}</span>` : ''}
        </div>
        <div class="m-ev-body">
          <div class="m-ev-title">${M.esc(ev.summary || 'אירוע ללא כותרת')}</div>
          <div class="m-ev-meta">
            ${ev.location ? `<span>📍 ${M.esc(ev.location)}</span>` : ''}
            ${zoom ? `<span class="m-tag m-tag-blue">🎥 Zoom</span>` : ''}
            ${atts.length ? `<span class="m-tag m-tag-emerald">✓ ${acc}/${atts.length}</span>` : ''}
          </div>
        </div>
      </button>`;
  }

  function wireEventCards(root) {
    root.querySelectorAll('[data-open-ev]').forEach(btn => {
      btn.addEventListener('click', () => M.openEventSheet(btn.dataset.openEv));
    });
  }

  // ==================== 1. OVERVIEW TAB ====================
  M.renderers.overview = function (main) {
    const s = M.state;
    const isAdmin = s.role === 'admin';
    const today = M.getTodayIsoIl();
    const hour = Number(M.getNowClockIl().split(':')[0] || 12);
    const firstName = String(s.displayName || '').split(' ')[0] || 'מפקד';
    const isNightOwl = window.RelashonFX && typeof window.RelashonFX.isNightOwlHour === 'function' && window.RelashonFX.isNightOwlHour();
    const greetLine = isNightOwl
      ? window.RelashonFX.getNightOwlGreeting(firstName)
      : `${hour < 12 ? 'בוקר טוב' : hour < 17 ? 'צהריים טובים' : hour < 21 ? 'ערב טוב' : 'לילה טוב'}, ${firstName} 👋`;
    const isWarmOn = window.RelashonFX && typeof window.RelashonFX.isWarmNightOn === 'function' && window.RelashonFX.isWarmNightOn();
    const owlBadge = (isNightOwl || isWarmOn)
      ? `<button type="button" class="r187-owl-pill ${isWarmOn ? '' : 'm-ops-hide'}" id="mOvNightOwlBtn">${isWarmOn ? '🕯️ תאורה חמה פעילה • כבה ✕' : '🦉 תאורה חמה לעיניים'}</button>`
      : '';

    const todayEvs = s.events
      .filter(ev => M.getEventDateIso(ev) === today)
      .sort((a, b) => String(a.start).localeCompare(String(b.start)));

    const nowMs = Date.now();
    const upcomingWithAtts = s.events
      .filter(ev => {
        const d = M.getEventDateIso(ev);
        if (d < today) return false;
        if (!ev.allDay && ev.end && new Date(ev.end).getTime() < nowMs) return false;
        return M.isRelevantRsvpEvent(ev);
      })
      .sort((a, b) => String(a.start).localeCompare(String(b.start)));

    const nextMeeting = upcomingWithAtts[0] || null;
    const nextAtts = nextMeeting ? M.unifyAttendees(nextMeeting) : [];
    const nextAcc = nextAtts.filter(a => a.status === 'accepted').length;
    const nextDec = nextAtts.filter(a => a.status === 'declined' || a.status === 'tentative').length;
    const nextPct = nextAtts.length ? Math.round((nextAcc / nextAtts.length) * 100) : 0;

    const pendingTasks = isAdmin ? s.tasks.filter(t => !t.completed).length : 0;
    const activeDailyToday = isAdmin ? s.tasks.filter(t => !t.completed && M.isDailyAutoTask(t)) : [];
    const pendingRsvpReqs = isAdmin ? s.rsvpChangeRequests.filter(r => r.status === 'pending').length : 0;
    const conflicts = M.detectConflicts();

    // Upcoming birthday (next 14 days)
    const bdayLimit = M.addDaysIso(today, 14);
    const nextBday = s.events
      .filter(ev => M.classifyEvent(ev) === 'birthday')
      .filter(ev => { const d = M.getEventDateIso(ev); return d >= today && d <= bdayLimit; })
      .sort((a, b) => String(a.start).localeCompare(String(b.start)))[0] || null;

    const dow = M.getDayOfWeekIso(today);
    const shabbatBadge = (dow === 4 || dow === 5)
      ? '<button type="button" class="m-shabbat-btn m-ops-hide" id="mOvShabbatBtn">🕯️ אוטוטו שבת ☕</button>'
      : '';

    const showTicker = localStorage.getItem('relashon_show_ticker') !== 'false';
    const tickerParts = [
      `📅 ${M.formatHeDate(today)} (${M.getHebrewCalendarDate(today)})`,
      `📌 ${todayEvs.length} אירועים ביומן היום`,
      nextMeeting ? `✅ הדיון הקרוב: ${nextMeeting.summary} (${nextAcc}/${nextAtts.length} אישרו)` : null,
      isAdmin && pendingTasks ? `📋 ${pendingTasks} משימות לשכה פתוחות` : null,
      nextBday ? `🎂 יום הולדת קרוב: ${M.cleanBirthdayName(nextBday.summary) || nextBday.summary}` : null
    ].filter(Boolean).join('   •   ');

    main.innerHTML = `
      <div class="m-stack">
        <!-- Running Daily Ticker (like desktop) -->
        ${showTicker ? `
          <div class="m-ticker-bar m-ops-hide">
            <span class="m-ticker-pill">עדכון חי</span>
            <div class="m-ticker-viewport"><div class="m-ticker-track">${M.esc(tickerParts)}</div></div>
          </div>` : ''}

        <!-- Hero -->
        <section class="m-hero">
          <div class="m-hero-top">
            <div>
              <h1 class="m-hero-greet">${M.esc(greetLine)}</h1>
              <div class="m-hero-date">${M.esc(M.formatHeDate(today))}</div>
              <div class="m-hero-date" style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:2px">${M.esc(M.getHebrewCalendarDate(today))} ${shabbatBadge} ${owlBadge}</div>
            </div>
            <div class="m-hero-clock" id="mOverviewClock">${M.esc(M.getNowClockIl())}</div>
          </div>
          <div class="m-hero-actions">
            <button type="button" class="m-hero-btn" id="mOvQuickSearch">🔍 חיפוש מהיר</button>
            <button type="button" class="m-hero-btn" id="mOvPrintBrief">🖨️ תדריך PDF</button>
            <button type="button" class="m-hero-btn m-ops-hide" id="mOvStickies">📌 פתקיות</button>
            ${conflicts.length ? `<button type="button" class="m-hero-btn" id="mOvConflicts">⚠️ ${conflicts.length} חפיפות</button>` : ''}
            ${isAdmin ? `<button type="button" class="m-hero-btn" id="mOvTemplates">💬 תבניות WA</button>` : ''}
            ${isAdmin ? `<button type="button" class="m-hero-btn" id="mOvDailyBrief">☀️ תדריך בוקר</button>` : ''}
          </div>
        </section>

        <!-- Pending Admin RSVP Change Requests Alert -->
        ${pendingRsvpReqs > 0 ? `
          <button type="button" class="m-card m-card-tight m-row-between" id="mOvRsvpReqAlert" style="border-color:var(--amber);background:var(--amber-soft);text-align:right">
            <div>
              <strong>📋 ${pendingRsvpReqs} בקשות שינוי אישור הגעה ממתינות</strong>
              <div class="m-subtle">לחץ לאישור או דחייה במסך אישורי הגעה</div>
            </div>
            <span class="m-tag m-tag-amber">טפל ←</span>
          </button>
        ` : ''}

        <!-- KPI Strip -->
        <div class="m-kpi-grid">
          <button type="button" class="m-kpi" data-go-tab="calendar">
            <div class="m-kpi-val" style="color:var(--primary)">${todayEvs.length}</div>
            <div class="m-kpi-lbl">אירועים היום</div>
          </button>
          <button type="button" class="m-kpi ${isAdmin ? 'kpi-amber' : 'kpi-emerald'}" data-go-tab="${isAdmin ? 'tasks' : 'rsvp'}">
            <div class="m-kpi-val" style="color:${isAdmin ? 'var(--amber)' : 'var(--emerald)'}">${isAdmin ? pendingTasks : (nextAtts.length ? nextPct + '%' : '—')}</div>
            <div class="m-kpi-lbl">${isAdmin ? 'משימות פתוחות' : 'התייצבות קרובה'}</div>
          </button>
          <button type="button" class="m-kpi kpi-emerald" data-go-tab="phonebook">
            <div class="m-kpi-val" style="color:var(--emerald)">${s.contacts.length}</div>
            <div class="m-kpi-lbl">אנשי סגל</div>
          </button>
        </div>

        <!-- Active Daily Task Highlight (Admin) -->
        ${activeDailyToday.length ? `
          <button type="button" class="m-daily-task-card" id="mOvGoDailyTasks" style="text-align:right">
            <div class="m-row-between">
              <span class="m-daily-banner-pill">🔄 משימה יומית להיום (${activeDailyToday.length})</span>
              <span class="m-subtle">נמחקת אוטומטית בחצות ←</span>
            </div>
            <strong style="font-size:14.5px">${M.esc(activeDailyToday[0].title)}</strong>
          </button>` : ''}

        <!-- Viewer Open Schedules In Progress (Read-Only) -->
        ${!isAdmin ? (() => {
          const WF = window.RelashonScheduleWF;
          if (!WF) return '';
          const openList = (Array.isArray(s.openSchedules) && s.openSchedules.length)
            ? s.openSchedules
            : (s.isSuperAdmin ? WF.buildPublicOpenSchedules(s.tasks) : []);
          return `
            <section class="m-card m-stack-sm">
              <div class="m-card-header" style="margin-bottom:4px">
                <h2 class="m-section-title">📅 לו״זים פתוחים בטיפול (${openList.length})</h2>
                <span class="m-tag m-tag-blue">👁️ סטטוס חי</span>
              </div>
              ${openList.length ? `<div class="m-stack-sm">${openList.map((it, idx) => {
                const meta = WF.getStageMeta(it.stage);
                const pct = WF.computeProgress({ stage: it.stage });
                const isConflict = meta.branch === 'conflict';
                return `
                  <button type="button" class="m-sw-card ${isConflict ? 'is-conflict' : ''}" style="text-align:right;width:100%" data-vsw-idx="${idx}">
                    <div class="m-sw-card-btn">
                      <div class="m-row-wrap" style="gap:5px;margin-bottom:4px">
                        <span class="m-tag ${isConflict ? 'm-tag-red' : 'm-tag-blue'}">${meta.icon} ${M.esc(meta.title)}</span>
                        ${it.round > 1 ? `<span class="m-tag m-tag-amber">🔁 סבב ${it.round}</span>` : ''}
                      </div>
                      <div class="m-task-title" style="margin:0 0 3px">${M.esc(it.title)}</div>
                      <div class="m-subtle" style="margin-bottom:7px">
                        ${it.targetOfficer ? `🎖️ ${M.esc(it.targetOfficer)}` : ''}${it.proposedDate ? ` • 📅 ${M.esc(WF.formatDateShort(it.proposedDate))} ${M.esc(it.proposedStartTime || '')}` : ''}${it.location ? ` • 📍 ${M.esc(it.location)}` : ''}
                      </div>
                      <div class="m-sw-bar"><div class="m-sw-bar-fill ${isConflict ? 'conflict' : ''}" style="width:${pct}%"></div></div>
                    </div>
                  </button>`;
              }).join('')}</div>`
              : `<div class="m-subtle" style="text-align:center;padding:8px 0">🎉 אין כרגע לו״זים פתוחים בטיפול — הכל מתואם!</div>`}
            </section>`;
        })() : ''}

        <!-- Today's Agenda -->
        <section class="m-card">
          <div class="m-card-header">
            <h2 class="m-section-title">📅 יומן החטיבה • היום</h2>
            <button type="button" class="m-btn m-btn-primary-soft m-btn-xs" data-go-tab="calendar">ליומן המלא</button>
          </div>
          ${todayEvs.length ? `<div class="m-stack-sm">${todayEvs.map(renderEventCardHtml).join('')}</div>`
            : `<div class="m-empty"><div class="m-empty-ico">🌤️</div><strong>יום שקט ביומן</strong>אין אירועים מתוכננים להיום</div>`}
        </section>

        <!-- Next Meeting RSVP Widget -->
        ${nextMeeting ? `
          <section class="m-card">
            <div class="m-card-header">
              <h2 class="m-section-title">✅ הדיון הקרוב ואישורי הגעה</h2>
              <button type="button" class="m-btn m-btn-emerald-soft m-btn-xs" id="mOvOpenNextRsvp">פתח אישורים</button>
            </div>
            <div class="m-stack-sm">
              <div style="font-weight:800;font-size:15px">${M.esc(nextMeeting.summary)}</div>
              <div class="m-subtle">${M.esc(M.formatHeShort(M.getEventDateIso(nextMeeting)))} • ${M.esc(M.formatIsoClockIl(nextMeeting.start))}${nextMeeting.location ? ' • ' + M.esc(nextMeeting.location) : ''}</div>
              <div class="m-row-between" style="font-size:12.5px;font-weight:700">
                <span style="color:var(--emerald)">✓ ${nextAcc} אישרו (${nextPct}%)</span>
                <span style="color:var(--text-3)">⏳ ${nextAtts.length - nextAcc - nextDec} ממתינים</span>
                <span style="color:var(--red)">✗ ${nextDec} דחו</span>
              </div>
              <div class="m-progress">
                <div class="m-progress-green" style="width:${(nextAcc / nextAtts.length) * 100}%"></div>
                <div class="m-progress-red" style="width:${(nextDec / nextAtts.length) * 100}%"></div>
              </div>
            </div>
          </section>
        ` : ''}

        <!-- Upcoming Birthday Callout (Clickable -> Opens Balloon & Fireworks Card!) -->
        ${nextBday ? `
          <button type="button" class="m-card m-ops-hide" id="mOvBdayCard" style="border-color:var(--pink);background:linear-gradient(135deg, var(--pink-soft), rgba(168,85,247,0.12));text-align:right;width:100%">
            <div class="m-row-between">
              <div>
                <div style="font-weight:800;font-size:14.5px;color:var(--pink)">🎂🎈 יום הולדת קרוב — לחץ לחגיגה!</div>
                <div style="font-weight:800;font-size:15.5px;margin-top:3px">${M.esc(M.cleanBirthdayName(nextBday.summary) || nextBday.summary)}</div>
                <div class="m-subtle">${M.esc(M.formatHeDate(M.getEventDateIso(nextBday)))}</div>
              </div>
              <span class="m-btn m-btn-primary m-btn-sm" style="background:linear-gradient(135deg,#ec4899,#8b5cf6)">🎉 חגוג</span>
            </div>
          </button>
        ` : ''}
      </div>
    `;

    wireEventCards(main);
    main.querySelectorAll('[data-go-tab]').forEach(b => b.addEventListener('click', () => M.switchTab(b.dataset.goTab)));
    const qs = main.querySelector('#mOvQuickSearch'); if (qs) qs.addEventListener('click', () => M.openQuickSearch && M.openQuickSearch());
    const pr = main.querySelector('#mOvPrintBrief'); if (pr) pr.addEventListener('click', () => M.openPrintCommandBrief && M.openPrintCommandBrief('day'));
    const st = main.querySelector('#mOvStickies'); if (st) st.addEventListener('click', () => M.openStickyNotesSheet && M.openStickyNotesSheet());
    const sh = main.querySelector('#mOvShabbatBtn'); if (sh) sh.addEventListener('click', () => { M.playChime(); M.toast('🕯️ שבת שלום ומבורכת לחטיבת יהונתן 187! ☕'); });
    const owl = main.querySelector('#mOvNightOwlBtn'); if (owl) owl.addEventListener('click', () => { if (window.RelashonFX) { window.RelashonFX.toggleWarmNight(); M.renderCurrentView(); } });
    const cf = main.querySelector('#mOvConflicts'); if (cf) cf.addEventListener('click', () => M.openConflictsSheet());
    const tp = main.querySelector('#mOvTemplates'); if (tp) tp.addEventListener('click', () => M.switchTab('templates'));
    const dbBtn = main.querySelector('#mOvDailyBrief'); if (dbBtn) dbBtn.addEventListener('click', () => M.triggerDailyBriefingTask(true));
    const goDaily = main.querySelector('#mOvGoDailyTasks'); if (goDaily) goDaily.addEventListener('click', () => M.switchTab('tasks'));
    const reqAlert = main.querySelector('#mOvRsvpReqAlert'); if (reqAlert) reqAlert.addEventListener('click', () => M.switchTab('rsvp'));
    const nextRsvp = main.querySelector('#mOvOpenNextRsvp');
    if (nextRsvp && nextMeeting) nextRsvp.addEventListener('click', () => { s.rsvpEventId = nextMeeting.id; M.switchTab('rsvp'); });
    const bdayCard = main.querySelector('#mOvBdayCard');
    if (bdayCard && nextBday) bdayCard.addEventListener('click', () => M.openBirthdayModal && M.openBirthdayModal(nextBday));

    // Viewer Read-Only Open Schedule Details Sheet
    main.querySelectorAll('[data-vsw-idx]').forEach(b => b.addEventListener('click', () => {
      const WF = window.RelashonScheduleWF;
      if (!WF) return;
      const openList = (Array.isArray(s.openSchedules) && s.openSchedules.length)
        ? s.openSchedules
        : (s.isSuperAdmin ? WF.buildPublicOpenSchedules(s.tasks) : []);
      const it = openList[Number(b.dataset.vswIdx)];
      if (!it) return;
      const meta = WF.getStageMeta(it.stage);
      const curNum = meta.num;
      const isConflict = meta.branch === 'conflict';
      const linkedEv = it.linkedEventId ? s.events.find(e => e && e.id === it.linkedEventId) : null;
      M.openSheet({
        title: `📅 ${it.title}`,
        sub: `👁️ מעקב שלבים (צפייה בלבד) • ${it.targetOfficer || ''}`,
        html: `
          <div class="m-stack">
            <div class="m-card m-card-tight m-stack-sm">
              <div class="m-row-wrap" style="gap:5px">
                <span class="m-tag ${isConflict ? 'm-tag-red' : 'm-tag-blue'}">${meta.icon} ${M.esc(meta.title)}</span>
                ${it.round > 1 ? `<span class="m-tag m-tag-amber">🔁 סבב ${it.round}</span>` : ''}
              </div>
              ${it.proposedDate ? `<div class="m-subtle">📅 ${M.esc(WF.formatDateHe(it.proposedDate))}${it.proposedStartTime ? ` • ⏰ ${M.esc(it.proposedStartTime)}–${M.esc(it.proposedEndTime || '')}` : ''}</div>` : ''}
              ${it.location ? `<div class="m-subtle">📍 ${M.esc(it.location)}</div>` : ''}
              ${it.source ? `<div class="m-subtle">📨 גורם מזמן: ${M.esc(it.source)}</div>` : ''}
            </div>
            <div class="m-card m-card-tight m-stack-sm">
              <strong style="font-size:13px">מסלול השלבים:</strong>
              ${WF.MAIN_STEP_IDS.map((sid, idx) => {
                const sm = WF.STAGES[sid];
                const stepNum = idx + 1;
                const active = sid === it.stage || (sid === 'approval_decision' && isConflict);
                const done = stepNum < curNum;
                const lbl = (sid === 'approval_decision' && isConflict) ? meta.title : sm.title;
                return `<div class="m-row" style="gap:8px;padding:6px 8px;border-radius:10px;background:${active ? (isConflict ? 'rgba(244,63,94,0.12)' : 'rgba(99,102,241,0.12)') : 'transparent'}">
                  <span style="font-size:15px">${done ? '✅' : active ? meta.icon : '⚪'}</span>
                  <span style="font-size:13px;font-weight:${active ? '800' : done ? '700' : '500'};opacity:${done || active ? '1' : '0.55'}">${M.esc(lbl)}</span>
                </div>`;
              }).join('')}
            </div>
            ${linkedEv ? `<button type="button" class="m-btn m-btn-primary m-btn-full" id="mVswGoRsvp">🔗 צפה בדיון בעמודת אישורי הגעה</button>` : ''}
          </div>`,
        onMount(body) {
          const go = body.querySelector('#mVswGoRsvp');
          if (go && linkedEv) go.addEventListener('click', () => {
            M.closeSheet();
            M.state.rsvpMode = 'meetings';
            M.state.rsvpEventId = linkedEv.id;
            M.switchTab('rsvp');
          });
        }
      });
    }));
  };

  // ==================== 2. CALENDAR TAB ====================
  function getFilteredCalEvents() {
    const s = M.state;
    const today = M.getTodayIsoIl();
    const q = s.calSearch.trim().toLowerCase();
    return s.events.filter(ev => {
      if (!s.showPast && s.calView === 'agenda' && M.getEventDateIso(ev) < today) return false;
      if (s.calCat !== 'all' && M.classifyEvent(ev) !== s.calCat) return false;
      if (s.calPerson) {
        const pe = s.calPerson.toLowerCase();
        const inAtt = (ev.attendees || []).some(a => M.normEmail(a.email) === pe || String(a.displayName || '').toLowerCase().includes(pe));
        const inTxt = `${ev.summary || ''} ${ev.description || ''}`.toLowerCase().includes(pe);
        if (!inAtt && !inTxt) return false;
      }
      if (q) {
        const hay = `${ev.summary || ''} ${ev.location || ''} ${ev.description || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }).sort((a, b) => String(a.start).localeCompare(String(b.start)));
  }

  M.renderers.calendar = function (main) {
    const s = M.state;
    const isAdmin = s.role === 'admin';
    const today = M.getTodayIsoIl();
    if (!s.calDate) s.calDate = today;
    const allFiltered = getFilteredCalEvents();
    const conflicts = M.detectConflicts();

    // Build 14-day horizontal strip around selected date
    const stripStart = M.addDaysIso(s.calDate, -3);
    const evDatesSet = new Set(allFiltered.map(M.getEventDateIso));
    let stripHtml = '';
    for (let i = 0; i < 14; i++) {
      const iso = M.addDaysIso(stripStart, i);
      const dow = M.getDayOfWeekIso(iso);
      const cls = ['m-day-chip', iso === today ? 'today' : '', iso === s.calDate ? 'selected' : ''].join(' ');
      stripHtml += `
        <button type="button" class="${cls}" data-cal-day="${iso}">
          <span class="m-day-chip-dow">${M.HE_DAYS_SHORT[dow]}</span>
          <span class="m-day-chip-num">${Number(iso.slice(8, 10))}</span>
          <span class="m-day-chip-dot" style="opacity:${evDatesSet.has(iso) ? 1 : 0}"></span>
        </button>`;
    }

    // View body
    let viewHtml = '';
    if (s.calView === 'day') {
      const dayEvs = allFiltered.filter(ev => M.getEventDateIso(ev) === s.calDate);
      viewHtml = `
        <div class="m-row-between">
          <div style="font-weight:800;font-size:14.5px">${M.esc(M.formatHeDate(s.calDate))}</div>
          <div class="m-row">
            <button type="button" class="m-btn m-btn-soft m-btn-xs" id="mCalPrevDay">◀</button>
            <button type="button" class="m-btn m-btn-primary-soft m-btn-xs" id="mCalTodayBtn">היום</button>
            <button type="button" class="m-btn m-btn-soft m-btn-xs" id="mCalNextDay">▶</button>
          </div>
        </div>
        <div class="m-cal-strip">${stripHtml}</div>
        ${dayEvs.length
          ? `<div class="m-stack-sm">${dayEvs.map(renderEventCardHtml).join('')}</div>`
          : `<div class="m-card m-empty"><div class="m-empty-ico">📅</div><strong>אין אירועים ביום זה</strong>${isAdmin ? 'לחץ על "+ דיון חדש" להוספה' : ''}</div>`}
      `;
    } else if (s.calView === 'week') {
      const wkStart = M.getWeekStartIso(s.calDate);
      const wkEnd = M.addDaysIso(wkStart, 6);
      let daysHtml = '';
      for (let i = 0; i < 7; i++) {
        const iso = M.addDaysIso(wkStart, i);
        const evs = allFiltered.filter(ev => M.getEventDateIso(ev) === iso);
        daysHtml += `
          <div class="m-card m-card-tight">
            <div class="m-row-between" style="margin-bottom:${evs.length ? 8 : 0}px">
              <strong style="color:${iso === today ? 'var(--primary)' : 'var(--text)'}">${M.esc(M.formatHeDate(iso))}</strong>
              <span class="m-tag ${evs.length ? 'm-tag-blue' : 'm-tag-gray'}">${evs.length}</span>
            </div>
            ${evs.length ? `<div class="m-stack-sm">${evs.map(renderEventCardHtml).join('')}</div>` : ''}
          </div>`;
      }
      viewHtml = `
        <div class="m-row-between">
          <strong style="font-size:13.5px">${M.esc(M.formatHeShort(wkStart))} – ${M.esc(M.formatHeShort(wkEnd))}</strong>
          <div class="m-row">
            <button type="button" class="m-btn m-btn-soft m-btn-xs" id="mCalPrevWk">◀ שבוע</button>
            <button type="button" class="m-btn m-btn-primary-soft m-btn-xs" id="mCalTodayBtn">השבוע</button>
            <button type="button" class="m-btn m-btn-soft m-btn-xs" id="mCalNextWk">שבוע ▶</button>
          </div>
        </div>
        <div class="m-stack-sm">${daysHtml}</div>
      `;
    } else if (s.calView === 'month') {
      const [y, m] = s.calDate.split('-').map(Number);
      const firstIso = `${y}-${String(m).padStart(2, '0')}-01`;
      const startDow = M.getDayOfWeekIso(firstIso);
      const gridStart = M.addDaysIso(firstIso, -startDow);
      const byDayCount = new Map();
      allFiltered.forEach(ev => {
        const d = M.getEventDateIso(ev);
        byDayCount.set(d, (byDayCount.get(d) || 0) + 1);
      });
      let cells = M.HE_DAYS_SHORT.map(d => `<div class="m-month-dow">${d}</div>`).join('');
      for (let i = 0; i < 42; i++) {
        const iso = M.addDaysIso(gridStart, i);
        const inMonth = Number(iso.slice(5, 7)) === m;
        const cnt = byDayCount.get(iso) || 0;
        const dots = cnt ? `<div class="m-month-dots">${'<span class="m-month-dot"></span>'.repeat(Math.min(cnt, 4))}</div>` : '';
        cells += `
          <button type="button" class="m-month-cell ${inMonth ? '' : 'other-month'} ${iso === today ? 'today' : ''} ${iso === s.calDate ? 'selected' : ''}" data-cal-day="${iso}">
            <span class="m-mono" style="font-size:13px;font-weight:700">${Number(iso.slice(8, 10))}</span>
            ${dots}
          </button>`;
      }
      const selEvs = allFiltered.filter(ev => M.getEventDateIso(ev) === s.calDate);
      viewHtml = `
        <div class="m-row-between">
          <strong>${M.HE_MONTHS[m - 1]} ${y}</strong>
          <div class="m-row">
            <button type="button" class="m-btn m-btn-soft m-btn-xs" id="mCalPrevMo">◀</button>
            <button type="button" class="m-btn m-btn-primary-soft m-btn-xs" id="mCalTodayBtn">היום</button>
            <button type="button" class="m-btn m-btn-soft m-btn-xs" id="mCalNextMo">▶</button>
          </div>
        </div>
        <div class="m-month-grid">${cells}</div>
        <div class="m-stack-sm">
          <div class="m-subtle" style="font-weight:700">אירועים ב-${M.esc(M.formatHeDate(s.calDate))} (${selEvs.length}):</div>
          ${selEvs.length ? selEvs.map(renderEventCardHtml).join('') : '<div class="m-card m-subtle" style="text-align:center">אין אירועים בתאריך זה</div>'}
        </div>
      `;
    } else if (s.calView === 'agenda') {
      const grouped = new Map();
      allFiltered.slice(0, 120).forEach(ev => {
        const d = M.getEventDateIso(ev);
        if (!grouped.has(d)) grouped.set(d, []);
        grouped.get(d).push(ev);
      });
      const blocks = [];
      grouped.forEach((evs, d) => {
        blocks.push(`
          <div class="m-stack-sm">
            <div class="m-subtle" style="font-weight:800;color:${d === today ? 'var(--primary)' : 'var(--text-2)'}">${M.esc(M.formatHeDate(d))}</div>
            ${evs.map(renderEventCardHtml).join('')}
          </div>`);
      });
      viewHtml = blocks.length
        ? `<div class="m-stack">${blocks.join('')}</div>`
        : `<div class="m-card m-empty"><div class="m-empty-ico">📋</div><strong>אין אירועים תואמים לסינון</strong></div>`;
    } else if (s.calView === 'embed') {
      const cid = M.state.calendarId || '';
      viewHtml = cid ? `
        <div class="m-card m-stack-sm">
          <div class="m-row-between">
            <strong>תצוגת Google Calendar חיה</strong>
            <a class="m-btn m-btn-primary-soft m-btn-xs" href="https://calendar.google.com/calendar/u/0/r?cid=${encodeURIComponent(cid)}" target="_blank" rel="noopener noreferrer">פתח ב-Google ↗</a>
          </div>
          <iframe src="https://calendar.google.com/calendar/embed?src=${encodeURIComponent(cid)}&ctz=Asia%2FJerusalem&mode=AGENDA&hl=iw" style="width:100%;height:62dvh;border:0;border-radius:12px" loading="lazy"></iframe>
        </div>` : `
        <div class="m-card m-empty"><div class="m-empty-ico">📅</div><strong>טוען קישור ליומן החטיבתי...</strong>לחץ על כפתור הסנכרון למעלה.</div>`;
    }

    const personOpts = s.contacts.map(c => {
      const redact = !isAdmin && (c.redacted || M.isSeniorContact(c));
      const val = redact ? M.contactFullName(c) : (M.normEmail(c.email || c.workEmail) || M.contactFullName(c));
      const lbl = `${c.role ? c.role + ' — ' : ''}${M.contactFullName(c)}`;
      return `<option value="${M.esc(val)}" ${s.calPerson === val ? 'selected' : ''}>${M.esc(lbl)}</option>`;
    }).join('');

    main.innerHTML = `
      <div class="m-stack" style="padding-bottom:${isAdmin ? '68px' : '12px'}">
        <!-- View Switcher -->
        <div class="m-segment">
          ${[['day', 'יום'], ['week', 'שבוע'], ['month', 'חודש'], ['agenda', 'רשימה'], ['embed', 'Google']].map(([k, l]) =>
            `<button type="button" class="m-segment-btn ${s.calView === k ? 'active' : ''}" data-cal-view="${k}">${l}</button>`
          ).join('')}
        </div>

        <!-- Search & Tools Bar -->
        <div class="m-search-bar">
          <span class="m-search-ico">🔍</span>
          <input id="mCalSearch" type="search" placeholder="חפש אירוע, מיקום או נושא..." value="${M.esc(s.calSearch)}" />
          ${s.calSearch ? `<button type="button" class="m-search-clear" id="mCalClearSearch">✕</button>` : ''}
        </div>

        <!-- Category Pills -->
        <div class="m-pills">
          ${Object.entries(M.CAT_LABELS).map(([k, l]) =>
            `<button type="button" class="m-pill ${s.calCat === k ? 'active' : ''}" data-cal-cat="${k}">${l}</button>`
          ).join('')}
        </div>

        <!-- Quick Actions Row -->
        <div class="m-pills">
          ${conflicts.length ? `<button type="button" class="m-pill" style="background:var(--amber-soft);color:var(--amber);border-color:var(--amber)" id="mCalConflictsBtn">⚠️ ${conflicts.length} חפיפות</button>` : ''}
          <button type="button" class="m-pill" id="mCalJumpNextBtn">⏭️ קפוץ לקרוב</button>
          ${isAdmin ? `<button type="button" class="m-pill" id="mCalCopyWaBtn">💬 העתק יום ל-WA</button>` : ''}
          <button type="button" class="m-pill" id="mCalExportIcsBtn">📥 הורד .ICS</button>
          <button type="button" class="m-pill" id="mCalPrintBtn">🖨️ תדריך</button>
          <button type="button" class="m-pill ${s.showPast ? 'active' : ''}" id="mCalPastBtn">🗂️ כולל עבר</button>
        </div>

        <!-- Officer Filter -->
        <div class="m-field">
          <select id="mCalPersonSelect">
            <option value="">👤 סנן לפי מפקד (הכל)</option>
            ${personOpts}
          </select>
        </div>

        <!-- Active View -->
        ${viewHtml}
      </div>
      ${isAdmin ? `<button type="button" class="m-fab" id="mCalFabAdd">➕ דיון חדש</button>` : ''}
    `;

    wireEventCards(main);
    main.querySelectorAll('[data-cal-view]').forEach(b => b.addEventListener('click', () => { s.calView = b.dataset.calView; M.renderCurrentView(); }));
    main.querySelectorAll('[data-cal-cat]').forEach(b => b.addEventListener('click', () => { s.calCat = b.dataset.calCat; M.renderCurrentView(); }));
    main.querySelectorAll('[data-cal-day]').forEach(b => b.addEventListener('click', () => { s.calDate = b.dataset.calDay; M.renderCurrentView(); }));

    bindDebouncedSearch(main.querySelector('#mCalSearch'), 'mCalSearch', v => { s.calSearch = v; });
    const clr = main.querySelector('#mCalClearSearch');
    if (clr) clr.addEventListener('click', () => { s.calSearch = ''; M.renderCurrentView(); });
    const ps = main.querySelector('#mCalPersonSelect');
    if (ps) ps.addEventListener('change', () => { s.calPerson = ps.value; M.renderCurrentView(); });

    const on = (id, fn) => { const el = main.querySelector(id); if (el) el.addEventListener('click', fn); };
    on('#mCalPrevDay', () => { s.calDate = M.addDaysIso(s.calDate, -1); M.renderCurrentView(); });
    on('#mCalNextDay', () => { s.calDate = M.addDaysIso(s.calDate, 1); M.renderCurrentView(); });
    on('#mCalPrevWk', () => { s.calDate = M.addDaysIso(s.calDate, -7); M.renderCurrentView(); });
    on('#mCalNextWk', () => { s.calDate = M.addDaysIso(s.calDate, 7); M.renderCurrentView(); });
    on('#mCalPrevMo', () => { const [y, m] = s.calDate.split('-').map(Number); const nm = m === 1 ? 12 : m - 1; const ny = m === 1 ? y - 1 : y; s.calDate = `${ny}-${String(nm).padStart(2, '0')}-01`; M.renderCurrentView(); });
    on('#mCalNextMo', () => { const [y, m] = s.calDate.split('-').map(Number); const nm = m === 12 ? 1 : m + 1; const ny = m === 12 ? y + 1 : y; s.calDate = `${ny}-${String(nm).padStart(2, '0')}-01`; M.renderCurrentView(); });
    on('#mCalTodayBtn', () => { s.calDate = today; M.renderCurrentView(); });
    on('#mCalConflictsBtn', () => M.openConflictsSheet());
    on('#mCalPastBtn', () => { s.showPast = !s.showPast; M.renderCurrentView(); });
    on('#mCalExportIcsBtn', () => M.exportIcs(allFiltered, 'relashon-187-calendar.ics'));
    on('#mCalPrintBtn', () => M.openPrintCommandBrief && M.openPrintCommandBrief(s.calView === 'week' ? 'week' : 'day'));
    on('#mCalCopyWaBtn', () => M.copyText(M.buildDailyBriefingText(s.calDate), 'לו״ז היום הועתק לוואטסאפ ✓'));
    on('#mCalJumpNextBtn', () => {
      const next = allFiltered.find(ev => M.getEventDateIso(ev) >= today);
      if (next) { s.calDate = M.getEventDateIso(next); s.calView = 'day'; M.renderCurrentView(); M.toast('קפצנו ל: ' + next.summary); }
      else M.toast('לא נמצא אירוע קרוב תואם');
    });
    on('#mCalFabAdd', () => M.openNewEventSheet(s.calDate));
  };

  // Event Details Bottom Sheet
  M.openEventSheet = function (eventId) {
    const ev = M.state.events.find(e => e.id === eventId);
    if (!ev) return;
    const isAdmin = M.state.role === 'admin';
    const dIso = M.getEventDateIso(ev);
    const cat = M.classifyEvent(ev);
    const zoom = M.extractZoomUrl(ev);
    const atts = M.unifyAttendees(ev);
    const timeStr = ev.allDay ? 'כל היום' : `${M.formatIsoClockIl(ev.start)} – ${M.formatIsoClockIl(ev.end)}`;

    const attHtml = atts.length ? `
      <div class="m-stack-sm">
        <div class="m-row-between">
          <strong style="font-size:13.5px">👥 מוזמנים (${atts.length})</strong>
          <button type="button" class="m-btn m-btn-emerald-soft m-btn-xs" id="mEvGoRsvp">לאישורי הגעה ←</button>
        </div>
        ${atts.map(a => {
          const badge = a.status === 'accepted' ? '<span class="m-tag m-tag-emerald">✓ אישר</span>'
            : a.status === 'declined' ? '<span class="m-tag m-tag-red">✗ דחה</span>'
            : a.status === 'tentative' ? '<span class="m-tag m-tag-amber">👤 נציג</span>'
            : '<span class="m-tag m-tag-gray">⏳ ממתין</span>';
          return `<div class="m-row-between" style="padding:6px 0;border-bottom:1px solid var(--border)">
            <div>
              <div style="font-weight:700;font-size:13.5px">${M.esc(a.name)}${a.role ? ' <span class="m-subtle">(' + M.esc(a.role) + ')</span>' : ''}</div>
              ${a.comment ? `<div class="m-subtle">💬 ${M.esc(a.comment)}</div>` : ''}
            </div>
            ${badge}
          </div>`;
        }).join('')}
      </div>` : '';

    M.openSheet({
      title: ev.summary || 'פרטי אירוע',
      sub: `${M.formatHeDate(dIso)} • ${timeStr}`,
      html: `
        <div class="m-stack">
          <div class="m-row-wrap">
            <span class="m-tag m-tag-blue">${M.esc(M.CAT_LABELS[cat] || 'דיון')}</span>
            <span class="m-tag m-tag-gray">${M.esc(M.getHebrewCalendarDate(dIso))}</span>
          </div>
          ${cat === 'birthday' ? `<button type="button" class="m-btn m-btn-primary m-btn-full m-ops-hide" id="mEvOpenBdayBallons" style="background:linear-gradient(135deg,#ec4899,#8b5cf6)">🎂🎈 פתח כרטיס יום הולדת עם בלונים</button>` : ''}
          ${ev.location ? `<div class="m-card m-card-tight"><strong>📍 מיקום:</strong> ${M.esc(ev.location)}</div>` : ''}
          ${zoom ? `<a class="m-btn m-btn-primary m-btn-full" href="${M.esc(zoom)}" target="_blank" rel="noopener noreferrer">🎥 הצטרף לפגישת Zoom</a>` : ''}
          ${ev.description ? `<div class="m-card m-card-tight" style="white-space:pre-wrap;font-size:13.5px">${M.esc(ev.description)}</div>` : ''}
          <div class="m-row-wrap">
            <button type="button" class="m-btn m-btn-soft m-btn-sm" id="mEvIcsBtn">📥 הורד .ICS</button>
            <a class="m-btn m-btn-soft m-btn-sm" href="${M.esc(M.safeUrl(ev.htmlLink) || (M.state.calendarId ? 'https://calendar.google.com/calendar/u/0/r?cid=' + encodeURIComponent(M.state.calendarId) : 'https://calendar.google.com/calendar/u/0/r'))}" target="_blank" rel="noopener noreferrer">📅 Google Cal</a>
            ${isAdmin ? `<button type="button" class="m-btn m-btn-emerald-soft m-btn-sm" id="mEvWaBtn">💬 תזכורת WA</button>` : ''}
            ${!isAdmin ? `<button type="button" class="m-btn m-btn-amber-soft m-btn-sm" id="mEvReqRsvpBtn">📋 בקש שינוי סטטוס</button>` : ''}
            ${isAdmin ? `<button type="button" class="m-btn m-btn-danger-soft m-btn-sm" id="mEvDelBtn">🗑️ מחק</button>` : ''}
          </div>
          ${attHtml}
        </div>
      `,
      onMount(body) {
        const bdayB = body.querySelector('#mEvOpenBdayBallons');
        if (bdayB) bdayB.addEventListener('click', () => { M.closeSheet(); M.openBirthdayModal && M.openBirthdayModal(ev); });
        const go = body.querySelector('#mEvGoRsvp');
        if (go) go.addEventListener('click', () => { M.state.rsvpEventId = ev.id; M.closeSheet(); M.switchTab('rsvp'); });
        body.querySelector('#mEvIcsBtn').addEventListener('click', () => M.exportIcs([ev], 'event-187.ics'));
        const wa = body.querySelector('#mEvWaBtn');
        if (wa) wa.addEventListener('click', () => {
          const msg = `📅 תזכורת לדיון: *${ev.summary}*\n🗓️ ${M.formatHeDate(dIso)} | ⏰ ${timeStr}${ev.location ? '\n📍 ' + ev.location : ''}${zoom ? '\n🎥 ' + zoom : ''}`;
          window.open(M.waUrl('', msg), '_blank', 'noopener,noreferrer');
        });
        const req = body.querySelector('#mEvReqRsvpBtn');
        if (req) req.addEventListener('click', () => M.openViewerRsvpRequestSheet(ev));
        const del = body.querySelector('#mEvDelBtn');
        if (del) del.addEventListener('click', async () => {
          if (!(await M.confirmSheet('מחיקת אירוע', 'למחוק את האירוע "' + ev.summary + '"?', 'מחק אירוע', true))) return;
          M.state.events = M.state.events.filter(x => x.id !== ev.id);
          M.bumpDataVersion();
          await M.saveBureauData({ events: M.state.events });
          try { await M.postAppsScript('delete_event', { eventId: ev.id }); } catch (e) { M.toast('נמחק באתר (שים לב: סנכרון Google Calendar נכשל)'); }
          M.toast('האירוע נמחק ✓');
          M.renderCurrentView();
        });
      }
    });
  };

  // New Event Sheet (Admin)
  M.openNewEventSheet = function (defaultDate) {
    if (M.state.role !== 'admin') return;
    const dIso = defaultDate || M.getTodayIsoIl();
    const contacts = M.state.contacts.filter(c => c.email || c.workEmail);
    M.openSheet({
      title: '➕ הוספת אירוע / דיון חדש',
      html: `
        <form id="mNewEvForm" class="m-form-stack">
          <div class="m-field"><label>כותרת האירוע *</label><input name="summary" required placeholder="לדוגמה: הערכת מצב חטיבתית" /></div>
          <div class="m-form-grid-2">
            <div class="m-field">
              <label>קטגוריה</label>
              <select name="category">
                <option value="meeting">דיון</option>
                <option value="training">אימון / תרגיל</option>
                <option value="operational">תע״מ / מבצעי</option>
                <option value="ceremony">טקס</option>
                <option value="zoom">Zoom</option>
                <option value="birthday">יום הולדת</option>
              </select>
            </div>
            <div class="m-field"><label>תאריך *</label><input name="date" type="date" value="${M.esc(dIso)}" required /></div>
          </div>
          <label class="m-check-row"><input type="checkbox" name="allDay" id="mEvAllDayChk" /><span>אירוע לכל היום</span></label>
          <div class="m-form-grid-2" id="mEvTimesRow">
            <div class="m-field"><label>שעת התחלה</label><input name="startTime" type="time" value="09:00" /></div>
            <div class="m-field"><label>שעת סיום</label><input name="endTime" type="time" value="10:00" /></div>
          </div>
          <div class="m-field"><label>מיקום / קישור Zoom</label><input name="location" placeholder="חדר דיונים 187 / קישור Zoom" /></div>
          <div class="m-field"><label>תיאור / הערות</label><textarea name="description" placeholder="פרטים נוספים, סיכום מקדים..."></textarea></div>
          <div class="m-field">
            <div class="m-row-between">
              <label>מוזמנים (${contacts.length})</label>
              <div class="m-row">
                <button type="button" class="m-btn m-btn-soft m-btn-xs" id="mEvPickSenior">פיקוד בכיר</button>
                <button type="button" class="m-btn m-btn-soft m-btn-xs" id="mEvPickAll">סמן הכל</button>
              </div>
            </div>
            <div style="max-height:160px;overflow-y:auto;border:1px solid var(--border);border-radius:12px;padding:6px;display:flex;flex-direction:column;gap:4px">
              ${contacts.map(c => {
                const em = M.normEmail(c.email || c.workEmail);
                return `<label style="display:flex;align-items:center;gap:8px;font-size:13px;padding:4px">
                  <input type="checkbox" class="m-ev-guest-chk" value="${M.esc(em)}" data-senior="${M.isSeniorContact(c) ? '1' : '0'}" data-name="${M.esc(M.contactFullName(c))}" />
                  <span><strong>${M.esc(c.role || M.contactFullName(c))}</strong> ${c.role ? '— ' + M.esc(M.contactFullName(c)) : ''}</span>
                </label>`;
              }).join('')}
            </div>
          </div>
        </form>
      `,
      footerHtml: `<button type="button" class="m-btn m-btn-primary m-btn-lg" id="mNewEvSubmitBtn">💾 שמור ביומן</button>`,
      onMount(body, foot) {
        const allDayChk = body.querySelector('#mEvAllDayChk');
        const timesRow = body.querySelector('#mEvTimesRow');
        allDayChk.addEventListener('change', () => timesRow.classList.toggle('hidden', allDayChk.checked));
        body.querySelector('#mEvPickSenior').addEventListener('click', () => {
          body.querySelectorAll('.m-ev-guest-chk').forEach(c => { if (c.dataset.senior === '1') c.checked = true; });
        });
        body.querySelector('#mEvPickAll').addEventListener('click', () => {
          const all = Array.from(body.querySelectorAll('.m-ev-guest-chk'));
          const anyUnchecked = all.some(c => !c.checked);
          all.forEach(c => { c.checked = anyUnchecked; });
        });
        foot.querySelector('#mNewEvSubmitBtn').addEventListener('click', async () => {
          const f = body.querySelector('#mNewEvForm');
          if (!f.reportValidity()) return;
          const fd = new FormData(f);
          const date = String(fd.get('date'));
          const allDay = allDayChk.checked;
          const off = M.getIsraelOffsetForDate(date);
          const sTime = String(fd.get('startTime') || '09:00');
          let eTime = String(fd.get('endTime') || '10:00');
          if (!allDay && eTime <= sTime) {
            const [hh, mm] = sTime.split(':').map(Number);
            eTime = `${String(Math.min(23, (hh || 9) + 1)).padStart(2, '0')}:${String(mm || 0).padStart(2, '0')}`;
          }
          const start = allDay ? date : `${date}T${sTime}:00${off}`;
          const end = allDay ? date : `${date}T${eTime}:00${off}`;
          const checked = Array.from(body.querySelectorAll('.m-ev-guest-chk:checked'));
          const attendeeEmails = checked.map(c => c.value);
          const attendees = checked.map(c => ({ email: c.value, displayName: c.dataset.name, name: c.dataset.name, responseStatus: 'needsAction', status: 'needsAction' }));

          const newEv = {
            id: 'ev_' + Date.now(),
            summary: String(fd.get('summary') || '').trim(),
            category: String(fd.get('category') || 'meeting'),
            start, end, allDay,
            location: String(fd.get('location') || '').trim(),
            description: String(fd.get('description') || '').trim(),
            attendees
          };

          const btn = foot.querySelector('#mNewEvSubmitBtn');
          btn.disabled = true; btn.textContent = 'שומר...';
          try {
            const res = await M.postAppsScript('create_event', {
              summary: newEv.summary, start, end, allDay,
              location: newEv.location, description: newEv.description, attendeeEmails
            });
            if (res && res.id) newEv.id = res.id;
          } catch (e) {
            console.warn('Apps Script create_event fallback to Firestore:', e);
          }
          M.state.events.push(newEv);
          M.bumpDataVersion();
          await M.saveBureauData({ events: M.state.events });
          M.closeSheet();
          M.toast('האירוע נוסף ליומן ✓');
          M.renderCurrentView();
        });
      }
    });
  };

  // Calendar Conflicts Sheet
  M.openConflictsSheet = function () {
    const conflicts = M.detectConflicts();
    M.openSheet({
      title: `⚠️ חפיפות לו״ז (30 הימים הקרובים)`,
      sub: conflicts.length ? `נמצאו ${conflicts.length} התנגשויות פוטנציאליות` : 'אין חפיפות!',
      html: conflicts.length
        ? `<div class="m-stack-sm">${conflicts.map(c => `
            <div class="m-card m-card-tight m-stack-sm" style="border-color:var(--amber)">
              <div class="m-tag m-tag-amber" style="align-self:flex-start">חפיפה עבור: ${M.esc(c.reasons.join(', '))}</div>
              <button type="button" class="m-btn m-btn-soft m-btn-sm m-btn-full" style="justify-content:flex-start" data-open-ev="${M.esc(c.a.id)}">1. ${M.esc(c.a.summary)} (${M.esc(M.formatHeShort(M.getEventDateIso(c.a)))} ${M.esc(M.formatIsoClockIl(c.a.start))})</button>
              <button type="button" class="m-btn m-btn-soft m-btn-sm m-btn-full" style="justify-content:flex-start" data-open-ev="${M.esc(c.b.id)}">2. ${M.esc(c.b.summary)} (${M.esc(M.formatHeShort(M.getEventDateIso(c.b)))} ${M.esc(M.formatIsoClockIl(c.b.start))})</button>
            </div>`).join('')}</div>`
        : `<div class="m-empty"><div class="m-empty-ico">✅</div><strong>הלו״ז נקי מחפיפות!</strong></div>`,
      onMount(body) { wireEventCards(body); }
    });
  };

  // ==================== 3. RSVP TAB ====================
  M.renderers.rsvp = function (main) {
    const s = M.state;
    const isAdmin = s.role === 'admin';
    const today = M.getTodayIsoIl();

    const pendingReqs = s.rsvpChangeRequests.filter(r => r.status === 'pending');
    const adminInboxHtml = (isAdmin && pendingReqs.length) ? `
      <section class="m-card" style="border-color:var(--amber);background:var(--amber-soft)">
        <div class="m-card-header" style="margin-bottom:8px">
          <h2 class="m-section-title">📥 בקשות שינוי ממפקדים (${pendingReqs.length})</h2>
        </div>
        <div class="m-stack-sm">
          ${pendingReqs.map(r => {
            const stLbl = r.requestedStatus === 'accepted' ? '✓ מגיע' : r.requestedStatus === 'tentative' ? '👤 שולח נציג' : '✕ לא מגיע';
            const forOther = r.targetName && r.targetName !== r.requesterName;
            return `
              <div class="m-card m-card-tight m-stack-sm">
                <div>
                  <strong>${M.esc(r.requesterName)}</strong> ${r.requesterRole ? `<span class="m-subtle">(${M.esc(r.requesterRole)})</span>` : ''}
                  ${forOther ? `<div style="margin-top:3px"><span class="m-tag m-tag-purple">🎯 עבור: ${M.esc(r.targetName)}${r.targetRole ? ' (' + M.esc(r.targetRole) + ')' : ''}</span></div>` : ''}
                  <div class="m-subtle">דיון: <strong>${M.esc(r.eventTitle)}</strong></div>
                  <div style="margin-top:4px"><span class="m-tag m-tag-blue">מבקש: ${stLbl}</span> ${r.reason ? `<span class="m-subtle">💬 ${M.esc(r.reason)}</span>` : ''}</div>
                </div>
                <div class="m-row">
                  <button type="button" class="m-btn m-btn-emerald m-btn-sm" style="flex:1" data-approve-req="${M.esc(r.id)}">✓ אשר לצמיתות</button>
                  <button type="button" class="m-btn m-btn-danger-soft m-btn-sm" data-reject-req="${M.esc(r.id)}">✕ דחה</button>
                </div>
              </div>`;
          }).join('')}
        </div>
      </section>` : '';

    const viewerReqs = !isAdmin ? s.rsvpChangeRequests.slice(0, 5) : [];
    const viewerReqsHtml = (!isAdmin && viewerReqs.length) ? `
      <section class="m-card m-card-tight">
        <div class="m-card-header" style="margin-bottom:6px">
          <h2 class="m-section-title" style="font-size:14px">📋 הבקשות שלי לרל״ש (${viewerReqs.length})</h2>
        </div>
        <div class="m-stack-sm">
          ${viewerReqs.map(r => {
            const badge = r.status === 'approved' ? '<span class="m-tag m-tag-emerald">✓ אושר ועדכן</span>'
              : r.status === 'rejected' ? '<span class="m-tag m-tag-red">✕ נדחה</span>'
              : '<span class="m-tag m-tag-amber">⏳ ממתין לרל״ש</span>';
            return `<div class="m-row-between" style="font-size:13px;padding:4px 0;border-bottom:1px solid var(--border)">
              <div style="min-width:0"><strong class="m-truncate" style="display:block">${M.esc(r.eventTitle)}</strong>${r.targetName ? `<span class="m-subtle">עבור: ${M.esc(r.targetName)} • </span>` : ''}${r.reason ? `<span class="m-subtle">${M.esc(r.reason)}</span>` : ''}</div>
              ${badge}
            </div>`;
          }).join('')}
        </div>
      </section>` : '';

    // Filter ONLY relevant meetings/exercises for RSVP (no birthdays, holidays, personal events)
    const meetings = s.events
      .filter(ev => M.isRelevantRsvpEvent(ev))
      .filter(ev => s.showPast || M.getEventDateIso(ev) >= today)
      .sort((a, b) => String(a.start).localeCompare(String(b.start)));

    let contentHtml = '';
    if (s.rsvpMode === 'meetings') {
      if (!meetings.length) {
        contentHtml = `<div class="m-card m-empty"><div class="m-empty-ico">📋</div><strong>אין דיונים קרובים עם מוזמנים</strong><button type="button" class="m-btn m-btn-soft m-btn-sm" id="mRsvpShowPastEmpty" style="margin-top:10px">הצג גם דיוני עבר</button></div>`;
      } else {
        let idx = meetings.findIndex(e => e.id === s.rsvpEventId);
        if (idx < 0) { idx = 0; s.rsvpEventId = meetings[0].id; }
        const ev = meetings[idx];
        const dIso = M.getEventDateIso(ev);
        const atts = M.unifyAttendees(ev);
        const acc = atts.filter(a => a.status === 'accepted').length;
        const dec = atts.filter(a => a.status === 'declined' || a.status === 'tentative').length;
        const pend = atts.length - acc - dec;
        const pct = atts.length ? Math.round((acc / atts.length) * 100) : 0;

        const q = s.rsvpSearch.trim().toLowerCase();
        const filteredAtts = atts.filter(a => {
          if (s.rsvpStatusFilter === 'accepted' && a.status !== 'accepted') return false;
          if (s.rsvpStatusFilter === 'pending' && a.status !== 'needsAction') return false;
          if (s.rsvpStatusFilter === 'declined' && a.status !== 'declined' && a.status !== 'tentative') return false;
          if (q && !`${a.name} ${a.role} ${a.emails.join(' ')}`.toLowerCase().includes(q)) return false;
          return true;
        });

        contentHtml = `
          <!-- Meeting Switcher -->
          <div class="m-row">
            <button type="button" class="m-btn m-btn-soft m-btn-sm" id="mRsvpPrevEv" ${idx === 0 ? 'disabled' : ''}>◀</button>
            <button type="button" class="m-btn m-btn-soft m-btn-sm" style="flex:1;overflow:hidden" id="mRsvpPickEvBtn">
              <span class="m-truncate">${M.esc(ev.summary)} (${idx + 1}/${meetings.length}) ▾</span>
            </button>
            <button type="button" class="m-btn m-btn-soft m-btn-sm" id="mRsvpNextEv" ${idx >= meetings.length - 1 ? 'disabled' : ''}>▶</button>
          </div>

          <!-- Active Meeting Card -->
          <section class="m-card m-stack-sm">
            <div class="m-row-between">
              <strong style="font-size:15.5px">${M.esc(ev.summary)}</strong>
              <button type="button" class="m-btn m-btn-soft m-btn-xs" id="mRsvpEvDetails">פרטים</button>
            </div>
            <div class="m-subtle">${M.esc(M.formatHeDate(dIso))} • ${M.esc(ev.allDay ? 'כל היום' : M.formatIsoClockIl(ev.start))}${ev.location ? ' • 📍 ' + M.esc(ev.location) : ''}</div>
            <div class="m-row-between" style="font-size:12.5px;font-weight:700">
              <span style="color:var(--emerald)">✓ ${acc} אישרו (${pct}%)</span>
              <span style="color:var(--amber)">⏳ ${pend} ממתינים</span>
              <span style="color:var(--red)">✗ ${dec} דחו</span>
            </div>
            <div class="m-progress">
              <div class="m-progress-green" style="width:${atts.length ? (acc / atts.length) * 100 : 0}%"></div>
              <div class="m-progress-red" style="width:${atts.length ? (dec / atts.length) * 100 : 0}%"></div>
            </div>

            ${isAdmin ? (() => {
              const WF = window.RelashonScheduleWF;
              const linkedSw = WF ? WF.findTasksForEvent(s.tasks, ev.id) : [];
              const swTk = linkedSw.find(t => !t.completed) || linkedSw[0];
              if (!swTk) return '';
              const swMeta = WF.getStageMeta(WF.ensureWorkflow(swTk).stage);
              return `<div class="m-sw-rsvp-banner">
                <div style="min-width:0;flex:1">
                  <div class="m-row-wrap" style="gap:4px">
                    <span class="m-tag m-tag-blue">📅 משימת לו״ז חדש</span>
                    <span class="m-tag m-tag-amber">${swMeta.icon} ${M.esc(swMeta.shortTitle)}</span>
                  </div>
                  <strong class="m-truncate" style="display:block;font-size:13px;margin-top:3px">${M.esc(swTk.title)}</strong>
                </div>
                <div class="m-row" style="gap:6px;flex-shrink:0">
                  <button type="button" class="m-btn m-btn-primary m-btn-xs" id="mRsvpSwOpenBtn" data-sw-open="${M.esc(swTk.id)}">📋 שלבים</button>
                  ${!swTk.completed ? `<button type="button" class="m-btn m-btn-emerald m-btn-xs" id="mRsvpSwDoneBtn" data-sw-done="${M.esc(swTk.id)}">✓ השלם</button>` : ''}
                </div>
              </div>`;
            })() : ''}

            ${isAdmin ? `
              <div class="m-pills">
                <button type="button" class="m-btn m-btn-primary m-btn-xs" id="mRsvpPushBtn">🔔 שלח סטטוס / התראה לטלפון</button>
                <button type="button" class="m-btn m-btn-amber-soft m-btn-xs" id="mRsvpBulkWa">💬 תזכורת WA (${pend})</button>
                <button type="button" class="m-btn m-btn-primary-soft m-btn-xs" id="mRsvpBriefBtn">📊 דו״ח למח״ט</button>
                <button type="button" class="m-btn m-btn-emerald-soft m-btn-xs" id="mRsvpAddAttBtn">➕ הוסף מוזמן</button>
              </div>
            ` : `
              <button type="button" class="m-btn m-btn-primary m-btn-full" id="mRsvpViewerReqBtn">📋 בקש שינוי סטטוס מהרל״ש</button>
            `}
          </section>

          <!-- Filter & Search Attendees -->
          <div class="m-pills">
            ${[['all', `הכל (${atts.length})`], ['accepted', `✓ אישרו (${acc})`], ['pending', `⏳ ממתינים (${pend})`], ['declined', `✗ דחו (${dec})`]].map(([k, l]) =>
              `<button type="button" class="m-pill ${s.rsvpStatusFilter === k ? 'active' : ''}" data-rsvp-st="${k}">${l}</button>`
            ).join('')}
          </div>
          <div class="m-search-bar">
            <span class="m-search-ico">🔍</span>
            <input id="mRsvpSearchInp" type="search" placeholder="חפש מוזמן..." value="${M.esc(s.rsvpSearch)}" />
          </div>

          <!-- Attendees List (with glowing status halo around each person) -->
          <div class="m-stack-sm">
            ${filteredAtts.map((a, i) => {
              const haloCls = a.status === 'accepted' ? 'm-halo-accepted'
                : a.status === 'declined' ? 'm-halo-declined'
                : a.status === 'tentative' ? 'm-halo-tentative'
                : 'm-halo-pending';
              const stTag = a.status === 'accepted' ? '<span class="m-tag m-tag-emerald">✓ אישר הגעה</span>'
                : a.status === 'declined' ? '<span class="m-tag m-tag-red">✗ דחה / נבצר</span>'
                : a.status === 'tentative' ? '<span class="m-tag m-tag-amber">👤 שולח נציג</span>'
                : '<span class="m-tag m-tag-gray">⏳ ממתין למענה</span>';
              const initials = String(a.name || '?').trim().split(/\s+/).slice(0, 2).map(w => w.charAt(0)).join('') || '?';
              return `
                <div class="m-rsvp-row ${haloCls}" data-att-idx="${i}">
                  <div class="m-row-between">
                    <div class="m-row" style="min-width:0;flex:1">
                      <div class="m-person-avatar">${M.esc(initials)}</div>
                      <div style="min-width:0">
                        <div style="font-weight:800;font-size:14.5px" class="m-truncate">${M.esc(a.name)}</div>
                        <div class="m-subtle m-truncate">${M.esc(a.role || (!isAdmin && a.contact && M.isSeniorContact(a.contact) ? 'פיקוד בכיר' : (a.emails[0] || '')))}${a.mergedCount > 1 ? ' • <span class="m-tag m-tag-blue">מאוחד</span>' : ''}</div>
                      </div>
                    </div>
                    ${stTag}
                  </div>
                  ${a.comment ? `<div class="m-tag m-tag-amber" style="align-self:flex-start;white-space:normal">💬 ${M.esc(a.comment)}</div>` : ''}
                  ${isAdmin ? `
                    <div class="m-rsvp-actions">
                      <button type="button" class="m-btn m-btn-xs ${a.status === 'accepted' ? 'm-btn-emerald' : 'm-btn-emerald-soft'}" data-set-rsvp="accepted" data-att-key="${M.esc(a.key)}">✓ מאשר</button>
                      <button type="button" class="m-btn m-btn-xs ${a.status === 'tentative' ? 'm-btn-amber' : 'm-btn-amber-soft'}" data-set-rsvp="tentative" data-att-key="${M.esc(a.key)}">👤 נציג</button>
                      <button type="button" class="m-btn m-btn-xs ${a.status === 'declined' ? 'm-btn-danger' : 'm-btn-danger-soft'}" data-set-rsvp="declined" data-att-key="${M.esc(a.key)}">✗ דחה</button>
                      <button type="button" class="m-btn m-btn-xs m-btn-soft" data-set-rsvp="needsAction" data-att-key="${M.esc(a.key)}">⏳</button>
                      <button type="button" class="m-btn m-btn-xs m-btn-amber-soft" data-push-att="${M.esc(a.key)}" title="שלח התראת Push לטלפון">🔔</button>
                      ${a.contact && a.contact.phone ? `<button type="button" class="m-btn m-btn-xs m-btn-primary-soft" data-wa-att="${M.esc(a.key)}">💬</button>` : ''}
                      <button type="button" class="m-btn m-btn-xs m-btn-ghost" data-rm-att="${M.esc(a.key)}" title="הסר">🗑️</button>
                    </div>` : `
                    <div class="m-rsvp-actions">
                      <button type="button" class="m-btn m-btn-xs m-btn-primary-soft" data-viewer-req-att="${M.esc(a.key)}">✏️ בקש שינוי סטטוס</button>
                    </div>`}
                </div>`;
            }).join('')}
          </div>
        `;
      }
    } else {
      // Fast O(E * A) single-pass Officer Matrix View
      const q = s.rsvpOfficerSearch.trim().toLowerCase();
      const statsMap = new Map();
      meetings.forEach(ev => {
        M.unifyAttendees(ev).forEach(a => {
          if (!a.contact) return;
          let st = statsMap.get(a.contact);
          if (!st) { st = { c: a.contact, acc: 0, dec: 0, pend: 0, evs: [] }; statsMap.set(a.contact, st); }
          if (a.status === 'accepted') st.acc++;
          else if (a.status === 'declined' || a.status === 'tentative') st.dec++;
          else st.pend++;
          st.evs.push({ ev, hit: a });
        });
      });
      const rows = Array.from(statsMap.values()).map(st => {
        const total = st.acc + st.dec + st.pend;
        return { c: st.c, acc: st.acc, dec: st.dec, pend: st.pend, total, pct: total ? Math.round((st.acc / total) * 100) : 0, evs: st.evs };
      }).filter(r => !q || `${r.c.role} ${M.contactFullName(r.c)}`.toLowerCase().includes(q));

      contentHtml = `
        <div class="m-search-bar">
          <span class="m-search-ico">🔍</span>
          <input id="mRsvpOffSearch" type="search" placeholder="חפש מפקד במטריצה..." value="${M.esc(s.rsvpOfficerSearch)}" />
        </div>
        ${rows.length ? `
          <div class="m-officer-grid">
            ${rows.map((r, idx) => {
              const col = r.pct >= 70 ? 'var(--emerald)' : r.pct >= 40 ? 'var(--amber)' : 'var(--red)';
              const haloCls = r.pct >= 70 ? 'm-halo-accepted' : r.pct >= 40 ? 'm-halo-tentative' : 'm-halo-declined';
              const fn = M.contactFullName(r.c);
              const init = fn.split(/\s+/).slice(0, 2).map(w => w.charAt(0)).join('') || '?';
              return `
                <button type="button" class="m-officer-tile ${haloCls}" data-off-idx="${idx}">
                  <div class="m-row" style="min-width:0">
                    <div class="m-person-avatar" style="width:34px;height:34px;font-size:13px">${M.esc(init)}</div>
                    <div style="min-width:0;flex:1">
                      <strong style="font-size:13.5px;display:block" class="m-truncate">${M.esc(fn)}</strong>
                      <span class="m-subtle m-truncate" style="display:block">${M.esc(r.c.role)}</span>
                    </div>
                  </div>
                  <div class="m-row-between" style="margin-top:4px;font-size:12px;font-weight:800">
                    <span style="color:${col}">${r.pct}%</span>
                    <span class="m-subtle">✓${r.acc} ⏳${r.pend} ✗${r.dec}</span>
                  </div>
                </button>`;
            }).join('')}
          </div>`
        : `<div class="m-card m-empty"><div class="m-empty-ico">👥</div><strong>אין נתוני מפקדים להצגה</strong></div>`}
      `;
      M._rsvpOfficerRows = rows;
    }

    main.innerHTML = `
      <div class="m-stack">
        ${adminInboxHtml}
        ${viewerReqsHtml}
        <div class="m-row">
          <div class="m-segment" style="flex:1">
            <button type="button" class="m-segment-btn ${s.rsvpMode === 'meetings' ? 'active' : ''}" data-rsvp-mode="meetings">לפי דיונים</button>
            <button type="button" class="m-segment-btn ${s.rsvpMode === 'officers' ? 'active' : ''}" data-rsvp-mode="officers">לפי מפקדים</button>
          </div>
          <button type="button" class="m-pill ${s.showPast ? 'active' : ''}" id="mRsvpPastToggle">עבר</button>
        </div>
        ${contentHtml}
      </div>
    `;

    // Wire events
    main.querySelectorAll('[data-approve-req]').forEach(b => b.addEventListener('click', () => M.resolveRsvpChangeRequest(b.dataset.approveReq, true)));
    main.querySelectorAll('[data-reject-req]').forEach(b => b.addEventListener('click', () => M.resolveRsvpChangeRequest(b.dataset.rejectReq, false)));
    main.querySelectorAll('[data-rsvp-mode]').forEach(b => b.addEventListener('click', () => { s.rsvpMode = b.dataset.rsvpMode; M.renderCurrentView(); }));
    main.querySelector('#mRsvpPastToggle').addEventListener('click', () => { s.showPast = !s.showPast; M.renderCurrentView(); });
    const empPast = main.querySelector('#mRsvpShowPastEmpty');
    if (empPast) empPast.addEventListener('click', () => { s.showPast = true; M.renderCurrentView(); });

    if (s.rsvpMode === 'meetings' && meetings.length) {
      const idx = Math.max(0, meetings.findIndex(e => e.id === s.rsvpEventId));
      const ev = meetings[idx];
      const atts = M.unifyAttendees(ev);
      const on = (id, fn) => { const el = main.querySelector(id); if (el) el.addEventListener('click', fn); };
      on('#mRsvpPrevEv', () => { if (idx > 0) { s.rsvpEventId = meetings[idx - 1].id; M.renderCurrentView(); } });
      on('#mRsvpNextEv', () => { if (idx < meetings.length - 1) { s.rsvpEventId = meetings[idx + 1].id; M.renderCurrentView(); } });
      on('#mRsvpEvDetails', () => M.openEventSheet(ev.id));
      on('#mRsvpSwOpenBtn', () => {
        const btn = main.querySelector('#mRsvpSwOpenBtn');
        if (btn && M.openScheduleWorkflowSheet) M.openScheduleWorkflowSheet(btn.dataset.swOpen);
      });
      on('#mRsvpSwDoneBtn', async () => {
        const btn = main.querySelector('#mRsvpSwDoneBtn');
        const WF = window.RelashonScheduleWF;
        if (!btn || !WF) return;
        const tk = s.tasks.find(x => String(x.id) === String(btn.dataset.swDone));
        if (!tk) return;
        WF.transitionStage(tk, 'done', { label: '✅ הושלם ישירות מעמודת אישורי ההגעה' });
        await M.saveBureauData({ tasks: s.tasks });
        M.toast('✅ משימת הלו״ז סומנה כהושלמה!');
        M.renderCurrentView();
      });
      on('#mRsvpPickEvBtn', () => {
        M.openSheet({
          title: 'בחר דיון',
          html: `<div class="m-stack-sm">${meetings.map(m => `
            <button type="button" class="m-card m-card-tight" style="text-align:right;border-color:${m.id === ev.id ? 'var(--primary)' : 'var(--border)'}" data-pick-ev="${M.esc(m.id)}">
              <strong>${M.esc(m.summary)}</strong>
              <div class="m-subtle">${M.esc(M.formatHeShort(M.getEventDateIso(m)))} • ${M.esc(M.formatIsoClockIl(m.start))}</div>
            </button>`).join('')}</div>`,
          onMount(body) {
            body.querySelectorAll('[data-pick-ev]').forEach(b => b.addEventListener('click', () => {
              s.rsvpEventId = b.dataset.pickEv; M.closeSheet(); M.renderCurrentView();
            }));
          }
        });
      });

      main.querySelectorAll('[data-rsvp-st]').forEach(b => b.addEventListener('click', () => { s.rsvpStatusFilter = b.dataset.rsvpSt; M.renderCurrentView(); }));
      bindDebouncedSearch(main.querySelector('#mRsvpSearchInp'), 'mRsvpSearchInp', v => { s.rsvpSearch = v; });

      // Admin actions on attendees
      main.querySelectorAll('[data-set-rsvp]').forEach(b => b.addEventListener('click', () => {
        const att = atts.find(a => a.key === b.dataset.attKey);
        if (!att) return;
        const st = b.dataset.setRsvp;
        if (st === 'declined' || st === 'tentative') M.openDeclineReasonSheet(ev, att, st);
        else M.setRsvpStatus(ev.id, att.emails, st, '');
      }));
      main.querySelectorAll('[data-push-att]').forEach(b => b.addEventListener('click', () => {
        const att = atts.find(a => a.key === b.dataset.pushAtt);
        if (att) M.openRsvpPushSheet(ev, att);
      }));
      main.querySelectorAll('[data-wa-att]').forEach(b => b.addEventListener('click', () => {
        const att = atts.find(a => a.key === b.dataset.waAtt);
        if (!att || !att.contact || !att.contact.phone) return;
        const msg = `שלום ${att.name}, נשמח לאישור הגעה לדיון "${ev.summary}" (${M.formatHeShort(M.getEventDateIso(ev))} בשעה ${M.formatIsoClockIl(ev.start)}). תודה — לשכת 187 🫡`;
        window.open(M.waUrl(att.contact.phone, msg), '_blank', 'noopener,noreferrer');
      }));
      main.querySelectorAll('[data-viewer-req-att]').forEach(b => b.addEventListener('click', () => {
        const att = atts.find(a => a.key === b.dataset.viewerReqAtt);
        if (att) M.openViewerRsvpRequestSheet(ev, att);
      }));
      main.querySelectorAll('[data-rm-att]').forEach(b => b.addEventListener('click', async () => {
        const att = atts.find(a => a.key === b.dataset.rmAtt);
        if (!att || !(await M.confirmSheet('הסרת מוזמן', `להסיר את ${att.name} מרשימת המוזמנים?`, 'הסר', true))) return;
        ev.attendees = (ev.attendees || []).filter(x => !att.emails.includes(M.normEmail(x.email)));
        M.bumpDataVersion();
        await M.saveBureauData({ events: M.state.events });
        M.toast('המוזמן הוסר');
        M.renderCurrentView();
      }));

      // Targeted Push to Registered Users, Bulk WA, Commander Brief, Add Attendee, Viewer Request
      on('#mRsvpPushBtn', () => M.openRsvpPushSheet(ev, null));
      on('#mRsvpBulkWa', () => {
        const missing = atts.filter(a => a.status === 'needsAction').map(a => `• ${a.role ? a.role + ' — ' : ''}${a.name}`);
        const msg = `⏰ תזכורת לאישור הגעה:\n*${ev.summary}*\n📅 ${M.formatHeDate(M.getEventDateIso(ev))} | ${M.formatIsoClockIl(ev.start)}\n\nטרם השיבו (${missing.length}):\n${missing.join('\n') || 'כולם השיבו!'}\n\nנא לעדכן את הרל״ש בהקדם 🫡`;
        M.openSheet({
          title: '💬 תזכורת לחסרי מענה',
          html: `<div class="m-field"><textarea id="mBulkWaTxt" rows="9">${M.esc(msg)}</textarea></div>`,
          footerHtml: `<button type="button" class="m-btn m-btn-soft" id="mBulkCopy">📋 העתק</button><button type="button" class="m-btn m-btn-emerald" id="mBulkOpen">💬 פתח WA</button>`,
          onMount(body, foot) {
            foot.querySelector('#mBulkCopy').addEventListener('click', () => M.copyText(body.querySelector('#mBulkWaTxt').value));
            foot.querySelector('#mBulkOpen').addEventListener('click', () => window.open(M.waUrl('', body.querySelector('#mBulkWaTxt').value), '_blank', 'noopener,noreferrer'));
          }
        });
      });

      on('#mRsvpBriefBtn', () => {
        const accList = atts.filter(a => a.status === 'accepted');
        const decList = atts.filter(a => a.status === 'declined' || a.status === 'tentative');
        const pendList = atts.filter(a => a.status === 'needsAction');
        const txt = [
          `📊 *דו״ח התייצבות למח״ט*`,
          `דיון: *${ev.summary}*`,
          `📅 ${M.formatHeDate(M.getEventDateIso(ev))} • ${M.formatIsoClockIl(ev.start)}`,
          `✅ אישרו: ${accList.length}/${atts.length} (${atts.length ? Math.round((accList.length / atts.length) * 100) : 0}%)`,
          decList.length ? `\n❌ *דחו / שולחים נציג (${decList.length}):*\n` + decList.map(a => `• ${a.role || a.name}${a.comment ? ' — ' + a.comment : ''}`).join('\n') : '',
          pendList.length ? `\n⏳ *טרם השיבו (${pendList.length}):*\n` + pendList.map(a => `• ${a.role || a.name}`).join('\n') : ''
        ].filter(Boolean).join('\n');
        const mahat = s.contacts.find(c => /(^|\s)(מח״ט|מח"ט)(\s|$)|מפקד החטיבה/.test(c.role || '') && !/עוזר|רל״ש/.test(c.role || ''));
        M.openSheet({
          title: '📊 דו״ח התייצבות למח״ט',
          html: `<div class="m-field"><textarea id="mBriefTxt" rows="10">${M.esc(txt)}</textarea></div>`,
          footerHtml: `<button type="button" class="m-btn m-btn-soft" id="mBriefCopy">📋 העתק</button><button type="button" class="m-btn m-btn-emerald" id="mBriefSend">💬 שלח למח״ט</button>`,
          onMount(body, foot) {
            foot.querySelector('#mBriefCopy').addEventListener('click', () => M.copyText(body.querySelector('#mBriefTxt').value));
            foot.querySelector('#mBriefSend').addEventListener('click', () => window.open(M.waUrl(mahat ? mahat.phone : '', body.querySelector('#mBriefTxt').value), '_blank', 'noopener,noreferrer'));
          }
        });
      });

      on('#mRsvpAddAttBtn', () => {
        const existingEms = new Set((ev.attendees || []).map(a => M.normEmail(a.email)));
        const avail = s.contacts.filter(c => (c.email || c.workEmail) && !existingEms.has(M.normEmail(c.email || c.workEmail)));
        M.openSheet({
          title: '➕ הוסף מוזמן לדיון',
          html: avail.length ? `<div class="m-stack-sm">${avail.map((c, i) => `
            <label class="m-check-row"><input type="checkbox" class="m-add-att-chk" data-idx="${i}" /><span><strong>${M.esc(M.contactFullName(c))}</strong> <span class="m-subtle">${M.esc(c.role)}</span></span></label>`).join('')}</div>`
            : `<div class="m-empty">כל אנשי האלפון עם מייל כבר מוזמנים לדיון זה</div>`,
          footerHtml: avail.length ? `<button type="button" class="m-btn m-btn-primary" id="mAddAttSave">הוסף נבחרים</button>` : '',
          onMount(body, foot) {
            const btn = foot.querySelector('#mAddAttSave');
            if (!btn) return;
            btn.addEventListener('click', async () => {
              const picks = Array.from(body.querySelectorAll('.m-add-att-chk:checked')).map(c => avail[Number(c.dataset.idx)]);
              if (!picks.length) return;
              if (!Array.isArray(ev.attendees)) ev.attendees = [];
              picks.forEach(c => ev.attendees.push({
                email: M.normEmail(c.email || c.workEmail),
                displayName: M.contactFullName(c),
                name: M.contactFullName(c),
                responseStatus: 'needsAction',
                status: 'needsAction'
              }));
              await M.saveBureauData({ events: M.state.events });
              M.closeSheet();
              M.toast(`נוספו ${picks.length} מוזמנים ✓`);
              M.renderCurrentView();
            });
          }
        });
      });

      on('#mRsvpViewerReqBtn', () => M.openViewerRsvpRequestSheet(ev));
    } else if (s.rsvpMode === 'officers') {
      bindDebouncedSearch(main.querySelector('#mRsvpOffSearch'), 'mRsvpOffSearch', v => { s.rsvpOfficerSearch = v; });
      main.querySelectorAll('[data-off-idx]').forEach(btn => btn.addEventListener('click', () => {
        const row = (M._rsvpOfficerRows || [])[Number(btn.dataset.offIdx)];
        if (!row) return;
        const c = row.c;
        const officerEvs = row.evs || [];

        M.openSheet({
          title: M.contactFullName(c),
          sub: `${c.role} • ${row.pct}% התייצבות`,
          html: `<div class="m-stack-sm">
            ${officerEvs.map(({ ev, hit }) => `
              <div class="m-card m-card-tight m-stack-sm">
                <div class="m-row-between">
                  <div><strong>${M.esc(ev.summary)}</strong><div class="m-subtle">${M.esc(M.formatHeShort(M.getEventDateIso(ev)))} • ${M.esc(M.formatIsoClockIl(ev.start))}</div></div>
                  <span class="m-tag ${hit.status === 'accepted' ? 'm-tag-emerald' : hit.status === 'needsAction' ? 'm-tag-gray' : 'm-tag-red'}">${hit.status === 'accepted' ? '✓ אישר' : hit.status === 'needsAction' ? '⏳ ממתין' : '✗ דחה'}</span>
                </div>
                ${hit.comment ? `<div class="m-subtle">💬 ${M.esc(hit.comment)}</div>` : ''}
                ${isAdmin ? `<div class="m-row">
                  <button type="button" class="m-btn m-btn-emerald-soft m-btn-xs" style="flex:1" data-off-set="accepted" data-ev-id="${M.esc(ev.id)}">✓ אישר</button>
                  <button type="button" class="m-btn m-btn-danger-soft m-btn-xs" style="flex:1" data-off-set="declined" data-ev-id="${M.esc(ev.id)}">✗ דחה</button>
                </div>` : ''}
              </div>`).join('')}
          </div>`,
          onMount(body) {
            body.querySelectorAll('[data-off-set]').forEach(b => b.addEventListener('click', () => {
              const target = officerEvs.find(x => x.ev.id === b.dataset.evId);
              if (!target) return;
              if (b.dataset.offSet === 'declined') M.openDeclineReasonSheet(target.ev, target.hit);
              else M.setRsvpStatus(target.ev.id, target.hit.emails, 'accepted', '').then(() => M.closeSheet());
            }));
          }
        });
      }));
    }
  };

  // Admin Decline / Representative Reason Sheet
  M.openDeclineReasonSheet = function (ev, att, targetStatus) {
    const st = targetStatus === 'tentative' ? 'tentative' : 'declined';
    const isRep = st === 'tentative';
    const chips = isRep ? ['שולח סמג״ד', 'שולח רל״ש', 'שולח קמב״ץ', 'שולח נציג מהגדוד'] : ['שולח נציג', 'חפיפת לו״ז', 'בשטח / תרגיל', 'חופש / מילואים', 'מחלה / נבצרות'];
    M.openSheet({
      title: isRep ? '👤 פרטי נציג לדיון' : 'סיבת דחייה / נבצרות',
      sub: `${att.name} • ${ev.summary}`,
      html: `
        <div class="m-stack">
          <div class="m-row-wrap">${chips.map(ch => `<button type="button" class="m-pill" data-dec-chip="${M.esc(ch)}">${M.esc(ch)}</button>`).join('')}</div>
          <div class="m-field">
            <label>${isRep ? 'שם / תפקיד הנציג' : 'פירוט סיבה / שם נציג (אופציונלי)'}</label>
            <input id="mDecReasonInp" maxlength="240" placeholder="לדוגמה: שולח את הסמג״ד" value="${M.esc(att.comment || '')}" />
          </div>
        </div>`,
      footerHtml: `<button type="button" class="m-btn m-btn-soft" id="mDecNoReason">ללא הערה</button><button type="button" class="m-btn ${isRep ? 'm-btn-amber' : 'm-btn-danger'}" id="mDecSave">${isRep ? 'שמור נציג ✓' : 'שמור דחייה ✓'}</button>`,
      onMount(body, foot) {
        const inp = body.querySelector('#mDecReasonInp');
        body.querySelectorAll('[data-dec-chip]').forEach(b => b.addEventListener('click', () => { inp.value = b.dataset.decChip; inp.focus(); }));
        foot.querySelector('#mDecNoReason').addEventListener('click', async () => { await M.setRsvpStatus(ev.id, att.emails, st, ''); M.closeSheet(); });
        foot.querySelector('#mDecSave').addEventListener('click', async () => { await M.setRsvpStatus(ev.id, att.emails, st, inp.value); M.closeSheet(); M.toast('הסטטוס עודכן ✓'); });
      }
    });
  };

  // Admin Targeted RSVP Push Notification Sheet (Status Update OR Reminder to any registered user!)
  M.openRsvpPushSheet = async function (ev, focusAtt) {
    if (M.state.role !== 'admin' || !ev) return;
    const dIso = M.getEventDateIso(ev);
    const timeStr = ev.allDay ? 'כל היום' : M.formatIsoClockIl(ev.start);
    const atts = M.unifyAttendees(ev);
    const accCnt = atts.filter(a => a.status === 'accepted').length;
    const decCnt = atts.filter(a => a.status === 'declined' || a.status === 'tentative').length;
    const pendCnt = atts.length - accCnt - decCnt;
    const pct = atts.length ? Math.round((accCnt / atts.length) * 100) : 0;

    const presets = {
      status: {
        title: `📊 סטטוס הגעה: ${ev.summary}`.slice(0, 115),
        body: `✓ ${accCnt}/${atts.length} אישרו (${pct}%) • ⏳ ${pendCnt} ממתינים • ✗ ${decCnt} דחו — לחץ לצפייה בסטטוס המלא 👆`.slice(0, 230)
      },
      remind: {
        title: `📋 נדרש אישור הגעה: ${ev.summary}`.slice(0, 115),
        body: `📅 ${M.formatHeShort(dIso)} • ${timeStr}${ev.location ? ' • ' + ev.location : ''} — נא לאשר הגעה באתר רל״שון 187 🫡`.slice(0, 230)
      }
    };
    let pushMode = focusAtt ? 'remind' : 'status';

    M.openSheet({
      title: '🔔 שליחת סטטוס / התראת אישור הגעה',
      sub: `${ev.summary} • ${M.formatHeShort(dIso)}`,
      html: `<div class="m-empty"><div class="m-spinner" style="margin:0 auto 10px"></div><strong>טוען רשימת משתמשים רשומים...</strong></div>`
    });

    const regUsers = await M.fetchRegisteredPushUsers();

    // Map each registered email to its matching meeting attendee (if invited)
    const attByEmail = new Map();
    atts.forEach(a => {
      const candidateEmails = [...(a.emails || [])];
      if (a.contact) {
        if (a.contact.email) candidateEmails.push(M.normEmail(a.contact.email));
        if (a.contact.workEmail) candidateEmails.push(M.normEmail(a.contact.workEmail));
      }
      candidateEmails.forEach(em => { if (em && !attByEmail.has(em)) attByEmail.set(em, a); });
    });

    const focusEmails = new Set();
    if (focusAtt) {
      (focusAtt.emails || []).forEach(em => focusEmails.add(M.normEmail(em)));
      if (focusAtt.contact) {
        if (focusAtt.contact.email) focusEmails.add(M.normEmail(focusAtt.contact.email));
        if (focusAtt.contact.workEmail) focusEmails.add(M.normEmail(focusAtt.contact.workEmail));
      }
    }

    const invitedUsers = [];
    const otherUsers = [];
    let focusMatched = false;

    regUsers.forEach(u => {
      const att = attByEmail.get(u.email) || null;
      const isFocus = focusEmails.has(u.email);
      if (isFocus) focusMatched = true;
      const item = Object.assign({}, u, { att, isFocus });
      if (att) invitedUsers.push(item);
      else otherUsers.push(item);
    });

    // Pre-select: if focusAtt clicked -> select that person; else -> pending invited users with active Push!
    const selected = new Set();
    if (focusAtt && focusMatched) {
      invitedUsers.concat(otherUsers).forEach(u => { if (u.isFocus) selected.add(u.email); });
    } else if (!focusAtt) {
      invitedUsers.forEach(u => {
        if (u.devices > 0 && u.att && u.att.status === 'needsAction') selected.add(u.email);
      });
      if (!selected.size) {
        invitedUsers.forEach(u => { if (u.devices > 0 && !u.isAdmin) selected.add(u.email); });
      }
    }

    let searchQ = '';
    let titleDraft = presets[pushMode].title;
    let bodyDraft = presets[pushMode].body;

    const statusBadge = (att) => {
      if (!att) return '';
      if (att.status === 'accepted') return '<span class="m-tag m-tag-emerald">✓ אישר</span>';
      if (att.status === 'tentative') return '<span class="m-tag m-tag-amber">👤 נציג</span>';
      if (att.status === 'declined') return '<span class="m-tag m-tag-red">✗ דחה</span>';
      return '<span class="m-tag m-tag-gray">⏳ ממתין</span>';
    };

    const renderUserRow = (u) => `
      <label class="m-check-row" style="align-items:flex-start;gap:10px;border-color:${selected.has(u.email) ? 'var(--primary)' : 'var(--border)'}">
        <input type="checkbox" class="m-push-u-chk" value="${M.esc(u.email)}" ${selected.has(u.email) ? 'checked' : ''} style="margin-top:3px" />
        <div style="flex:1;min-width:0">
          <div class="m-row-between" style="gap:6px">
            <strong class="m-truncate" style="font-size:14px">${M.esc(u.name)}</strong>
            ${u.devices > 0
              ? `<span class="m-tag m-tag-emerald">🔔 פעיל (${u.devices})</span>`
              : `<span class="m-tag m-tag-gray">⚪ ללא התראות</span>`}
          </div>
          <div class="m-row-wrap" style="margin-top:3px;gap:5px">
            ${u.role ? `<span class="m-subtle">${M.esc(u.role)}</span>` : ''}
            ${statusBadge(u.att)}
            <span class="m-subtle m-dir-ltr" style="font-size:11px">${M.esc(u.email)}</span>
          </div>
        </div>
      </label>`;

    const renderPushSheet = () => {
      const q = searchQ.trim().toLowerCase();
      const matchQ = (u) => !q || `${u.name} ${u.role} ${u.email}`.toLowerCase().includes(q);
      const invFilt = invitedUsers.filter(matchQ);
      const othFilt = otherUsers.filter(matchQ);
      const activeSelectedCount = Array.from(selected).filter(em => {
        const hit = regUsers.find(x => x.email === em);
        return hit && hit.devices > 0;
      }).length;

      M.openSheet({
        title: '🔔 שליחת התראת אישור הגעה',
        sub: `${ev.summary} • ${M.formatHeShort(dIso)}`,
        html: `
          <div class="m-stack">
            ${focusAtt && !focusMatched ? `
              <div class="m-card m-card-tight" style="border-color:var(--amber);background:var(--amber-soft);font-size:12.5px">
                ⚠️ <strong>${M.esc(focusAtt.name)}</strong> לא זוהה כרשום לאתר לפי המייל שלו ביומן — ניתן לבחור אותו למטה אם הוא רשום במייל אחר.
              </div>` : ''}

            <div class="m-segment">
              <button type="button" class="m-segment-btn ${pushMode === 'status' ? 'active' : ''}" data-push-mode="status">📊 שלח סטטוס הגעה</button>
              <button type="button" class="m-segment-btn ${pushMode === 'remind' ? 'active' : ''}" data-push-mode="remind">⏰ תזכורת לאישור</button>
            </div>

            <div class="m-form-stack">
              <div class="m-field">
                <label>כותרת ההתראה</label>
                <input id="mPushTitleInp" maxlength="120" value="${M.esc(titleDraft)}" />
              </div>
              <div class="m-field">
                <label>תוכן ההודעה (לחיצה תפתח ישירות את עמוד אישורי ההגעה של הזימון)</label>
                <textarea id="mPushBodyInp" rows="2" maxlength="240">${M.esc(bodyDraft)}</textarea>
              </div>
            </div>

            <div class="m-search-bar">
              <span class="m-search-ico">🔍</span>
              <input id="mPushSearchInp" type="search" placeholder="חפש משתמש רשום לפי שם, תפקיד או מייל..." value="${M.esc(searchQ)}" />
            </div>

            <div class="m-pills">
              <button type="button" class="m-pill" id="mPushPickPending">⏳ ממתינים עם התראות</button>
              <button type="button" class="m-pill" id="mPushPickAllActive">🔔 כל מי שהפעיל התראות</button>
              <button type="button" class="m-pill" id="mPushPickNone">✕ נקה בחירה</button>
            </div>

            <div id="mPushStatusMsg" class="m-subtle hidden" style="padding:8px 10px;border-radius:10px;background:var(--surface-2);border:1px solid var(--border);font-weight:700"></div>

            ${invFilt.length ? `
              <div class="m-stack-sm">
                <strong style="font-size:13px">📋 מוזמנים לדיון זה שרשומים לאתר (${invFilt.length})</strong>
                ${invFilt.map(renderUserRow).join('')}
              </div>` : ''}

            ${othFilt.length ? `
              <div class="m-stack-sm">
                <strong style="font-size:13px">👥 שאר המשתמשים הרשומים לאתר (${othFilt.length})</strong>
                ${othFilt.map(renderUserRow).join('')}
              </div>` : ''}

            ${!invFilt.length && !othFilt.length ? `<div class="m-empty"><div class="m-empty-ico">👥</div><strong>לא נמצאו משתמשים רשומים תואמים</strong></div>` : ''}
          </div>`,
        footerHtml: `
          <button type="button" class="m-btn m-btn-primary m-btn-lg m-btn-full" id="mPushSendNowBtn" ${selected.size ? '' : 'disabled'}>
            🔔 שלח התראה לטלפון (${selected.size}${activeSelectedCount !== selected.size ? ` • ${activeSelectedCount} פעילים` : ''})
          </button>`,
        onMount(body, foot) {
          const tInp = body.querySelector('#mPushTitleInp');
          const bInp = body.querySelector('#mPushBodyInp');
          const sInp = body.querySelector('#mPushSearchInp');
          const sendBtn = foot.querySelector('#mPushSendNowBtn');
          const statusMsg = body.querySelector('#mPushStatusMsg');

          const syncBtn = () => {
            const actCnt = Array.from(selected).filter(em => {
              const hit = regUsers.find(x => x.email === em);
              return hit && hit.devices > 0;
            }).length;
            sendBtn.disabled = selected.size === 0;
            sendBtn.textContent = `🔔 שלח התראה לטלפון (${selected.size}${actCnt !== selected.size ? ` • ${actCnt} פעילים` : ''})`;
          };

          tInp.addEventListener('input', () => { titleDraft = tInp.value; });
          bInp.addEventListener('input', () => { bodyDraft = bInp.value; });
          body.querySelectorAll('[data-push-mode]').forEach(btn => btn.addEventListener('click', () => {
            const m = btn.dataset.pushMode;
            if (!presets[m]) return;
            pushMode = m;
            titleDraft = presets[m].title;
            bodyDraft = presets[m].body;
            tInp.value = titleDraft;
            bInp.value = bodyDraft;
            body.querySelectorAll('[data-push-mode]').forEach(x => x.classList.toggle('active', x === btn));
          }));

          let _srT = null;
          sInp.addEventListener('input', () => {
            searchQ = sInp.value;
            const sPos = sInp.selectionStart, ePos = sInp.selectionEnd;
            clearTimeout(_srT);
            _srT = setTimeout(() => {
              renderPushSheet();
              const el = document.getElementById('mPushSearchInp');
              if (el) { el.focus(); try { el.setSelectionRange(sPos != null ? sPos : el.value.length, ePos != null ? ePos : el.value.length); } catch (e) {} }
            }, 110);
          });

          body.querySelectorAll('.m-push-u-chk').forEach(chk => chk.addEventListener('change', () => {
            if (chk.checked) selected.add(chk.value);
            else selected.delete(chk.value);
            const row = chk.closest('.m-check-row');
            if (row) row.style.borderColor = chk.checked ? 'var(--primary)' : 'var(--border)';
            syncBtn();
          }));

          body.querySelector('#mPushPickPending').addEventListener('click', () => {
            selected.clear();
            invitedUsers.forEach(u => { if (u.devices > 0 && u.att && u.att.status === 'needsAction') selected.add(u.email); });
            renderPushSheet();
          });
          body.querySelector('#mPushPickAllActive').addEventListener('click', () => {
            selected.clear();
            regUsers.forEach(u => { if (u.devices > 0 && !u.isAdmin) selected.add(u.email); });
            if (!selected.size) regUsers.forEach(u => { if (u.devices > 0) selected.add(u.email); });
            renderPushSheet();
          });
          body.querySelector('#mPushPickNone').addEventListener('click', () => {
            selected.clear();
            renderPushSheet();
          });

          sendBtn.addEventListener('click', async () => {
            const emails = Array.from(selected);
            if (!emails.length) return;
            const cleanTitle = tInp.value.trim();
            const cleanBody = bInp.value.trim();
            if (!cleanTitle) { M.toast('נא להזין כותרת להתראה'); return; }

            sendBtn.disabled = true;
            sendBtn.textContent = '⏳ שולח התראות...';
            statusMsg.classList.add('hidden');

            const targetUrl = `https://achiyasasson.github.io/relashon-1871/?tab=rsvp&ev=${encodeURIComponent(ev.id)}`;
            const res = await M.sendCloudPush({
              target: 'emails',
              emails,
              title: cleanTitle,
              body: cleanBody,
              url: targetUrl,
              tag: 'rsvp-nudge-' + String(ev.id || '').slice(0, 20) + '-' + Date.now()
            });

            if (res && res.status === 'success' && res.sent > 0) {
              M.closeSheet();
              M.toast(`✅ התראת אישור הגעה נשלחה ל-${res.sent} מכשיר/ים! 🔔`);
            } else {
              sendBtn.disabled = false;
              syncBtn();
              statusMsg.textContent = res && res.status === 'success' && res.totalMatched === 0
                ? '⚠️ לאף אחד מהמשתמשים שנבחרו אין כרגע התראות Push מופעלות בטלפון (עליהם ללחוץ פעם אחת "הפעל התראות" באפליקציה).'
                : ('✕ ' + ((res && res.error) || 'לא ניתן לשלוח — ודא ששרת ה-Push הוגדר בהגדרות ההתראות'));
              statusMsg.style.color = 'var(--amber)';
              statusMsg.classList.remove('hidden');
            }
          });
        }
      });
    };

    renderPushSheet();
  };

  // Viewer RSVP Change Request Sheet (for self OR any attendee in the meeting!)
  M.openViewerRsvpRequestSheet = function (ev, preselectedAtt) {
    let picked = 'accepted';
    const atts = M.unifyAttendees(ev);
    const myC = M.findMyContact();
    let defaultKey = '__self__';
    if (preselectedAtt && preselectedAtt.key) {
      defaultKey = preselectedAtt.key;
    } else {
      const selfHit = atts.find(a => a.emails.includes(M.state.email) || (myC && a.contact === myC));
      if (selfHit) defaultKey = selfHit.key;
    }

    const stEmoji = (st) => st === 'accepted' ? '✓' : st === 'tentative' ? '👤' : st === 'declined' ? '✗' : '⏳';

    M.openSheet({
      title: '📋 בקשת שינוי סטטוס מהרל״ש',
      sub: `${ev.summary} • ${M.formatHeShort(M.getEventDateIso(ev))}`,
      html: `
        <div class="m-stack">
          <div class="m-field">
            <label>עבור איזה משתתף הבקשה?</label>
            <select id="mReqTargetSel">
              <option value="__self__" ${defaultKey === '__self__' ? 'selected' : ''}>👤 אני (${M.esc(M.state.displayName || M.state.email)})</option>
              ${atts.map(a => `<option value="${M.esc(a.key)}" ${defaultKey === a.key ? 'selected' : ''}>${stEmoji(a.status)} ${M.esc(a.name)}${a.role ? ' — ' + M.esc(a.role) : ''}</option>`).join('')}
            </select>
          </div>
          <div class="m-segment" id="mReqStSeg">
            <button type="button" class="m-segment-btn active" data-req-st="accepted">✓ מגיע</button>
            <button type="button" class="m-segment-btn" data-req-st="tentative">👤 נציג</button>
            <button type="button" class="m-segment-btn" data-req-st="declined">✕ לא מגיע</button>
          </div>
          <div class="m-field">
            <label>הערה / סיבה / שם נציג</label>
            <textarea id="mReqReason" maxlength="300" placeholder="פרט סיבה או שם הנציג המגיע במקומו..."></textarea>
          </div>
        </div>`,
      footerHtml: `<button type="button" class="m-btn m-btn-primary m-btn-lg" id="mReqSendBtn">שלח בקשה לרל״ש</button>`,
      onMount(body, foot) {
        body.querySelectorAll('[data-req-st]').forEach(b => b.addEventListener('click', () => {
          picked = b.dataset.reqSt;
          body.querySelectorAll('[data-req-st]').forEach(x => x.classList.toggle('active', x === b));
        }));
        foot.querySelector('#mReqSendBtn').addEventListener('click', async () => {
          const reason = body.querySelector('#mReqReason').value.trim();
          if ((picked === 'declined' || picked === 'tentative') && !reason) {
            M.toast('נא לכתוב סיבה או שם נציג');
            return;
          }
          const selKey = body.querySelector('#mReqTargetSel').value;
          const targetAtt = selKey === '__self__' ? null : (atts.find(a => a.key === selKey) || null);
          const btn = foot.querySelector('#mReqSendBtn');
          btn.disabled = true;
          try {
            await M.submitRsvpChangeRequest(ev, picked, reason, targetAtt);
            M.closeSheet();
          } catch (err) {
            btn.disabled = false;
            M.toast('שגיאה בשליחת הבקשה — נסה שוב');
          }
        });
      }
    });
  };

  // ==================== 4. PHONEBOOK TAB ====================
  M.renderers.phonebook = function (main) {
    const s = M.state;
    const isAdmin = s.role === 'admin';
    const q = s.pbSearch.trim().toLowerCase();

    const filters = [
      ['all', 'הכל'],
      ['command', 'פיקוד בכיר'],
      ['hq', 'מטה'],
      ['battalions', 'גדודים'],
      ['assistant', 'עם עוזרת'],
      ['forum:reduced', 'מפח״ט מצומצם'],
      ['forum:expanded', 'מפח״ט מורחב'],
      ['forum:ramat', 'פורום רמ״ט'],
      ['forum:num1', 'מספרי 1']
    ];

    const matchFilter = (c, f) => {
      if (f === 'all') return true;
      if (f === 'command' || f === 'hq' || f === 'battalions') return c.category === f;
      if (f === 'assistant') return !!(c.assistant || c.assistantPhone);
      if (f.startsWith('forum:')) return !!(c.forums && c.forums[f.slice(6)]);
      return true;
    };

    const filtered = s.contacts.filter(c => {
      if (!matchFilter(c, s.pbFilter)) return false;
      if (!q) return true;
      return `${c.role} ${c.firstName} ${c.lastName} ${c.phone} ${c.email} ${c.workEmail} ${c.assistant}`.toLowerCase().includes(q);
    });

    main.innerHTML = `
      <div class="m-stack" style="padding-bottom:${isAdmin ? '68px' : '12px'}">
        <div class="m-search-bar">
          <span class="m-search-ico">🔍</span>
          <input id="mPbSearch" type="search" placeholder="חפש שם, תפקיד, טלפון או מייל..." value="${M.esc(s.pbSearch)}" />
          ${s.pbSearch ? `<button type="button" class="m-search-clear" id="mPbClear">✕</button>` : ''}
        </div>

        <div class="m-pills">
          ${filters.map(([k, l]) => {
            const cnt = s.contacts.filter(c => matchFilter(c, k)).length;
            return `<button type="button" class="m-pill ${s.pbFilter === k ? 'active' : ''}" data-pb-f="${k}">${l} (${cnt})</button>`;
          }).join('')}
        </div>

        <div class="m-pills">
          ${isAdmin ? `<button type="button" class="m-pill" id="mPbBroadcast">📢 רשימות תפוצה</button>` : ''}
          ${isAdmin ? `<button type="button" class="m-pill" id="mPbSyncSheets">📊 סנכרן Sheets</button>` : ''}
          <button type="button" class="m-pill" id="mPbCsv">📥 ייצוא CSV</button>
        </div>

        <div class="m-stack-sm">
          ${filtered.length ? filtered.map((c, idx) => {
            const fullName = M.contactFullName(c);
            const isRedacted = !isAdmin && (c.redacted || M.isSeniorContact(c));
            const forumsList = [];
            if (c.forums && c.forums.reduced) forumsList.push('מצומצם');
            if (c.forums && c.forums.expanded) forumsList.push('מורחב');
            if (c.forums && c.forums.ramat) forumsList.push('רמ״ט');
            if (c.forums && c.forums.num1) forumsList.push('מס׳ 1');

            return `
              <article class="m-contact-card">
                <div class="m-row-between">
                  <div>
                    <div style="font-weight:800;font-size:15.5px">${M.esc(fullName)}</div>
                    <div class="m-subtle" style="font-weight:600;color:var(--primary-text)">${M.esc(c.role)}</div>
                  </div>
                  ${isAdmin ? `<div class="m-row">
                    <button type="button" class="m-icon-btn-sm" data-pb-edit="${idx}" title="ערוך">✏️</button>
                    <button type="button" class="m-icon-btn-sm" data-pb-del="${idx}" title="מחק">🗑️</button>
                  </div>` : ''}
                </div>

                ${forumsList.length ? `<div class="m-row-wrap">${forumsList.map(f => `<span class="m-tag m-tag-blue">${f}</span>`).join('')}</div>` : ''}

                ${isRedacted ? `<div class="m-subtle">🔒 פרטי פיקוד בכיר מוסתרים במצב צפייה</div>` : `
                  <div class="m-stack-sm" style="gap:3px;font-size:13px">
                    ${c.phone ? `<div class="m-dir-ltr" style="text-align:right">📞 ${M.esc(c.phone)}</div>` : ''}
                    ${c.email ? `<div class="m-subtle m-truncate">✉️ ${M.esc(c.email)}</div>` : ''}
                    ${c.workEmail ? `<div class="m-subtle m-truncate">🎖️ ${M.esc(c.workEmail)}</div>` : ''}
                    ${c.assistant ? `<div class="m-subtle">👤 עוזר/ת: ${M.esc(c.assistant)}${c.assistantPhone ? ' (' + M.esc(c.assistantPhone) + ')' : ''}</div>` : ''}
                  </div>
                  <div class="m-contact-actions">
                    ${c.phone ? `<a class="m-contact-act call" href="tel:${M.esc(M.normPhone(c.phone))}">📞 חייג</a>` : `<span class="m-contact-act" style="opacity:0.4">📞</span>`}
                    ${c.phone ? `<a class="m-contact-act wa" href="${M.esc(M.waUrl(c.phone))}" target="_blank" rel="noopener noreferrer">💬 WA</a>` : `<span class="m-contact-act" style="opacity:0.4">💬</span>`}
                    ${c.email ? `<a class="m-contact-act" href="mailto:${M.esc(c.email)}">✉️ מייל</a>` : `<span class="m-contact-act" style="opacity:0.4">✉️</span>`}
                    <button type="button" class="m-contact-act" data-pb-copy="${idx}">📋 העתק</button>
                  </div>
                  ${isAdmin && c.assistantPhone ? `<a class="m-btn m-btn-soft m-btn-xs m-btn-full" href="${M.esc(M.waUrl(c.assistantPhone, `שלום ${c.assistant || ''}, פונה מלשכת 187 לתיאום מול ${c.role || fullName}: `))}" target="_blank" rel="noopener noreferrer">💬 תיאום מול ${M.esc(c.assistant || 'העוזרת')}</a>` : ''}
                `}
              </article>`;
          }).join('') : `<div class="m-card m-empty"><div class="m-empty-ico">📒</div><strong>לא נמצאו אנשי קשר</strong></div>`}
        </div>
      </div>
      ${isAdmin ? `<button type="button" class="m-fab" id="mPbFabAdd">➕ איש קשר</button>` : ''}
    `;

    bindDebouncedSearch(main.querySelector('#mPbSearch'), 'mPbSearch', v => { s.pbSearch = v; });
    const clr = main.querySelector('#mPbClear');
    if (clr) clr.addEventListener('click', () => { s.pbSearch = ''; M.renderCurrentView(); });
    main.querySelectorAll('[data-pb-f]').forEach(b => b.addEventListener('click', () => { s.pbFilter = b.dataset.pbF; M.renderCurrentView(); }));

    main.querySelectorAll('[data-pb-copy]').forEach(b => b.addEventListener('click', () => {
      const c = filtered[Number(b.dataset.pbCopy)];
      if (!c) return;
      const txt = [M.contactFullName(c), c.role, c.phone && 'טלפון: ' + c.phone, c.email && 'מייל: ' + c.email, c.workEmail && 'מייל צבאי: ' + c.workEmail].filter(Boolean).join('\n');
      M.copyText(txt, 'פרטי המפקד הועתקו ✓');
    }));

    main.querySelectorAll('[data-pb-edit]').forEach(b => b.addEventListener('click', () => {
      const c = filtered[Number(b.dataset.pbEdit)];
      const realIdx = s.contacts.indexOf(c);
      if (realIdx >= 0) M.openContactEditSheet(realIdx);
    }));

    main.querySelectorAll('[data-pb-del]').forEach(b => b.addEventListener('click', async () => {
      const c = filtered[Number(b.dataset.pbDel)];
      if (!c || !(await M.confirmSheet('מחיקה מהאלפון', `למחוק את ${M.contactFullName(c)} מהאלפון?`, 'מחק', true))) return;
      s.contacts = s.contacts.filter(x => x !== c);
      M.bumpDataVersion();
      await M.saveBureauData({ contacts: s.contacts });
      try { await M.postAppsScript('save_sheet_contacts', { contacts: s.contacts }); } catch (e) { M.toast('נמחק באתר (שים לב: סנכרון Sheets נכשל)'); }
      M.toast('נמחק מהאלפון ✓');
      M.renderCurrentView();
    }));

    const on = (id, fn) => { const el = main.querySelector(id); if (el) el.addEventListener('click', fn); };
    on('#mPbFabAdd', () => M.openContactEditSheet(-1));
    on('#mPbSyncSheets', () => M.syncLiveFromAppsScript(true));
    on('#mPbBroadcast', () => {
      const emails = filtered.map(c => c.email).filter(Boolean).join(', ');
      const phones = filtered.map(c => c.phone).filter(Boolean).join('\n');
      const fullTxt = filtered.map(c => `${c.role ? c.role + ' — ' : ''}${M.contactFullName(c)}${c.phone ? ' | ' + c.phone : ''}`).join('\n');
      M.openSheet({
        title: `📢 רשימות תפוצה (${filtered.length} נבחרים)`,
        html: `<div class="m-btn-stack">
          <button type="button" class="m-btn m-btn-primary m-btn-full" id="mBcEmails">✉️ העתק את כל המיילים</button>
          <button type="button" class="m-btn m-btn-emerald m-btn-full" id="mBcPhones">📞 העתק את כל הטלפונים</button>
          <button type="button" class="m-btn m-btn-soft m-btn-full" id="mBcFull">📋 העתק אלפון מסונן מלא</button>
        </div>`,
        onMount(body) {
          body.querySelector('#mBcEmails').addEventListener('click', () => M.copyText(emails, 'המיילים הועתקו ✓'));
          body.querySelector('#mBcPhones').addEventListener('click', () => M.copyText(phones, 'הטלפונים הועתקו ✓'));
          body.querySelector('#mBcFull').addEventListener('click', () => M.copyText(fullTxt, 'האלפון הועתק ✓'));
        }
      });
    });
    on('#mPbCsv', () => {
      const escCsv = v => {
        let s = String(v == null ? '' : v);
        if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
        return '"' + s.replace(/"/g, '""') + '"';
      };
      const rows = [['תפקיד', 'שם פרטי', 'שם משפחה', 'טלפון', 'מייל', 'מייל צבאי', 'עוזר/ת'].map(escCsv).join(',')];
      filtered.forEach(c => {
        const red = !isAdmin && (c.redacted || M.isSeniorContact(c));
        rows.push([c.role, c.firstName, c.lastName, red ? '' : c.phone, red ? '' : c.email, red ? '' : c.workEmail, red ? '' : c.assistant].map(escCsv).join(','));
      });
      const blob = new Blob(['\uFEFF' + rows.join('\r\n')], { type: 'text/csv;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'relashon-187-phonebook.csv';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1500);
      M.toast('קובץ CSV הורד ✓');
    });
  };

  M.openContactEditSheet = function (idx) {
    if (M.state.role !== 'admin') return;
    const isNew = idx < 0;
    const c = isNew ? { role: '', firstName: '', lastName: '', phone: '', email: '', workEmail: '', assistant: '', assistantPhone: '', category: 'hq', forums: {} } : M.state.contacts[idx];
    M.openSheet({
      title: isNew ? '➕ הוספת איש קשר' : '✏️ עריכת איש קשר',
      html: `
        <form id="mContactForm" class="m-form-stack">
          <div class="m-field"><label>תפקיד *</label><input name="role" value="${M.esc(c.role)}" required /></div>
          <div class="m-form-grid-2">
            <div class="m-field"><label>שם פרטי *</label><input name="firstName" value="${M.esc(c.firstName)}" required /></div>
            <div class="m-field"><label>שם משפחה</label><input name="lastName" value="${M.esc(c.lastName)}" /></div>
          </div>
          <div class="m-form-grid-2">
            <div class="m-field"><label>טלפון</label><input name="phone" type="tel" dir="ltr" value="${M.esc(c.phone)}" /></div>
            <div class="m-field">
              <label>קטגוריה</label>
              <select name="category">
                <option value="command" ${c.category === 'command' ? 'selected' : ''}>פיקוד בכיר</option>
                <option value="hq" ${c.category === 'hq' ? 'selected' : ''}>מטה החטיבה</option>
                <option value="battalions" ${c.category === 'battalions' ? 'selected' : ''}>גדודים ומג״דים</option>
              </select>
            </div>
          </div>
          <div class="m-field"><label>מייל אישי</label><input name="email" type="email" dir="ltr" value="${M.esc(c.email)}" /></div>
          <div class="m-field"><label>מייל צבאי</label><input name="workEmail" type="email" dir="ltr" value="${M.esc(c.workEmail)}" /></div>
          <div class="m-form-grid-2">
            <div class="m-field"><label>שם עוזר/ת</label><input name="assistant" value="${M.esc(c.assistant)}" /></div>
            <div class="m-field"><label>טלפון עוזר/ת</label><input name="assistantPhone" type="tel" dir="ltr" value="${M.esc(c.assistantPhone)}" /></div>
          </div>
          <div class="m-field">
            <label>פורומים</label>
            <div class="m-form-grid-2">
              <label class="m-check-row"><input type="checkbox" name="f_reduced" ${c.forums && c.forums.reduced ? 'checked' : ''} /><span>מפח״ט מצומצם</span></label>
              <label class="m-check-row"><input type="checkbox" name="f_expanded" ${c.forums && c.forums.expanded ? 'checked' : ''} /><span>מפח״ט מורחב</span></label>
              <label class="m-check-row"><input type="checkbox" name="f_ramat" ${c.forums && c.forums.ramat ? 'checked' : ''} /><span>פורום רמ״ט</span></label>
              <label class="m-check-row"><input type="checkbox" name="f_num1" ${c.forums && c.forums.num1 ? 'checked' : ''} /><span>מספרי 1</span></label>
            </div>
          </div>
        </form>`,
      footerHtml: `<button type="button" class="m-btn m-btn-primary m-btn-lg" id="mContactSaveBtn">💾 שמור לאלפון ול-Sheets</button>`,
      onMount(body, foot) {
        foot.querySelector('#mContactSaveBtn').addEventListener('click', async () => {
          const f = body.querySelector('#mContactForm');
          if (!f.reportValidity()) return;
          const fd = new FormData(f);
          const updated = M.normalizeContact({
            role: fd.get('role'), firstName: fd.get('firstName'), lastName: fd.get('lastName'),
            phone: fd.get('phone'), email: fd.get('email'), workEmail: fd.get('workEmail'),
            assistant: fd.get('assistant'), assistantPhone: fd.get('assistantPhone'),
            category: fd.get('category'),
            forums: {
              reduced: !!fd.get('f_reduced'), expanded: !!fd.get('f_expanded'),
              ramat: !!fd.get('f_ramat'), num1: !!fd.get('f_num1')
            }
          });
          if (isNew) M.state.contacts.push(updated);
          else M.state.contacts[idx] = updated;
          M.bumpDataVersion();
          await M.saveBureauData({ contacts: M.state.contacts });
          try { await M.postAppsScript('save_sheet_contacts', { contacts: M.state.contacts }); } catch (e) {}
          M.closeSheet();
          M.toast('האלפון עודכן בהצלחה ✓');
          M.renderCurrentView();
        });
      }
    });
  };

  // ==================== 5. TASKS TAB (ADMIN ONLY, CLEAN-ROOM) ====================
  M.renderers.tasks = function (main) {
    const s = M.state;
    if (s.role !== 'admin') { M.switchTab('overview'); return; }

    // Ensure expired daily tasks are purged automatically (with in-flight guard)
    const today = M.getTodayIsoIl();
    const hasExpiredDaily = s.tasks.some(tk => M.isDailyAutoTask(tk) && M.getTaskDateIso(tk) && M.getTaskDateIso(tk) < today);
    if (hasExpiredDaily && !M._purgingDaily) {
      M._purgingDaily = true;
      M.purgeExpiredDailyTasks(true).finally(() => { M._purgingDaily = false; });
    }

    const prioRank = { urgent: 0, high: 1, normal: 2, low: 3 };
    const sortedAll = s.tasks.slice().sort((a, b) => {
      if (!!a.completed !== !!b.completed) return a.completed ? 1 : -1;
      const pa = prioRank[a.priority] ?? 2;
      const pb = prioRank[b.priority] ?? 2;
      if (pa !== pb) return pa - pb;
      const da = M.calculateTaskDueInfo(a.dueDate, a.completed).diffDays;
      const db = M.calculateTaskDueInfo(b.dueDate, b.completed).diffDays;
      return da - db;
    });

    const q = s.taskSearch.trim().toLowerCase();
    const filtered = sortedAll.filter(tk => {
      if (s.taskFilter === 'pending' && tk.completed) return false;
      if (s.taskFilter === 'urgent' && (tk.completed || tk.priority !== 'urgent')) return false;
      if (s.taskFilter === 'high' && (tk.completed || tk.priority !== 'high')) return false;
      if (s.taskFilter === 'completed' && !tk.completed) return false;
      if (s.taskAssignee !== 'all' && (tk.assignee || '') !== s.taskAssignee) return false;
      if (q && !`${tk.title || ''} ${tk.assignee || ''} ${tk.notes || ''} ${tk.dueDate || ''}`.toLowerCase().includes(q)) return false;
      return true;
    });

    const WF = window.RelashonScheduleWF;
    const assignees = Array.from(new Set(s.tasks.map(t => t.assignee).filter(Boolean))).sort();
    const activeCnt = s.tasks.filter(t => !t.completed).length;
    const urgentCnt = s.tasks.filter(t => !t.completed && t.priority === 'urgent').length;
    const doneCnt = s.tasks.filter(t => t.completed).length;
    const swAll = WF ? s.tasks.filter(t => WF.isScheduleTask(t)) : [];
    const swActiveCnt = swAll.filter(t => !t.completed).length;

    const todayEvs = s.events
      .filter(ev => M.getEventDateIso(ev) === today)
      .sort((a, b) => String(a.start).localeCompare(String(b.start)));

    const renderScheduleTaskCard = tk => {
      const wf = WF.ensureWorkflow(tk);
      const meta = WF.getStageMeta(wf.stage);
      const pct = WF.computeProgress(wf);
      const linkedEv = WF.findLinkedEvent(tk, s.events);
      const evAtts = linkedEv ? M.unifyAttendees(linkedEv) : [];
      const acc = evAtts.filter(a => a.status === 'accepted').length;
      const pend = evAtts.filter(a => a.status === 'needsAction').length;
      const isConflict = meta.branch === 'conflict';
      const tagCls = tk.completed ? 'm-tag-emerald' : isConflict ? 'm-tag-red' : 'm-tag-blue';
      return `
        <article class="m-sw-card ${isConflict ? 'is-conflict' : ''} ${tk.completed ? 'done' : ''}">
          <button type="button" class="m-sw-card-btn" data-sw-open="${M.esc(tk.id)}">
            <div class="m-row-wrap" style="gap:5px;margin-bottom:5px">
              <span class="m-tag ${tagCls}">${meta.icon} ${M.esc(meta.shortTitle)}</span>
              ${wf.round > 1 ? `<span class="m-tag m-tag-amber">🔁 סבב ${wf.round}</span>` : ''}
              ${tk.priority === 'urgent' && !tk.completed ? '<span class="m-tag m-tag-red">🔴 דחוף</span>' : ''}
            </div>
            <div class="m-task-title" style="margin:0 0 4px">${M.esc(tk.title)}</div>
            <div class="m-subtle" style="margin-bottom:8px">
              🎖️ ${M.esc(wf.targetOfficer || '—')}${wf.proposedDate ? ` • 📅 ${M.esc(WF.formatDateShort(wf.proposedDate))} ${M.esc(wf.proposedStartTime || '')}` : ''}${wf.location ? ` • 📍 ${M.esc(wf.location)}` : ''}
            </div>
            <div class="m-sw-bar"><div class="m-sw-bar-fill ${isConflict ? 'conflict' : tk.completed ? 'done' : ''}" style="width:${pct}%"></div></div>
            <div class="m-row-between" style="margin-top:6px;font-size:12px">
              <strong style="color:var(--primary-text)">${tk.completed ? 'צפה בסיכום ◀' : 'התקדם בשלבים ◀'}</strong>
              <span class="m-subtle">${pct}%</span>
            </div>
          </button>
          ${linkedEv ? `
            <div class="m-sw-card-rsvp">
              <span class="m-subtle" style="font-weight:700">👥 אישורי הגעה: ✓${acc} • ⏳${pend}</span>
              <button type="button" class="m-btn m-btn-primary-soft m-btn-xs" data-sw-rsvp-ev="${M.esc(linkedEv.id)}">🔗 פתח באישורים</button>
            </div>` : ''}
        </article>`;
    };

    const renderDailyTaskCard = tk => {
      const isBriefing = /תדריך בוקר|לו״ז יומי|לו"ז יומי/.test(tk.title || '');
      const previewHtml = isBriefing
        ? `<div class="m-daily-preview">
            <div class="m-row-between" style="font-size:12px;font-weight:800;color:var(--text-2)">
              <span>📅 לו״ז היום (${M.formatHeShort(today)})</span>
              <span class="m-tag m-tag-blue">${todayEvs.length} אירועים</span>
            </div>
            ${todayEvs.length ? todayEvs.slice(0, 5).map(ev => `
              <div class="m-daily-ev-row">
                <span class="m-daily-ev-clock">${M.esc(ev.allDay ? 'כל היום' : M.formatIsoClockIl(ev.start))}</span>
                <span class="m-truncate" style="flex:1;font-weight:600">${M.esc(ev.summary)}</span>
              </div>`).join('') + (todayEvs.length > 5 ? `<div class="m-subtle" style="text-align:center">+ עוד ${todayEvs.length - 5} אירועים נוספים</div>` : '')
            : `<div class="m-subtle">אין אירועים רשומים להיום ביומן</div>`}
          </div>`
        : (tk.notes ? `<div class="m-daily-preview"><div class="m-daily-notes-snippet">${M.esc(tk.notes)}</div></div>` : '');

      return `
        <article class="m-daily-task-card ${tk.completed ? 'done' : ''}">
          <div class="m-daily-head">
            <button type="button" class="m-task-check" data-tk-toggle="${M.esc(tk.id)}" aria-label="סמן הושלם">${tk.completed ? '✓' : ''}</button>
            <div style="flex:1;min-width:0">
              <div class="m-row-wrap" style="margin-bottom:4px">
                <span class="m-daily-banner-pill">🔄 משימה יומית • נמחקת בחצות</span>
                ${tk.assignee ? `<span class="m-tag m-tag-blue">👤 ${M.esc(tk.assignee)}</span>` : ''}
                ${tk.priority === 'urgent' ? '<span class="m-tag m-tag-red">🔴 דחוף</span>' : ''}
              </div>
              <button type="button" style="text-align:right;width:100%" data-tk-open="${M.esc(tk.id)}">
                <div class="m-task-title" style="font-size:15.5px;margin:0">${M.esc(tk.title)}</div>
              </button>
            </div>
          </div>
          ${previewHtml}
          <div class="m-daily-actions">
            ${isBriefing ? `<button type="button" class="m-btn m-btn-primary-soft m-btn-xs" data-tk-brief-view="${M.esc(tk.id)}">📋 פתח תדריך מלא</button>` : `<button type="button" class="m-btn m-btn-soft m-btn-xs" data-tk-open="${M.esc(tk.id)}">✏️ ערוך</button>`}
            <button type="button" class="m-btn m-btn-emerald-soft m-btn-xs" data-tk-wa="${M.esc(tk.id)}">💬 ${isBriefing ? 'שלח תדריך' : 'תזכורת WA'}</button>
            ${isBriefing ? `<button type="button" class="m-btn m-btn-soft m-btn-xs" data-tk-brief-refresh="1">🔄 רענן לו״ז</button>` : ''}
          </div>
        </article>`;
    };

    const renderTaskCard = tk => {
      if (WF && WF.isScheduleTask(tk)) return renderScheduleTaskCard(tk);
      if (M.isDailyAutoTask(tk)) return renderDailyTaskCard(tk);
      const due = M.calculateTaskDueInfo(tk.dueDate, tk.completed);
      const pTag = tk.priority === 'urgent' ? '<span class="m-tag m-tag-red">🔴 דחוף</span>'
        : tk.priority === 'high' ? '<span class="m-tag m-tag-amber">🟠 גבוה</span>'
        : '';
      return `
        <article class="m-task-card prio-${M.esc(tk.priority || 'normal')} ${tk.completed ? 'done' : ''}">
          <button type="button" class="m-task-check" data-tk-toggle="${M.esc(tk.id)}" aria-label="סמן הושלם">${tk.completed ? '✓' : ''}</button>
          <button type="button" class="m-task-body" data-tk-open="${M.esc(tk.id)}">
            <div class="m-task-title">${M.esc(tk.title)}</div>
            ${tk.notes ? `<div class="m-subtle m-truncate" style="margin-bottom:5px">${M.esc(tk.notes)}</div>` : ''}
            <div class="m-row-wrap">
              ${pTag}
              ${tk.assignee ? `<span class="m-tag m-tag-blue">👤 ${M.esc(tk.assignee)}</span>` : ''}
              ${due.label ? `<span class="m-tag ${due.overdue ? 'm-tag-red' : 'm-tag-gray'}">📅 ${M.esc(due.label)}</span>` : ''}
            </div>
          </button>
          <button type="button" class="m-icon-btn-sm" data-tk-wa="${M.esc(tk.id)}" title="תזכורת WA">💬</button>
        </article>`;
    };

    let listHtml = '';
    if (s.taskView === 'schedule' && WF) {
      if (!s.swFilter) s.swFilter = 'active';
      const swFiltered = swAll.filter(tk => {
        const wf = WF.ensureWorkflow(tk);
        if (s.swFilter === 'active' && tk.completed) return false;
        if (s.swFilter === 'done' && !tk.completed) return false;
        if (s.swFilter === 'conflict' && (tk.completed || !['conflict_choice', 'reschedule_attempt', 'cannot_move_consult'].includes(wf.stage))) return false;
        if (s.swFilter === 'rsvp' && (tk.completed || wf.stage !== 'rsvp_followup')) return false;
        if (q && !`${tk.title || ''} ${wf.targetOfficer} ${wf.assistantName} ${wf.source} ${tk.notes || ''}`.toLowerCase().includes(q)) return false;
        return true;
      });
      const swConflictCnt = swAll.filter(t => !t.completed && ['conflict_choice', 'reschedule_attempt', 'cannot_move_consult'].includes(WF.ensureWorkflow(t).stage)).length;
      const swRsvpCnt = swAll.filter(t => !t.completed && WF.ensureWorkflow(t).stage === 'rsvp_followup').length;
      const swDoneCnt = swAll.filter(t => t.completed).length;
      listHtml = `
        <div class="m-pills">
          ${[['active', `פעילים (${swActiveCnt})`], ['conflict', `🔀 לא מסתדר (${swConflictCnt})`], ['rsvp', `👥 אישורי הגעה (${swRsvpCnt})`], ['done', `✅ הושלמו (${swDoneCnt})`], ['all', `הכל (${swAll.length})`]].map(([k, l]) =>
            `<button type="button" class="m-pill ${s.swFilter === k ? 'active' : ''}" data-sw-f="${k}">${l}</button>`
          ).join('')}
        </div>
        <div class="m-stack-sm">
          ${swFiltered.length
            ? swFiltered.map(renderScheduleTaskCard).join('')
            : `<div class="m-card m-empty"><div class="m-empty-ico">📅</div><strong>אין משימות לו״ז חדש כאן</strong>לחץ על "➕ לו״ז חדש" כדי לפתוח זימון ולעקוב שלב אחרי שלב</div>`}
        </div>`;
    } else if (s.taskView === 'kanban') {
      const kBase = q ? sortedAll.filter(tk => `${tk.title || ''} ${tk.assignee || ''} ${tk.notes || ''} ${tk.dueDate || ''}`.toLowerCase().includes(q)) : sortedAll;
      const isSw = t => !!(WF && WF.isScheduleTask(t));
      const cols = {
        schedule: kBase.filter(t => !t.completed && isSw(t)),
        urgent: kBase.filter(t => !t.completed && !isSw(t) && t.priority === 'urgent'),
        active: kBase.filter(t => !t.completed && !isSw(t) && t.priority !== 'urgent'),
        done: kBase.filter(t => t.completed)
      };
      const curList = cols[s.taskKanbanCol] || cols.schedule;
      listHtml = `
        <div class="m-pills">
          <button type="button" class="m-pill ${s.taskKanbanCol === 'schedule' ? 'active' : ''}" data-tk-col="schedule">📅 לו״ז חדש (${cols.schedule.length})</button>
          <button type="button" class="m-pill ${s.taskKanbanCol === 'urgent' ? 'active' : ''}" data-tk-col="urgent">🔴 דחוף (${cols.urgent.length})</button>
          <button type="button" class="m-pill ${s.taskKanbanCol === 'active' ? 'active' : ''}" data-tk-col="active">🔵 בטיפול (${cols.active.length})</button>
          <button type="button" class="m-pill ${s.taskKanbanCol === 'done' ? 'active' : ''}" data-tk-col="done">✅ הושלם (${cols.done.length})</button>
        </div>
        <div class="m-stack-sm">${curList.length ? curList.map(renderTaskCard).join('') : '<div class="m-card m-empty">אין משימות בעמודה זו</div>'}</div>`;
    } else {
      const dailyList = filtered.filter(t => M.isDailyAutoTask(t));
      const regularList = filtered.filter(t => !M.isDailyAutoTask(t));
      listHtml = filtered.length ? `
        <div class="m-stack">
          ${dailyList.length ? `<div class="m-stack-sm"><div class="m-subtle" style="font-weight:800;color:var(--purple)">☀️ משימות יומיות להיום (${dailyList.length})</div>${dailyList.map(renderDailyTaskCard).join('')}</div>` : ''}
          ${regularList.length ? `<div class="m-stack-sm">${dailyList.length ? `<div class="m-subtle" style="font-weight:800">📋 משימות לשכה שוטפות (${regularList.length})</div>` : ''}${regularList.map(renderTaskCard).join('')}</div>` : ''}
        </div>`
        : '<div class="m-card m-empty"><div class="m-empty-ico">✅</div><strong>הרשימה נקייה!</strong>אין משימות תואמות לסינון</div>';
    }

    main.innerHTML = `
      <div class="m-stack" style="padding-bottom:68px">
        <div class="m-segment">
          <button type="button" class="m-segment-btn ${s.taskView === 'list' ? 'active' : ''}" data-tk-view="list">📋 רשימה</button>
          <button type="button" class="m-segment-btn ${s.taskView === 'kanban' ? 'active' : ''}" data-tk-view="kanban">📊 קנבן</button>
          <button type="button" class="m-segment-btn ${s.taskView === 'schedule' ? 'active' : ''}" data-tk-view="schedule">📅 לו״ז (${swActiveCnt})</button>
        </div>

        <div class="m-search-bar">
          <span class="m-search-ico">🔍</span>
          <input id="mTkSearch" type="search" placeholder="חפש משימה או אחראי..." value="${M.esc(s.taskSearch)}" />
          ${s.taskSearch ? `<button type="button" class="m-search-clear" id="mTkClear">✕</button>` : ''}
        </div>

        ${s.taskView === 'list' ? `
          <div class="m-pills">
            ${[['pending', `בטיפול (${activeCnt})`], ['urgent', `🔴 דחוף (${urgentCnt})`], ['high', '🟠 גבוה'], ['completed', `✅ הושלמו (${doneCnt})`], ['all', `הכל (${s.tasks.length})`]].map(([k, l]) =>
              `<button type="button" class="m-pill ${s.taskFilter === k ? 'active' : ''}" data-tk-f="${k}">${l}</button>`
            ).join('')}
          </div>
          <div class="m-field">
            <select id="mTkAssigneeSel">
              <option value="all">👤 כל האחראים</option>
              ${assignees.map(a => `<option value="${M.esc(a)}" ${s.taskAssignee === a ? 'selected' : ''}>${M.esc(a)}</option>`).join('')}
            </select>
          </div>` : ''}

        <div class="m-pills">
          <button type="button" class="m-pill" id="mTkAddSwBtn">📅 + לו״ז חדש</button>
          <button type="button" class="m-pill" id="mTkGeminiSyncBtn">✨ סנכרן ג׳מיני</button>
          <button type="button" class="m-pill" id="mTkBriefBtn">☀️ תדריך בוקר 08:00</button>
          <button type="button" class="m-pill" id="mTkCopyWaBtn">💬 העתק ל-WA</button>
          <button type="button" class="m-pill" id="mTkCleanOldBtn">🧹 נקה ישנות</button>
          ${doneCnt ? `<button type="button" class="m-pill" id="mTkCleanDoneBtn">🗑️ נקה הושלמו</button>` : ''}
        </div>

        ${listHtml}
      </div>
      <button type="button" class="m-fab" id="mTkFabAdd">${s.taskView === 'schedule' ? '📅 לו״ז חדש' : '➕ משימה חדשה'}</button>
    `;

    main.querySelectorAll('[data-tk-view]').forEach(b => b.addEventListener('click', () => { s.taskView = b.dataset.tkView; M.renderCurrentView(); }));
    main.querySelectorAll('[data-tk-col]').forEach(b => b.addEventListener('click', () => { s.taskKanbanCol = b.dataset.tkCol; M.renderCurrentView(); }));
    main.querySelectorAll('[data-tk-f]').forEach(b => b.addEventListener('click', () => { s.taskFilter = b.dataset.tkF; M.renderCurrentView(); }));
    main.querySelectorAll('[data-sw-f]').forEach(b => b.addEventListener('click', () => { s.swFilter = b.dataset.swF; M.renderCurrentView(); }));
    main.querySelectorAll('[data-sw-open]').forEach(b => b.addEventListener('click', () => M.openScheduleWorkflowSheet && M.openScheduleWorkflowSheet(b.dataset.swOpen)));
    main.querySelectorAll('[data-sw-rsvp-ev]').forEach(b => b.addEventListener('click', () => {
      s.rsvpMode = 'meetings';
      s.rsvpEventId = b.dataset.swRsvpEv;
      M.switchTab('rsvp');
    }));

    bindDebouncedSearch(main.querySelector('#mTkSearch'), 'mTkSearch', v => { s.taskSearch = v; });
    const clr = main.querySelector('#mTkClear');
    if (clr) clr.addEventListener('click', () => { s.taskSearch = ''; M.renderCurrentView(); });
    const asel = main.querySelector('#mTkAssigneeSel');
    if (asel) asel.addEventListener('change', () => { s.taskAssignee = asel.value; M.renderCurrentView(); });

    main.querySelectorAll('[data-tk-toggle]').forEach(b => b.addEventListener('click', async () => {
      const tk = s.tasks.find(x => String(x.id) === String(b.dataset.tkToggle));
      if (!tk) return;
      tk.completed = !tk.completed;
      await M.saveBureauData({ tasks: s.tasks });
      M.renderCurrentView();
    }));

    main.querySelectorAll('[data-tk-open]').forEach(b => b.addEventListener('click', () => M.openTaskEditSheet(b.dataset.tkOpen)));
    main.querySelectorAll('[data-tk-brief-refresh]').forEach(b => b.addEventListener('click', () => M.triggerDailyBriefingTask(false).then(() => M.toast('תדריך הבוקר רוענן מהיומן ✓'))));
    main.querySelectorAll('[data-tk-brief-view]').forEach(b => b.addEventListener('click', () => {
      const briefTxt = M.buildDailyBriefingText(today);
      M.openSheet({
        title: `☀️ תדריך בוקר ולו״ז — ${M.formatHeShort(today)}`,
        sub: `${todayEvs.length} אירועים היום • ${M.getHebrewCalendarDate(today)}`,
        html: `
          <div class="m-stack">
            ${todayEvs.length ? todayEvs.map(ev => {
              const atts = M.unifyAttendees(ev);
              const acc = atts.filter(a => a.status === 'accepted').length;
              return `<button type="button" class="m-card m-card-tight" style="text-align:right" data-open-ev="${M.esc(ev.id)}">
                <div class="m-row-between">
                  <strong style="color:var(--primary-text)" class="m-mono">${M.esc(ev.allDay ? 'כל היום' : M.formatIsoClockIl(ev.start) + '–' + M.formatIsoClockIl(ev.end))}</strong>
                  ${atts.length ? `<span class="m-tag m-tag-emerald">✓ ${acc}/${atts.length}</span>` : ''}
                </div>
                <div style="font-weight:800;margin-top:3px">${M.esc(ev.summary)}</div>
                ${ev.location ? `<div class="m-subtle">📍 ${M.esc(ev.location)}</div>` : ''}
              </button>`;
            }).join('') : '<div class="m-empty">אין אירועים מתוכננים להיום</div>'}
          </div>`,
        footerHtml: `<button type="button" class="m-btn m-btn-soft" id="mBrSheetCopy">📋 העתק ל-WA</button><button type="button" class="m-btn m-btn-emerald" id="mBrSheetWa">💬 שלח ב-WA</button>`,
        onMount(body, foot) {
          wireEventCards(body);
          foot.querySelector('#mBrSheetCopy').addEventListener('click', () => M.copyText(briefTxt, 'תדריך הבוקר הועתק ✓'));
          foot.querySelector('#mBrSheetWa').addEventListener('click', () => window.open(M.waUrl('', briefTxt), '_blank', 'noopener,noreferrer'));
        }
      });
    }));
    main.querySelectorAll('[data-tk-wa]').forEach(b => b.addEventListener('click', () => {
      const tk = s.tasks.find(x => String(x.id) === String(b.dataset.tkWa));
      if (!tk) return;
      if (/תדריך בוקר|לו״ז יומי|לו"ז יומי/.test(tk.title || '')) {
        window.open(M.waUrl('', M.buildDailyBriefingText(today)), '_blank', 'noopener,noreferrer');
        return;
      }
      const c = s.contacts.find(x => x.role === tk.assignee || M.contactFullName(x) === tk.assignee);
      const msg = `📌 תזכורת למשימה: *${tk.title}*${tk.dueDate ? '\n📅 יעד: ' + tk.dueDate : ''}${tk.notes ? '\n📝 ' + tk.notes : ''}\n— לשכת 187 🫡`;
      window.open(M.waUrl(c ? c.phone : '', msg), '_blank', 'noopener,noreferrer');
    }));

    const on = (id, fn) => { const el = main.querySelector(id); if (el) el.addEventListener('click', fn); };
    on('#mTkFabAdd', () => s.taskView === 'schedule' && M.openNewScheduleSheet ? M.openNewScheduleSheet(null) : M.openTaskEditSheet(null));
    on('#mTkAddSwBtn', () => M.openNewScheduleSheet && M.openNewScheduleSheet(null));
    on('#mTkGeminiSyncBtn', async () => {
      if (M.state.role !== 'admin') return;
      M.toast('⏳ מסנכרן עם ג׳מיני...');
      try {
        const res = await M.postAppsScript('sync_gemini_tasks', {});
        if (res && res.status === 'needs_auth') {
          M.toast('⚙️ הרץ פעם אחת setupGeminiTasksSync ב-Apps Script ואשר Google Tasks');
          return;
        }
        if (res && res.status === 'success') {
          if (Array.isArray(res.tasks)) {
            M.state.tasks = res.tasks;
            await M.saveBureauData({ tasks: M.state.tasks });
            M.renderCurrentView();
          }
          const tot = (res.imported || 0) + (res.updatedFromGemini || 0) + (res.pushedToGemini || 0);
          M.toast(tot > 0 ? `✨ סונכרן! נקלטו ${res.imported || 0}, עודכנו ${res.updatedFromGemini || 0}, נשלחו ${res.pushedToGemini || 0}` : '✨ הכל מסונכרן עם ג׳מיני ✓');
        }
      } catch (e) { M.toast('שגיאה בסנכרון מול ג׳מיני'); }
    });
    on('#mTkBriefBtn', () => M.triggerDailyBriefingTask(true));
    on('#mTkCopyWaBtn', () => {
      const active = sortedAll.filter(t => !t.completed);
      const txt = `*📋 משימות לשכה פתוחות (${active.length})*\n\n` + active.map((t, i) => `${i + 1}. ${t.priority === 'urgent' ? '🔴 ' : ''}${t.title}${t.assignee ? ' (' + t.assignee + ')' : ''}${t.dueDate ? ' • ' + t.dueDate : ''}`).join('\n');
      M.copyText(txt, 'רשימת המשימות הועתקה ל-WA ✓');
    });
    on('#mTkCleanOldBtn', async () => {
      const stale = s.tasks.filter(t => {
        if (M.isDailyAutoTask(t) && M.getTaskDateIso(t) && M.getTaskDateIso(t) < today) return true;
        return !t.completed && M.calculateTaskDueInfo(t.dueDate, false).diffDays <= -7;
      });
      if (!stale.length) { M.toast('אין משימות ישנות (>7 ימים) לניקוי ✓'); return; }
      if (!(await M.confirmSheet('ניקוי משימות ישנות', `למחוק ${stale.length} משימות ישנות (מעל 7 ימי איחור / יומיות ישנות)?`, 'מחק ישנות', true))) return;
      const staleSet = new Set(stale.map(t => t.id));
      s.tasks = s.tasks.filter(t => !staleSet.has(t.id));
      await M.saveBureauData({ tasks: s.tasks });
      M.toast(`נוקו ${stale.length} משימות ישנות ✓`);
      M.renderCurrentView();
    });
    on('#mTkCleanDoneBtn', async () => {
      if (!(await M.confirmSheet('ניקוי משימות שהושלמו', 'למחוק את כל המשימות שהושלמו?', 'נקה הכל', true))) return;
      s.tasks = s.tasks.filter(t => !t.completed);
      await M.saveBureauData({ tasks: s.tasks });
      M.toast('המשימות שהושלמו נמחקו ✓');
      M.renderCurrentView();
    });
  };

  M.openTaskEditSheet = function (taskId) {
    if (M.state.role !== 'admin') return;
    const tk = taskId != null ? M.state.tasks.find(x => String(x.id) === String(taskId)) : null;
    const isNew = !tk;
    const today = M.getTodayIsoIl();
    const isDaily = tk ? M.isDailyAutoTask(tk) : false;
    let initDueIso = '';
    if (tk && tk.dueDate) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(tk.dueDate)) initDueIso = tk.dueDate;
      else {
        const dm = String(tk.dueDate).match(/^(\d{1,2})[./](\d{1,2})(?:[./](\d{2,4}))?$/);
        if (dm) {
          const [ty, tm] = today.split('-').map(Number);
          const dd = Number(dm[1]), mm = Number(dm[2]);
          let yy = dm[3] ? (dm[3].length === 2 ? 2000 + Number(dm[3]) : Number(dm[3])) : ty;
          if (!dm[3] && mm < tm - 6) yy = ty + 1;
          initDueIso = `${yy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
        }
      }
    }

    M.openSheet({
      title: isNew ? '➕ משימה חדשה' : '✏️ עריכת משימה',
      html: `
        <form id="mTaskForm" class="m-form-stack">
          <div class="m-field"><label>כותרת המשימה *</label><input name="title" value="${M.esc(tk ? tk.title : '')}" required placeholder="מה צריך לבצע?" /></div>
          <div class="m-form-grid-2">
            <div class="m-field">
              <label>אחראי</label>
              <input name="assignee" list="mTaskAssigneeList" value="${M.esc(tk ? tk.assignee : 'רל״ש')}" />
              <datalist id="mTaskAssigneeList">
                <option value="רל״ש"></option>
                ${M.state.contacts.map(c => `<option value="${M.esc(c.role || M.contactFullName(c))}"></option>`).join('')}
              </datalist>
            </div>
            <div class="m-field">
              <label>דחיפות</label>
              <select name="priority">
                <option value="urgent" ${tk && tk.priority === 'urgent' ? 'selected' : ''}>🔴 דחוף ביותר</option>
                <option value="high" ${tk && tk.priority === 'high' ? 'selected' : ''}>🟠 עדיפות גבוהה</option>
                <option value="normal" ${!tk || tk.priority === 'normal' ? 'selected' : ''}>🔵 רגילה</option>
                <option value="low" ${tk && tk.priority === 'low' ? 'selected' : ''}>⚪ נמוכה</option>
              </select>
            </div>
          </div>
          <div class="m-field">
            <label>תאריך יעד</label>
            <input name="dueDate" id="mTkDueInp" type="date" value="${M.esc(initDueIso)}" />
            <div class="m-pills" style="margin-top:4px">
              <button type="button" class="m-pill" data-due-set="${today}">היום</button>
              <button type="button" class="m-pill" data-due-set="${M.addDaysIso(today, 1)}">מחר</button>
              <button type="button" class="m-pill" data-due-set="${M.addDaysIso(today, 7)}">שבוע</button>
              <button type="button" class="m-pill" data-due-set="">ללא</button>
            </div>
          </div>
          <label class="m-check-row">
            <input type="checkbox" name="isDailyTask" ${isDaily ? 'checked' : ''} />
            <span>🔄 משימה יומית (תימחק אוטומטית בסוף היום)</span>
          </label>
          <div class="m-field"><label>הערות ופירוט</label><textarea name="notes" rows="4">${M.esc(tk ? tk.notes : '')}</textarea></div>
        </form>`,
      footerHtml: `${!isNew ? `<button type="button" class="m-btn m-btn-danger-soft" id="mTkDelBtn">🗑️ מחק</button>` : ''}<button type="button" class="m-btn m-btn-primary m-btn-lg" id="mTkSaveBtn">💾 שמור משימה</button>`,
      onMount(body, foot) {
        body.querySelectorAll('[data-due-set]').forEach(b => b.addEventListener('click', () => {
          body.querySelector('#mTkDueInp').value = b.dataset.dueSet;
        }));
        const del = foot.querySelector('#mTkDelBtn');
        if (del && tk) del.addEventListener('click', async () => {
          if (!(await M.confirmSheet('מחיקת משימה', `למחוק את "${tk.title}"?`, 'מחק', true))) return;
          M.state.tasks = M.state.tasks.filter(x => x.id !== tk.id);
          await M.saveBureauData({ tasks: M.state.tasks });
          M.toast('המשימה נמחקה');
          M.renderCurrentView();
        });
        foot.querySelector('#mTkSaveBtn').addEventListener('click', async () => {
          const f = body.querySelector('#mTaskForm');
          if (!f.reportValidity()) return;
          const fd = new FormData(f);
          const daily = !!fd.get('isDailyTask');
          const due = String(fd.get('dueDate') || '').trim();
          if (isNew) {
            M.state.tasks.unshift({
              id: Date.now(),
              title: String(fd.get('title') || '').trim(),
              assignee: String(fd.get('assignee') || 'רל״ש').trim(),
              priority: String(fd.get('priority') || 'normal'),
              dueDate: due || (daily ? today : ''),
              notes: String(fd.get('notes') || '').trim(),
              isDailyTask: daily,
              dailyDate: daily ? (due || today) : '',
              completed: false,
              createdAt: new Date().toISOString()
            });
          } else {
            tk.title = String(fd.get('title') || '').trim();
            tk.assignee = String(fd.get('assignee') || 'רל״ש').trim();
            tk.priority = String(fd.get('priority') || 'normal');
            tk.dueDate = due || (daily ? today : '');
            tk.notes = String(fd.get('notes') || '').trim();
            tk.isDailyTask = daily;
            tk.dailyDate = daily ? (due || today) : '';
          }
          await M.saveBureauData({ tasks: M.state.tasks });
          M.closeSheet();
          M.toast(isNew ? 'המשימה נוספה ✓' : 'המשימה עודכנה ✓');
          M.renderCurrentView();
        });
      }
    });
  };

  // ==================== 5B. MOBILE NEW SCHEDULE WORKFLOW SHEETS ====================
  M.openNewScheduleSheet = function (existingTaskId) {
    const WF = window.RelashonScheduleWF;
    if (!WF || M.state.role !== 'admin') return;
    const tk = existingTaskId != null ? M.state.tasks.find(x => String(x.id) === String(existingTaskId)) : null;
    const wf = tk ? WF.ensureWorkflow(tk) : null;
    const today = M.getTodayIsoIl();
    const contacts = M.state.contacts || [];
    const existingEmails = new Set((wf && wf.invitees || []).map(x => (x.email || '').toLowerCase()).filter(Boolean));

    M.openSheet({
      title: tk ? '✏️ עריכת זימון / לו״ז חדש' : '📅 הכנסת משימת לו״ז חדש',
      sub: 'שלב 1: קבלת הזימון — ייפתח מסלול השלבים המלא',
      html: `
        <form id="mSwCreateForm" class="m-form-stack">
          <div class="m-field"><label>כותרת הדיון / הזימון *</label><input name="title" required value="${M.esc(tk ? tk.title : '')}" placeholder="למשל: הערכת מצב עם אוגדה / סיור גזרה" /></div>
          <div class="m-form-grid-2">
            <div class="m-field">
              <label>בכיר מוביל</label>
              <select id="mSwOfficerSel">
                <option value="">— בחר מאלפון —</option>
                ${contacts.map((c, i) => `<option value="${M.esc(c.role || M.contactFullName(c))}" data-cidx="${i}" ${wf && wf.targetOfficer === (c.role || M.contactFullName(c)) ? 'selected' : ''}>${M.esc((c.role || M.contactFullName(c)) + (c.role ? ' — ' + M.contactFullName(c) : ''))}</option>`).join('')}
              </select>
            </div>
            <div class="m-field">
              <label>או שם/תפקיד בכיר</label>
              <input name="targetOfficer" id="mSwOfficerInp" value="${M.esc(wf ? wf.targetOfficer : 'מח״ט')}" />
            </div>
          </div>
          <div class="m-form-grid-2">
            <div class="m-field"><label>עוזר/ת (מהאלפון)</label><input name="assistantName" id="mSwAsstName" value="${M.esc(wf ? wf.assistantName : '')}" placeholder="שם עוזר/ת" /></div>
            <div class="m-field"><label>טלפון עוזר/ת</label><input name="assistantPhone" id="mSwAsstPhone" type="tel" dir="ltr" value="${M.esc(wf ? wf.assistantPhone : '')}" placeholder="050-0000000" /></div>
          </div>
          <div class="m-field"><label>תאריך מוצע</label><input name="proposedDate" type="date" value="${M.esc(wf && wf.proposedDate ? wf.proposedDate : today)}" /></div>
          <div class="m-form-grid-2">
            <div class="m-field"><label>התחלה</label><input name="proposedStartTime" type="time" value="${M.esc(wf ? wf.proposedStartTime : '10:00')}" /></div>
            <div class="m-field"><label>סיום</label><input name="proposedEndTime" type="time" value="${M.esc(wf ? wf.proposedEndTime : '11:00')}" /></div>
          </div>
          <div class="m-form-grid-2">
            <div class="m-field"><label>מיקום / זום</label><input name="location" value="${M.esc(wf ? wf.location : '')}" placeholder="חדר דיונים / זום" /></div>
            <div class="m-field"><label>גורם מזמן</label><input name="source" value="${M.esc(wf ? wf.source : '')}" placeholder="לשכת אוגדה / פיקוד" /></div>
          </div>
          <div class="m-field"><label>👥 משתתפים מגורמי חוץ</label><input name="externalParticipants" value="${M.esc(wf ? (wf.externalParticipants || '') : '')}" placeholder="רשימה מקוצרת (להודעת העוזרת)" /></div>
          <div class="m-field"><label>📋 אג׳נדה / תקציר</label><input name="agenda" value="${M.esc(wf ? (wf.agenda || '') : '')}" placeholder="פרטי הפגישה (ליומן ולהודעה לבכיר)" /></div>
          <div class="m-field">
            <label>דחיפות</label>
            <select name="priority">
              <option value="urgent" ${tk && tk.priority === 'urgent' ? 'selected' : ''}>🔴 דחוף ביותר</option>
              <option value="high" ${!tk || tk.priority === 'high' ? 'selected' : ''}>🟠 עדיפות גבוהה</option>
              <option value="normal" ${tk && tk.priority === 'normal' ? 'selected' : ''}>🟢 שוטף</option>
            </select>
          </div>
          <div class="m-field">
            <label>מוזמנים רלוונטיים נוספים</label>
            <div class="m-sw-guest-list">
              ${contacts.map((c, i) => `
                <label class="m-check-row" style="padding:6px 8px">
                  <input type="checkbox" class="m-sw-inv-chk" data-cidx="${i}" ${c.email && existingEmails.has(c.email.toLowerCase()) ? 'checked' : ''} />
                  <span class="m-truncate">${M.esc(c.role || M.contactFullName(c))}${c.role ? ` (${M.esc(M.contactFullName(c))})` : ''}</span>
                </label>`).join('')}
            </div>
          </div>
          <div class="m-field"><label>הערות</label><textarea name="notes" rows="2">${M.esc(tk ? (tk.notes || '') : '')}</textarea></div>
        </form>`,
      footerHtml: `<button type="button" class="m-btn m-btn-primary m-btn-lg" id="mSwSaveBtn">${tk ? '💾 שמור שינויים' : '🚀 פתח משימת לו״ז חדש'}</button>`,
      onMount(body, foot) {
        const offSel = body.querySelector('#mSwOfficerSel');
        const applyOfficer = () => {
          const opt = offSel.options[offSel.selectedIndex];
          const idx = opt && opt.dataset.cidx;
          if (idx == null || idx === '') return;
          const c = contacts[Number(idx)];
          if (!c) return;
          body.querySelector('#mSwOfficerInp').value = c.role || M.contactFullName(c);
          body.querySelector('#mSwAsstName').value = c.assistant || '';
          body.querySelector('#mSwAsstPhone').value = c.assistantPhone || c.phone || '';
        };
        offSel.addEventListener('change', applyOfficer);
        if (!tk) {
          for (let i = 0; i < offSel.options.length; i++) {
            if (offSel.options[i].value === 'מח״ט' || offSel.options[i].value === 'מח"ט') {
              offSel.selectedIndex = i; applyOfficer(); break;
            }
          }
        }
        foot.querySelector('#mSwSaveBtn').addEventListener('click', async () => {
          const f = body.querySelector('#mSwCreateForm');
          if (!f.reportValidity()) return;
          const fd = new FormData(f);
          const officer = String(fd.get('targetOfficer') || '').trim() || 'מח״ט';
          const matched = WF.findContactMatch(contacts, officer);
          const invitees = [];
          body.querySelectorAll('.m-sw-inv-chk:checked').forEach(cb => {
            const c = contacts[Number(cb.dataset.cidx)];
            if (!c) return;
            invitees.push({ name: M.contactFullName(c), role: c.role || '', email: (c.email || '').toLowerCase(), phone: c.phone || '' });
          });

          let openId = null;
          if (tk) {
            tk.title = String(fd.get('title') || '').trim();
            tk.priority = String(fd.get('priority') || 'high');
            tk.dueDate = String(fd.get('proposedDate') || '').trim();
            tk.notes = String(fd.get('notes') || '').trim();
            wf.targetOfficer = officer;
            wf.targetOfficerEmail = (matched && matched.email || wf.targetOfficerEmail || '').toLowerCase();
            wf.targetOfficerPhone = (matched && matched.phone || wf.targetOfficerPhone || '');
            wf.assistantName = String(fd.get('assistantName') || '').trim();
            wf.assistantPhone = String(fd.get('assistantPhone') || '').trim();
            wf.proposedDate = String(fd.get('proposedDate') || '').trim();
            wf.proposedStartTime = String(fd.get('proposedStartTime') || '10:00');
            wf.proposedEndTime = String(fd.get('proposedEndTime') || '11:00');
            wf.location = String(fd.get('location') || '').trim();
            wf.source = String(fd.get('source') || '').trim();
            wf.externalParticipants = String(fd.get('externalParticipants') || '').trim();
            wf.agenda = String(fd.get('agenda') || '').trim();
            wf.invitees = invitees;
            wf.hasMoreInvitees = invitees.length > 0;
            openId = tk.id;
          } else {
            const created = WF.createScheduleTask({
              title: String(fd.get('title') || '').trim(),
              priority: String(fd.get('priority') || 'high'),
              notes: String(fd.get('notes') || '').trim(),
              source: String(fd.get('source') || '').trim(),
              targetOfficer: officer,
              targetOfficerEmail: matched && matched.email ? matched.email : '',
              targetOfficerPhone: matched && matched.phone ? matched.phone : '',
              assistantName: String(fd.get('assistantName') || '').trim(),
              assistantPhone: String(fd.get('assistantPhone') || '').trim(),
              proposedDate: String(fd.get('proposedDate') || '').trim(),
              proposedStartTime: String(fd.get('proposedStartTime') || '10:00'),
              proposedEndTime: String(fd.get('proposedEndTime') || '11:00'),
              location: String(fd.get('location') || '').trim(),
              externalParticipants: String(fd.get('externalParticipants') || '').trim(),
              agenda: String(fd.get('agenda') || '').trim(),
              invitees
            });
            M.state.tasks.unshift(created);
            openId = created.id;
          }
          await M.saveBureauData({ tasks: M.state.tasks });
          const savedTk = M.state.tasks.find(x => String(x.id) === String(openId));
          if (savedTk) {
            M.postAppsScript('push_schedule_task_to_gemini', { task: savedTk }).then(res => {
              if (res && res.status === 'success' && res.googleTaskId && savedTk.workflow) {
                savedTk.workflow.googleTaskId = res.googleTaskId;
                savedTk.workflow.geminiUpdatedAt = res.geminiUpdatedAt || new Date().toISOString();
                M.saveBureauData({ tasks: M.state.tasks });
              }
            }).catch(() => {});
          }
          M.toast(tk ? 'פרטי הזימון עודכנו ✓' : '📅 משימת לו״ז חדש נפתחה!');
          M.renderCurrentView();
          if (openId) M.openScheduleWorkflowSheet(openId);
        });
      }
    });
  };

  M.openScheduleWorkflowSheet = function (taskId) {
    const WF = window.RelashonScheduleWF;
    if (!WF || M.state.role !== 'admin') return;
    const tk = M.state.tasks.find(x => String(x.id) === String(taskId));
    if (!tk) return;
    const wf = WF.ensureWorkflow(tk);
    const meta = WF.getStageMeta(wf.stage);
    const pct = WF.computeProgress(wf);
    const today = M.getTodayIsoIl();
    const contacts = M.state.contacts || [];
    const events = M.state.events || [];
    const linkedEv = WF.findLinkedEvent(tk, events);

    const saveAndReopen = async (msg) => {
      await M.saveBureauData({ tasks: M.state.tasks });
      M.postAppsScript('push_schedule_task_to_gemini', { task: tk }).then(res => {
        if (res && res.status === 'success' && res.googleTaskId && tk.workflow) {
          tk.workflow.googleTaskId = res.googleTaskId;
          tk.workflow.geminiUpdatedAt = res.geminiUpdatedAt || new Date().toISOString();
          M.saveBureauData({ tasks: M.state.tasks });
        }
      }).catch(() => {});
      if (msg) M.toast(msg);
      M.renderCurrentView();
      M.openScheduleWorkflowSheet(tk.id);
    };

    let stageHtml = '';
    if (wf.stage === 'received' || wf.stage === 'sent_for_approval') {
      stageHtml = `
        <div class="m-card m-card-tight m-stack-sm">
          <strong>📤 שלב 2: שליחה לעוזר ולמוזמנים הרלוונטיים</strong>
          <div class="m-subtle">בכיר: <strong>${M.esc(wf.targetOfficer)}</strong>${wf.assistantName ? ` • עוזר/ת: ${M.esc(wf.assistantName)}` : ''}</div>
          <div class="m-pills">
            <button type="button" class="m-btn m-btn-emerald-soft m-btn-xs" id="mSwWaAsst">💬 WA לעוזר/בכיר</button>
            <button type="button" class="m-btn m-btn-soft m-btn-xs" id="mSwWaGrp">👥 WA למוזמנים</button>
          </div>
          <button type="button" class="m-btn m-btn-primary m-btn-full" id="mSwNextDecision">✅ נשלח — עבור לצומת האישור ◀</button>
        </div>`;
    } else if (wf.stage === 'approval_decision') {
      stageHtml = `
        <div class="m-stack-sm">
          <strong style="font-size:14px">⚖️ שלב 3: האם המועד אושר ומסתדר?</strong>
          <button type="button" class="m-sw-choice-card green" id="mSwOptApprove">
            <strong>✅ אופציה 1: יש אישור!</strong>
            <span class="m-subtle">עובר לשלב ההכנסה ליומן ← שליחה למוזמנים ← בירור אישורי הגעה</span>
          </button>
          <button type="button" class="m-sw-choice-card red" id="mSwOptConflict">
            <strong>❌ אופציה 2: לא מסתדר</strong>
            <span class="m-subtle">ניסיון להעביר לזמן מתאים, או פנייה לבכיר (סירוב / העברה לקצין אחר)</span>
          </button>
        </div>`;
    } else if (wf.stage === 'conflict_choice') {
      stageHtml = `
        <div class="m-stack-sm">
          <strong style="font-size:14px">🔀 המועד לא מסתדר — בחר מסלול:</strong>
          <button type="button" class="m-sw-choice-card amber" id="mSwOptResched">
            <strong>🔄 אופציה 1: לנסות להעביר לזמן מתאים</strong>
            <span class="m-subtle">אם נצליח — משנים תאריך ועוברים להכנסה ליומן וכל שאר השלבים</span>
          </button>
          <button type="button" class="m-sw-choice-card red" id="mSwOptConsult">
            <strong>📞 אופציה 2: אין אפשרות להזיז — פנייה לבכיר</strong>
            <span class="m-subtle">בירור מול ${M.esc(wf.targetOfficer)}: להודיע שלא יכולים או להעביר לקצין אחר</span>
          </button>
        </div>`;
    } else if (wf.stage === 'reschedule_attempt') {
      stageHtml = `
        <div class="m-card m-card-tight m-stack-sm">
          <div class="m-row-between">
            <strong>🔄 ניסיון הזזה לזמן מתאים</strong>
            <button type="button" class="m-btn m-btn-emerald-soft m-btn-xs" id="mSwWaResched">💬 WA</button>
          </div>
          <div class="m-field"><label>📅 תאריך חדש</label><input id="mSwNewDate" type="date" value="${M.esc(wf.proposedDate || today)}" /></div>
          <div class="m-form-grid-2">
            <div class="m-field"><label>התחלה חדשה</label><input id="mSwNewStart" type="time" value="${M.esc(wf.proposedStartTime || '10:00')}" /></div>
            <div class="m-field"><label>סיום חדש</label><input id="mSwNewEnd" type="time" value="${M.esc(wf.proposedEndTime || '11:00')}" /></div>
          </div>
          <button type="button" class="m-btn m-btn-emerald m-btn-full" id="mSwReschedOk">✅ הצלחנו! עדכן תאריך והמשך ליומן ◀</button>
          <button type="button" class="m-btn m-btn-danger-soft m-btn-full" id="mSwReschedFail">🚫 לא הצלחנו להזיז — פנייה לבכיר</button>
        </div>`;
    } else if (wf.stage === 'cannot_move_consult') {
      stageHtml = `
        <div class="m-stack-sm">
          <div class="m-card m-card-tight m-row-between">
            <div><strong>📞 פנייה אל ${M.esc(wf.targetOfficer)}</strong><div class="m-subtle">אין אפשרות להזיז — מה הבכיר מנחה?</div></div>
            <button type="button" class="m-btn m-btn-emerald-soft m-btn-xs" id="mSwWaConsult">💬 פנה ב-WA</button>
          </div>
          <div class="m-card m-card-tight m-stack-sm">
            <strong>1️⃣ פשוט להגיד שלא יכולים (סיום)</strong>
            <div class="m-field"><input id="mSwDecReason" placeholder="סיבה קצרה (אופציונלי)" /></div>
            <div class="m-row" style="gap:6px">
              <button type="button" class="m-btn m-btn-emerald-soft m-btn-sm" id="mSwWaDecline">💬 הודעת WA</button>
              <button type="button" class="m-btn m-btn-danger m-btn-sm" style="flex:1" id="mSwDoDecline">🚫 לא יכולים — סגור</button>
            </div>
          </div>
          <div class="m-card m-card-tight m-stack-sm" style="border-color:var(--primary)">
            <strong>2️⃣ להעביר את הזימון לקצין אחר (חוזר לשלב 2 🔁)</strong>
            <div class="m-field">
              <select id="mSwDelSel">
                <option value="">— בחר מהאלפון —</option>
                ${contacts.map((c, i) => `<option value="${M.esc(c.role || M.contactFullName(c))}" data-cidx="${i}">${M.esc((c.role || M.contactFullName(c)) + (c.role ? ' — ' + M.contactFullName(c) : ''))}</option>`).join('')}
              </select>
            </div>
            <div class="m-field"><input id="mSwDelName" placeholder="או הקלד שם/תפקיד המקבל החדש *" /></div>
            <button type="button" class="m-btn m-btn-primary m-btn-full" id="mSwDoDelegate">🔁 העבר וחזור על השלבים (סבב ${(wf.round || 1) + 1})</button>
          </div>
        </div>`;
    } else if (wf.stage === 'add_to_calendar') {
      const evOpts = events.slice().sort((a, b) => String(b.start || '').localeCompare(String(a.start || ''))).slice(0, 50)
        .map(ev => `<option value="${M.esc(ev.id)}" ${wf.linkedEventId === ev.id ? 'selected' : ''}>${M.esc(WF.formatDateShort(M.getEventDateIso(ev)) + ' • ' + ev.summary)}</option>`).join('');
      stageHtml = `
        <div class="m-card m-card-tight m-stack-sm">
          <strong>📅 שלב 4: הכנסה ליומן החטיבתי</strong>
          <div class="m-subtle">ייצור אירוע ביומן + Google Calendar ויקשר אוטומטית לאישורי הגעה.</div>
          <button type="button" class="m-btn m-btn-primary m-btn-full" id="mSwCreateCal">📅 הכנס ליומן + Google Calendar</button>
          <button type="button" class="m-btn m-btn-soft m-btn-full" id="mSwManualCal">✓ כבר הכנסתי ידנית — המשך</button>
          <div class="m-field" style="margin-top:4px">
            <label>🔗 או קשר לאירוע קיים ביומן:</label>
            <div class="m-row" style="gap:6px">
              <select id="mSwLinkEvSel" style="flex:1"><option value="">— בחר אירוע —</option>${evOpts}</select>
              <button type="button" class="m-btn m-btn-primary-soft m-btn-sm" id="mSwLinkEvBtn">קשר</button>
            </div>
          </div>
        </div>`;
    } else if (wf.stage === 'send_invites') {
      const isM72 = WF.isMagad72Officer(wf, contacts);
      const sh72 = isM72 ? WF.findShalisha72(contacts) : null;
      stageHtml = `
        <div class="m-card m-card-tight m-stack-sm">
          <strong>✉️ שלב 5: הודעת עדכון לבכיר ולמוזמנים</strong>
          <div class="m-pills">
            <button type="button" class="m-btn m-btn-emerald m-btn-xs" id="mSwWaExec">💬 עדכון לבכיר (ללא שאלת הגעה)</button>
            ${isM72 ? `<button type="button" class="m-btn m-btn-primary m-btn-xs" id="mSwWaSh72">💬 עדכן שלישה 72${sh72 && sh72.firstName ? ` (${M.esc(sh72.firstName)})` : ''}</button>` : ''}
            <button type="button" class="m-btn m-btn-emerald-soft m-btn-xs" id="mSwWaInvite">👥 WA למוזמנים</button>
            <button type="button" class="m-btn m-btn-soft m-btn-xs" id="mSwCopyInvite">📋 העתק</button>
          </div>
          <div class="m-subtle" style="font-weight:700">האם יש עוד מוזמנים לבירור סטטוס הגעה?</div>
          <button type="button" class="m-btn m-btn-primary m-btn-full" id="mSwToRsvp">👥 כן — עבור לבירור סטטוס (אישורי הגעה) ◀</button>
          <button type="button" class="m-btn m-btn-emerald-soft m-btn-full" id="mSwNoMoreDone">✅ אין עוד מוזמנים — השלם משימה!</button>
        </div>`;
    } else if (wf.stage === 'rsvp_followup') {
      const evAtts = linkedEv ? M.unifyAttendees(linkedEv) : [];
      const acc = evAtts.filter(a => a.status === 'accepted').length;
      const pend = evAtts.filter(a => a.status === 'needsAction').length;
      const dec = evAtts.filter(a => a.status === 'declined' || a.status === 'tentative').length;
      const evOpts2 = events.slice().sort((a, b) => String(b.start || '').localeCompare(String(a.start || ''))).slice(0, 50)
        .map(ev => `<option value="${M.esc(ev.id)}" ${wf.linkedEventId === ev.id ? 'selected' : ''}>${M.esc(WF.formatDateShort(M.getEventDateIso(ev)) + ' • ' + ev.summary)}</option>`).join('');
      stageHtml = `
        <div class="m-card m-card-tight m-stack-sm">
          <div class="m-row-between">
            <strong>👥 שלב 6: בירור אישורי הגעה</strong>
            ${linkedEv ? `<button type="button" class="m-btn m-btn-primary-soft m-btn-xs" id="mSwJumpRsvp">🔗 פתח באישורים</button>` : ''}
          </div>
          ${linkedEv ? `
            <div class="m-row-between" style="font-size:12.5px;font-weight:800">
              <span style="color:var(--emerald)">✓ ${acc} אישרו</span>
              <span style="color:var(--amber)">⏳ ${pend} ממתינים</span>
              <span style="color:var(--red)">✗ ${dec} דחו/נציג</span>
            </div>
            <div class="m-stack-sm" style="max-height:220px;overflow-y:auto">
              ${evAtts.map((a, i) => `
                <div class="m-row-between" style="padding:6px 8px;border-radius:10px;background:var(--surface-2);gap:6px">
                  <div style="min-width:0;flex:1">
                    <div class="m-truncate" style="font-weight:700;font-size:13px">${M.esc(a.name)}</div>
                    <div class="m-subtle">${a.status === 'accepted' ? '✓ מגיע' : a.status === 'tentative' ? '👤 נציג' : a.status === 'declined' ? '✗ לא מגיע' : '⏳ ממתין'}</div>
                  </div>
                  <div class="m-row" style="gap:4px">
                    <button type="button" class="m-btn m-btn-xs ${a.status === 'accepted' ? 'm-btn-emerald' : 'm-btn-emerald-soft'}" data-msw-rsvp="${i}" data-st="accepted">✓</button>
                    <button type="button" class="m-btn m-btn-xs ${a.status === 'tentative' ? 'm-btn-amber' : 'm-btn-amber-soft'}" data-msw-rsvp="${i}" data-st="tentative">👤</button>
                    <button type="button" class="m-btn m-btn-xs ${a.status === 'declined' ? 'm-btn-danger' : 'm-btn-danger-soft'}" data-msw-rsvp="${i}" data-st="declined">✗</button>
                  </div>
                </div>`).join('') || '<div class="m-subtle">אין מוזמנים באירוע זה</div>'}
            </div>
            ${pend > 0 ? `<button type="button" class="m-btn m-btn-amber-soft m-btn-sm m-btn-full" id="mSwNudgeWa">💬 תזכורת WA לממתינים (${pend})</button>` : ''}
          ` : `
            <div class="m-subtle">קשר לאירוע מהיומן כדי לסנכרן חי עם עמודת אישורי ההגעה:</div>
            <div class="m-row" style="gap:6px">
              <select id="mSwLinkEvSel" style="flex:1"><option value="">— בחר אירוע —</option>${evOpts2}</select>
              <button type="button" class="m-btn m-btn-primary-soft m-btn-sm" id="mSwLinkEvBtn">קשר</button>
            </div>
            <button type="button" class="m-btn m-btn-primary-soft m-btn-sm m-btn-full" id="mSwCreateCalStay">📅 צור אירוע ביומן וקשר</button>
          `}
          <button type="button" class="m-btn m-btn-emerald m-btn-full" id="mSwMarkDone">✅ כל הסטטוסים בוררו — השלם משימה!</button>
        </div>`;
    } else {
      stageHtml = `
        <div class="m-card m-card-tight m-stack-sm" style="text-align:center">
          <div style="font-size:28px">${wf.stage === 'declined_closed' ? '🚫' : '🎉'}</div>
          <strong>${wf.stage === 'declined_closed' ? 'נסגר — עודכן שלא יכולים להגיע' : 'משימת הלו״ז הושלמה בהצלחה!'}</strong>
          ${wf.declineReason ? `<div class="m-subtle">סיבה: ${M.esc(wf.declineReason)}</div>` : ''}
          ${linkedEv ? `<button type="button" class="m-btn m-btn-primary-soft m-btn-full" id="mSwJumpRsvp">🔗 צפה באישורי ההגעה</button>` : ''}
          <button type="button" class="m-btn m-btn-soft m-btn-full" id="mSwReopen">↩️ פתח מחדש לטיפול</button>
        </div>`;
    }

    M.openSheet({
      title: `📅 ${tk.title}`,
      sub: `${meta.icon} ${meta.shortTitle}${wf.round > 1 ? ` • סבב ${wf.round}` : ''} • ${wf.targetOfficer || ''}`,
      html: `
        <div class="m-stack">
          <div class="m-card m-card-tight">
            <div class="m-subtle">📅 ${M.esc(WF.formatDateHe(wf.proposedDate))}${wf.proposedStartTime ? ` • ⏰ ${M.esc(wf.proposedStartTime)}–${M.esc(wf.proposedEndTime || '')}` : ''}</div>
            ${wf.location ? `<div class="m-subtle">📍 ${M.esc(wf.location)}</div>` : ''}
            ${wf.source ? `<div class="m-subtle">📨 גורם מזמן: ${M.esc(wf.source)}</div>` : ''}
            <div class="m-sw-bar" style="margin-top:8px"><div class="m-sw-bar-fill ${meta.branch === 'conflict' ? 'conflict' : tk.completed ? 'done' : ''}" style="width:${pct}%"></div></div>
          </div>

          ${stageHtml}

          <details class="m-card m-card-tight">
            <summary style="font-weight:700;font-size:12.5px;cursor:pointer">📜 היסטוריית שלבים (${(wf.history || []).length})</summary>
            <div class="m-stack-sm" style="margin-top:8px">
              ${(wf.history || []).slice().reverse().map(h => `
                <div style="font-size:12px;border-bottom:1px solid var(--border);padding-bottom:4px">
                  <span class="m-subtle" dir="ltr">${M.esc(WF.formatTimeStamp(h.ts))}</span>
                  <div style="font-weight:700">${M.esc(h.label)}</div>
                  ${h.note ? `<div class="m-subtle">${M.esc(h.note)}</div>` : ''}
                </div>`).join('')}
            </div>
          </details>
        </div>`,
      footerHtml: `
        ${WF.canUndo(tk) ? `<button type="button" class="m-btn m-btn-soft m-btn-sm" id="mSwUndoBtn">↩️ אחורה</button>` : ''}
        <button type="button" class="m-btn m-btn-primary-soft m-btn-sm" id="mSwCopyGemBtn">✨ לג׳מיני</button>
        <button type="button" class="m-btn m-btn-soft m-btn-sm" id="mSwEditBtn">✏️ ערוך</button>
        <button type="button" class="m-btn m-btn-danger-soft m-btn-sm" id="mSwDelBtn">🗑️</button>`,
      onMount(body, foot) {
        const bind = (sel, fn) => { const el = body.querySelector(sel) || foot.querySelector(sel); if (el) el.addEventListener('click', fn); };
        bind('#mSwWaAsst', () => window.open(M.waUrl(wf.assistantPhone || wf.targetOfficerPhone || '', WF.buildWhatsAppMessage('check_availability', tk)), '_blank', 'noopener,noreferrer'));
        bind('#mSwWaGrp', () => window.open(M.waUrl('', WF.buildWhatsAppMessage('check_availability', tk)), '_blank', 'noopener,noreferrer'));
        bind('#mSwNextDecision', () => { WF.transitionStage(tk, 'approval_decision', { label: '📤 נשלח לעוזר ולמוזמנים — ממתין לאישור' }); saveAndReopen('עובר לצומת האישור'); });
        bind('#mSwOptApprove', () => { WF.transitionStage(tk, 'add_to_calendar', { label: '✅ התקבל אישור — עובר להכנסה ליומן' }); saveAndReopen('אושר! עובר להכנסה ליומן'); });
        bind('#mSwOptConflict', () => { WF.transitionStage(tk, 'conflict_choice', { label: '❌ לא מסתדר — בודק חלופות' }); saveAndReopen(); });
        bind('#mSwOptResched', () => { WF.transitionStage(tk, 'reschedule_attempt', { label: '🔄 מנסה להעביר לזמן מתאים' }); saveAndReopen(); });
        bind('#mSwOptConsult', () => { WF.transitionStage(tk, 'cannot_move_consult', { label: '🚫 אין אפשרות להזיז — פנייה לבכיר' }); saveAndReopen(); });
        bind('#mSwWaResched', () => window.open(M.waUrl('', WF.buildWhatsAppMessage('reschedule', tk, { newDate: (body.querySelector('#mSwNewDate') || {}).value, newStartTime: (body.querySelector('#mSwNewStart') || {}).value })), '_blank', 'noopener,noreferrer'));
        bind('#mSwReschedOk', () => {
          const nd = (body.querySelector('#mSwNewDate') || {}).value;
          const ns = (body.querySelector('#mSwNewStart') || {}).value || wf.proposedStartTime;
          const ne = (body.querySelector('#mSwNewEnd') || {}).value || wf.proposedEndTime;
          if (!nd) { M.toast('נא לבחור תאריך חדש'); return; }
          WF.transitionStage(tk, 'add_to_calendar', { newDate: nd, newStartTime: ns, newEndTime: ne, label: '✅ הצלחנו להזיז מועד — עובר ליומן', note: `${WF.formatDateShort(nd)} ${ns}` });
          saveAndReopen('המועד עודכן! עובר להכנסה ליומן ✓');
        });
        bind('#mSwReschedFail', () => { WF.transitionStage(tk, 'cannot_move_consult', { label: '🚫 לא הצלחנו להזיז — פנייה לבכיר' }); saveAndReopen(); });
        bind('#mSwWaConsult', () => window.open(M.waUrl(wf.targetOfficerPhone || wf.assistantPhone || '', WF.buildWhatsAppMessage('consult_officer', tk)), '_blank', 'noopener,noreferrer'));
        bind('#mSwWaDecline', () => window.open(M.waUrl('', WF.buildWhatsAppMessage('decline_notice', tk, { reason: (body.querySelector('#mSwDecReason') || {}).value })), '_blank', 'noopener,noreferrer'));
        bind('#mSwDoDecline', () => {
          const reason = String((body.querySelector('#mSwDecReason') || {}).value || '').trim();
          WF.transitionStage(tk, 'declined_closed', { declineReason: reason, label: '🚫 עודכן שלא יכולים — נסגר', note: reason });
          saveAndReopen('המשימה נסגרה');
        });
        const delSel = body.querySelector('#mSwDelSel');
        if (delSel) delSel.addEventListener('change', () => {
          const opt = delSel.options[delSel.selectedIndex];
          if (opt && opt.value) body.querySelector('#mSwDelName').value = opt.value;
        });
        bind('#mSwDoDelegate', () => {
          const newOff = String((body.querySelector('#mSwDelName') || {}).value || '').trim();
          if (!newOff) { M.toast('נא לבחור למי להעביר'); return; }
          const prev = wf.targetOfficer || 'הבכיר';
          const matched = WF.findContactMatch(contacts, newOff);
          WF.transitionStage(tk, 'sent_for_approval', {
            delegateOfficer: newOff,
            delegateEmail: matched && matched.email ? matched.email : '',
            delegatePhone: matched && matched.phone ? matched.phone : '',
            delegateAssistant: matched && matched.assistant ? matched.assistant : '',
            delegateAssistantPhone: matched ? (matched.assistantPhone || matched.phone || '') : '',
            label: `🔁 הועבר אל ${newOff} — חוזר לשלב 2 (סבב ${(wf.round || 1) + 1})`,
            note: `מ-${prev} אל ${newOff}`
          });
          saveAndReopen(`הועבר אל ${newOff} — סבב ${wf.round}`);
        });

        const createCal = async (stayRsvp) => {
          const pDate = wf.proposedDate || today;
          const sTime = wf.proposedStartTime || '10:00';
          let eTime = wf.proposedEndTime || '11:00';
          if (eTime <= sTime) {
            const [hh, mm] = sTime.split(':').map(Number);
            eTime = `${String(Math.min(23, (hh || 10) + 1)).padStart(2, '0')}:${String(mm || 0).padStart(2, '0')}`;
          }
          const off = M.getIsraelOffsetForDate(pDate);
          const start = `${pDate}T${sTime}:00${off}`;
          const end = `${pDate}T${eTime}:00${off}`;
          const atts = [];
          const seen = new Set();
          const pushA = (em, nm) => {
            const e = String(em || '').toLowerCase().trim();
            const n = String(nm || '').trim();
            const k = e || n.toLowerCase();
            if (!k || seen.has(k)) return;
            seen.add(k);
            atts.push({ email: e, displayName: n || e, name: n || e, responseStatus: 'needsAction', status: 'needsAction' });
          };
          if (wf.targetOfficerEmail) pushA(wf.targetOfficerEmail, wf.targetOfficer);
          else if (wf.targetOfficer) {
            const c = WF.findContactMatch(contacts, wf.targetOfficer);
            pushA(c && c.email ? c.email : '', wf.targetOfficer);
          }
          if (WF.isKamsachitOfficer(wf, contacts)) {
            const dep = WF.findKamsachitDeputy(contacts);
            if (dep) pushA(dep.email || '', dep.role || M.contactFullName(dep));
          }
          (wf.invitees || []).forEach(inv => pushA(inv.email, inv.role || inv.name));
          const newEv = {
            id: 'ev_' + Date.now(),
            summary: tk.title,
            category: 'meeting',
            start, end, allDay: false,
            location: wf.location || '',
            description: [wf.agenda || '', wf.source ? `גורם מזמן: ${wf.source}` : '', wf.externalParticipants ? `גורמי חוץ: ${wf.externalParticipants}` : '', wf.targetOfficer ? `בכיר: ${wf.targetOfficer}` : '', tk.notes || ''].filter(Boolean).join('\n'),
            attendees: atts
          };
          try {
            const res = await M.postAppsScript('create_event', {
              summary: newEv.summary, start, end, allDay: false,
              location: newEv.location, description: newEv.description,
              attendeeEmails: atts.map(a => a.email).filter(Boolean)
            });
            if (res && res.id) newEv.id = res.id;
          } catch (e) { console.warn('Mobile SW create_event fallback:', e); }
          M.state.events.push(newEv);
          M.bumpDataVersion();
          WF.transitionStage(tk, stayRsvp ? 'rsvp_followup' : 'send_invites', {
            linkedEventId: newEv.id,
            label: '📅 הוכנס ליומן החטיבתי וקושר לאישורי הגעה'
          });
          await M.saveBureauData({ events: M.state.events, tasks: M.state.tasks });
          M.toast('📅 האירוע נוסף ליומן וקושר לאישורי ההגעה ✓');
          M.renderCurrentView();
          M.openScheduleWorkflowSheet(tk.id);
        };
        bind('#mSwCreateCal', () => createCal(false));
        bind('#mSwCreateCalStay', () => createCal(true));
        bind('#mSwManualCal', () => { WF.transitionStage(tk, 'send_invites', { calendarAddedManual: true, label: '📅 סומן שהוכנס ידנית ליומן' }); saveAndReopen(); });
        bind('#mSwLinkEvBtn', () => {
          const evId = (body.querySelector('#mSwLinkEvSel') || {}).value;
          if (!evId) { M.toast('נא לבחור אירוע'); return; }
          if (wf.stage === 'add_to_calendar') {
            WF.transitionStage(tk, 'send_invites', { linkedEventId: evId, label: '🔗 קושר לאירוע קיים ביומן' });
          } else {
            wf.linkedEventId = evId;
          }
          saveAndReopen('קושר לאירוע באישורי ההגעה ✓');
        });
        bind('#mSwWaExec', () => window.open(M.waUrl(wf.targetOfficerPhone || '', WF.buildWhatsAppMessage('exec_post_schedule', tk)), '_blank', 'noopener,noreferrer'));
        bind('#mSwWaSh72', () => {
          const sh = WF.findShalisha72(contacts);
          window.open(M.waUrl(sh && sh.phone ? sh.phone : '', WF.buildWhatsAppMessage('shalisha72_post_schedule', tk, { shalishaFirstName: sh && sh.firstName ? sh.firstName : '' })), '_blank', 'noopener,noreferrer');
        });
        bind('#mSwWaInvite', () => window.open(M.waUrl('', WF.buildWhatsAppMessage('invite_dispatch', tk)), '_blank', 'noopener,noreferrer'));
        bind('#mSwCopyInvite', () => M.copyText(WF.buildWhatsAppMessage('exec_post_schedule', tk), 'נוסח העדכון הועתק ✓'));
        bind('#mSwCopyGemBtn', () => M.copyText(WF.buildWhatsAppMessage('gemini_continue_prompt', tk), 'עדכון לג׳מיני הועתק ✓'));
        bind('#mSwToRsvp', () => { WF.transitionStage(tk, 'rsvp_followup', { hasMoreInvitees: true, label: '✉️ נשלח — עובר לבירור אישורי הגעה' }); saveAndReopen(); });
        bind('#mSwNoMoreDone', () => { WF.transitionStage(tk, 'done', { hasMoreInvitees: false, label: '✅ נשלח — אין עוד מוזמנים, הושלם!' }); saveAndReopen('🎉 משימת הלו״ז הושלמה!'); });
        bind('#mSwJumpRsvp', () => {
          if (!linkedEv) return;
          M.closeSheet();
          M.state.rsvpMode = 'meetings';
          M.state.rsvpEventId = linkedEv.id;
          M.switchTab('rsvp');
        });
        bind('#mSwNudgeWa', () => {
          const evAtts = linkedEv ? M.unifyAttendees(linkedEv) : [];
          const pNames = evAtts.filter(a => a.status === 'needsAction').map(a => a.role || a.name);
          window.open(M.waUrl('', WF.buildWhatsAppMessage('rsvp_nudge', tk, { pendingNames: pNames })), '_blank', 'noopener,noreferrer');
        });
        body.querySelectorAll('[data-msw-rsvp]').forEach(b => b.addEventListener('click', async () => {
          if (!linkedEv) return;
          const evAtts = M.unifyAttendees(linkedEv);
          const att = evAtts[Number(b.dataset.mswRsvp)];
          if (!att) return;
          await M.setRsvpStatus(linkedEv.id, att.emails, b.dataset.st, '');
          M.openScheduleWorkflowSheet(tk.id);
        }));
        bind('#mSwMarkDone', () => { WF.transitionStage(tk, 'done', { label: '✅ כל הסטטוסים בוררו — הושלם!' }); saveAndReopen('🎉 המשימה הושלמה!'); });
        bind('#mSwReopen', () => { WF.transitionStage(tk, wf.linkedEventId ? 'rsvp_followup' : 'sent_for_approval', { label: '↩️ נפתח מחדש לטיפול' }); saveAndReopen(); });
        bind('#mSwUndoBtn', () => { if (WF.undoLastTransition(tk)) saveAndReopen('↩️ הוחזר שלב אחורה'); });
        bind('#mSwEditBtn', () => M.openNewScheduleSheet(tk.id));
        bind('#mSwDelBtn', async () => {
          if (!(await M.confirmSheet('מחיקת משימת לו״ז', `למחוק את "${tk.title}"?`, 'מחק', true))) return;
          M.state.tasks = M.state.tasks.filter(x => x.id !== tk.id);
          await M.saveBureauData({ tasks: M.state.tasks });
          M.closeSheet();
          M.toast('המשימה נמחקה');
          M.renderCurrentView();
        });
      }
    });
  };
})();
