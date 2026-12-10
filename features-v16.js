/* ============================================================================
 * Relashon 187 — Phase 3 Features Module (v16.0.0)
 * 1. RSVP Decline Reasons + Viewer RSVP Change Requests (Live Admin Alerts)
 * 2. Calendar Conflict Detector (Overlapping Senior / Officer Meetings)
 * 4. Global Quick Search Command Palette (Ctrl+K / Cmd+K)
 * 6. Executive Printable / PDF Command Brief (Daily & Weekly)
 * 7. Operational Mode (מצב חמ״ל / חירום) — Real-Time Across All Users
 * 8. Smart Offline-First Field Mode Banner & Auto-Reconnect Sync
 * ============================================================================ */
(function () {
  'use strict';

  var QUICK_DECLINE_REASONS = [
    'שולח נציג',
    'חפיפת לו״ז',
    'בשטח / תרגיל',
    'חופש / מילואים',
    'מחלה / נבצרות'
  ];

  function _esc(s) {
    return typeof escapeHtml === 'function'
      ? escapeHtml(s)
      : String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function _toast(msg, type) {
    if (typeof showToast === 'function') showToast(msg, type);
  }

  function _db() {
    try { return window.firebase && firebase.firestore ? firebase.firestore() : null; } catch (e) { return null; }
  }

  function _user() {
    try { return window.firebase && firebase.auth ? firebase.auth().currentUser : null; } catch (e) { return null; }
  }

  function _clockIl(iso) {
    if (typeof formatIsoClockIl === 'function') return formatIsoClockIl(iso);
    return iso && iso.indexOf('T') !== -1 ? iso.split('T')[1].substring(0, 5) : '';
  }

  function _dateIsoIl(ev) {
    if (typeof getEventLocalDateISO === 'function') return getEventLocalDateISO(ev);
    return ev && ev.start ? String(ev.start).split('T')[0] : '';
  }

  function _ensureModalHost() {
    var host = document.getElementById('v16DynamicModalsHost');
    if (!host) {
      host = document.createElement('div');
      host.id = 'v16DynamicModalsHost';
      document.body.appendChild(host);
    }
    return host;
  }

  /* ==========================================================================
   * 1A. ADMIN DECLINE REASON MODAL (Wrap changeAttendeeStatus)
   * ========================================================================== */
  var _pendingDeclineCtx = null;

  function _ensureDeclineReasonModal() {
    if (document.getElementById('rsvpDeclineReasonModal')) return;
    var host = _ensureModalHost();
    var wrap = document.createElement('div');
    wrap.id = 'rsvpDeclineReasonModal';
    wrap.className = 'hidden fixed inset-0 z-[130] bg-slate-950/75 flex items-center justify-center p-4';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.innerHTML =
      '<div class="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border border-rose-200/80 dark:border-rose-800/50 shadow-2xl overflow-hidden animate-in">' +
        '<div class="px-5 py-4 bg-gradient-to-l from-rose-500/15 via-rose-500/5 to-transparent border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2">' +
          '<div>' +
            '<h3 class="font-display font-black text-base text-slate-900 dark:text-white flex items-center gap-2"><span>🔴</span> סיבת דחייה / אי-הגעה</h3>' +
            '<p id="rsvpDeclineTargetLabel" class="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate"></p>' +
          '</div>' +
          '<button type="button" onclick="closeRsvpDeclineReasonModal()" class="w-8 h-8 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 flex items-center justify-center cursor-pointer" aria-label="סגור">✕</button>' +
        '</div>' +
        '<div class="p-5 space-y-4">' +
          '<div>' +
            '<div class="text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-2">בחירה מהירה:</div>' +
            '<div id="rsvpDeclineChips" class="flex flex-wrap gap-1.5">' +
              QUICK_DECLINE_REASONS.map(function (r) {
                return '<button type="button" data-reason="' + _esc(r) + '" class="rsvp-decline-chip px-3 py-1.5 rounded-full text-xs font-bold bg-slate-100 dark:bg-slate-800 hover:bg-rose-500 hover:text-white text-slate-700 dark:text-slate-200 transition cursor-pointer">' + _esc(r) + '</button>';
              }).join('') +
            '</div>' +
          '</div>' +
          '<div>' +
            '<label for="rsvpDeclineReasonInput" class="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">פירוט סיבה / שם נציג (אופציונלי):</label>' +
            '<input id="rsvpDeclineReasonInput" type="text" maxlength="240" placeholder="למשל: שולח סמג״ד / בתרגיל גדודי..." class="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-rose-500/40">' +
          '</div>' +
          '<div class="flex items-center justify-end gap-2 pt-1">' +
            '<button type="button" onclick="submitRsvpDeclineReason(false)" class="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer transition">שמור ללא סיבה</button>' +
            '<button type="button" onclick="submitRsvpDeclineReason(true)" class="px-4 py-2 rounded-xl text-xs font-black bg-rose-600 hover:bg-rose-700 text-white shadow-sm cursor-pointer transition">שמור סיבת דחייה ✓</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    wrap.addEventListener('click', function (ev) {
      if (ev.target === wrap) window.closeRsvpDeclineReasonModal();
      var chip = ev.target && ev.target.closest ? ev.target.closest('.rsvp-decline-chip') : null;
      if (chip) {
        var inp = document.getElementById('rsvpDeclineReasonInput');
        if (inp) {
          var val = chip.getAttribute('data-reason') || '';
          inp.value = val;
          inp.focus();
        }
      }
    });
    host.appendChild(wrap);
  }

  window.openRsvpDeclineReasonModal = function (eventId, emails, existingComment, onDone) {
    _ensureDeclineReasonModal();
    _pendingDeclineCtx = { eventId: eventId, emails: emails, onDone: onDone };
    var modal = document.getElementById('rsvpDeclineReasonModal');
    var inp = document.getElementById('rsvpDeclineReasonInput');
    var lbl = document.getElementById('rsvpDeclineTargetLabel');
    if (lbl) {
      var ev = typeof getBrigadeEvents === 'function' ? getBrigadeEvents().find(function (x) { return x.id === eventId; }) : null;
      var em0 = Array.isArray(emails) ? emails[0] : emails;
      var c = typeof findContactForAttendee === 'function' ? findContactForAttendee(em0, '') : null;
      var who = c ? ((c.role ? c.role + ' — ' : '') + ((c.firstName || '') + ' ' + (c.lastName || '')).trim()) : (em0 || '');
      lbl.textContent = (who ? who + ' • ' : '') + (ev ? ev.summary : '');
    }
    if (inp) {
      inp.value = existingComment || '';
      inp.onkeydown = function (e) {
        if (e.key === 'Enter') { e.preventDefault(); window.submitRsvpDeclineReason(true); }
      };
    }
    if (modal) modal.classList.remove('hidden');
    setTimeout(function () { if (inp) inp.focus(); }, 60);
  };

  window.closeRsvpDeclineReasonModal = function () {
    var modal = document.getElementById('rsvpDeclineReasonModal');
    if (modal) modal.classList.add('hidden');
    _pendingDeclineCtx = null;
  };

  window.submitRsvpDeclineReason = function (withReason) {
    var ctx = _pendingDeclineCtx;
    if (!ctx) return;
    var inp = document.getElementById('rsvpDeclineReasonInput');
    var reason = withReason && inp ? inp.value.trim().slice(0, 240) : '';
    window.closeRsvpDeclineReasonModal();
    if (typeof window.__origChangeAttendeeStatus === 'function') {
      window.__origChangeAttendeeStatus(ctx.eventId, ctx.emails, 'declined', reason);
    }
    if (typeof ctx.onDone === 'function') ctx.onDone();
  };

  // Hook changeAttendeeStatus so Admin clicking "דחה" gets the clean Decline Reason modal!
  if (typeof window.changeAttendeeStatus === 'function' && !window.__origChangeAttendeeStatus) {
    window.__origChangeAttendeeStatus = window.changeAttendeeStatus;
    window.changeAttendeeStatus = function (eventId, emails, status, comment) {
      if (window.currentUserRole !== 'viewer' && status === 'declined' && typeof comment === 'undefined') {
        var existing = '';
        try {
          var ov = typeof getRsvpOverrides === 'function' ? getRsvpOverrides() : {};
          var em0 = (Array.isArray(emails) ? emails[0] : emails || '').toLowerCase().trim();
          if (ov[eventId + '_' + em0] && ov[eventId + '_' + em0].comment) existing = ov[eventId + '_' + em0].comment;
        } catch (e) {}
        window.openRsvpDeclineReasonModal(eventId, emails, existing);
        return;
      }
      return window.__origChangeAttendeeStatus(eventId, emails, status, comment);
    };
  }

  if (typeof window.changeOfficerMeetingRsvp === 'function' && !window.__origChangeOfficerMeetingRsvp) {
    window.__origChangeOfficerMeetingRsvp = window.changeOfficerMeetingRsvp;
    window.changeOfficerMeetingRsvp = function (eventId, emails, status, officerIdx) {
      if (window.currentUserRole !== 'viewer' && status === 'declined') {
        var existing = '';
        try {
          var ov = typeof getRsvpOverrides === 'function' ? getRsvpOverrides() : {};
          var em0 = (Array.isArray(emails) ? emails[0] : emails || '').toLowerCase().trim();
          if (ov[eventId + '_' + em0] && ov[eventId + '_' + em0].comment) existing = ov[eventId + '_' + em0].comment;
        } catch (e) {}
        window.openRsvpDeclineReasonModal(eventId, emails, existing, function () {
          if (typeof openRsvpOfficerDetailsModal === 'function') openRsvpOfficerDetailsModal(officerIdx);
        });
        return;
      }
      return window.__origChangeOfficerMeetingRsvp(eventId, emails, status, officerIdx);
    };
  }

  /* ==========================================================================
   * 1B. VIEWER RSVP CHANGE REQUESTS -> LIVE ADMIN NOTIFICATION & APPROVAL INBOX
   * ========================================================================== */
  var _rsvpReqCtx = null;
  var _rsvpReqStatus = 'accepted';
  var _liveRsvpRequests = [];
  var _knownRsvpReqIds = null;
  var _rsvpReqUnsub = null;

  function _ensureRsvpChangeRequestModal() {
    if (document.getElementById('rsvpChangeRequestModal')) return;
    var host = _ensureModalHost();
    var wrap = document.createElement('div');
    wrap.id = 'rsvpChangeRequestModal';
    wrap.className = 'hidden fixed inset-0 z-[130] bg-slate-950/75 flex items-center justify-center p-4';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.innerHTML =
      '<div class="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border border-indigo-200/80 dark:border-indigo-800/50 shadow-2xl overflow-hidden">' +
        '<div class="px-5 py-4 bg-gradient-to-l from-indigo-500/15 via-indigo-500/5 to-transparent border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2">' +
          '<div>' +
            '<h3 class="font-display font-black text-base text-slate-900 dark:text-white flex items-center gap-2"><span>📋</span> בקשה לשינוי סטטוס הגעה</h3>' +
            '<p id="rsvpReqEventLabel" class="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate"></p>' +
          '</div>' +
          '<button type="button" onclick="closeRsvpChangeRequestModal()" class="w-8 h-8 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 flex items-center justify-center cursor-pointer" aria-label="סגור">✕</button>' +
        '</div>' +
        '<form onsubmit="submitRsvpChangeRequest(event)" class="p-5 space-y-4">' +
          '<div>' +
            '<label for="rsvpReqTargetSelect" class="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">עבור איזה משתתף הבקשה?</label>' +
            '<select id="rsvpReqTargetSelect" class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500/40"></select>' +
          '</div>' +
          '<div>' +
            '<div class="text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">בחר את הסטטוס המבוקש:</div>' +
            '<div class="grid grid-cols-3 gap-2" id="rsvpReqStatusBtns">' +
              '<button type="button" data-st="accepted" onclick="selectRsvpReqStatus(\'accepted\')" class="py-2.5 px-2 rounded-xl border text-xs font-black cursor-pointer transition">✓ מגיע</button>' +
              '<button type="button" data-st="declined" onclick="selectRsvpReqStatus(\'declined\')" class="py-2.5 px-2 rounded-xl border text-xs font-black cursor-pointer transition">✕ לא מגיע</button>' +
              '<button type="button" data-st="tentative" onclick="selectRsvpReqStatus(\'tentative\')" class="py-2.5 px-2 rounded-xl border text-xs font-black cursor-pointer transition">👤 שולח נציג</button>' +
            '</div>' +
          '</div>' +
          '<div>' +
            '<label for="rsvpReqReasonInput" class="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">סיבה / שם נציג / הערה לרל״ש:</label>' +
            '<textarea id="rsvpReqReasonInput" rows="2" maxlength="300" placeholder="למשל: מגיע בזמן / נבצר עקב תרגיל, שולח את הסמג״ד..." class="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500/40"></textarea>' +
          '</div>' +
          '<div class="text-[11px] text-slate-500 dark:text-slate-400 bg-indigo-50/70 dark:bg-indigo-950/30 rounded-xl px-3 py-2 border border-indigo-200/50 dark:border-indigo-800/40">הבקשה תישלח בהתראה מיידית לרל״ש 187, והוא יעדכן את הסטטוס לצמיתות.</div>' +
          '<div class="flex items-center justify-end gap-2">' +
            '<button type="button" onclick="closeRsvpChangeRequestModal()" class="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer">ביטול</button>' +
            '<button type="submit" id="rsvpReqSubmitBtn" class="px-4 py-2 rounded-xl text-xs font-black bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm cursor-pointer transition">שלח בקשה לרל״ש ✈️</button>' +
          '</div>' +
        '</form>' +
      '</div>';
    wrap.addEventListener('click', function (ev) {
      if (ev.target === wrap) window.closeRsvpChangeRequestModal();
    });
    host.appendChild(wrap);
  }

  window.selectRsvpReqStatus = function (st) {
    _rsvpReqStatus = st || 'accepted';
    var box = document.getElementById('rsvpReqStatusBtns');
    if (!box) return;
    Array.prototype.forEach.call(box.querySelectorAll('button[data-st]'), function (btn) {
      var s = btn.getAttribute('data-st');
      var act = s === _rsvpReqStatus;
      if (act && s === 'accepted') btn.className = 'py-2.5 px-2 rounded-xl border-2 border-emerald-600 bg-emerald-600 text-white text-xs font-black cursor-pointer transition shadow-sm';
      else if (act && s === 'declined') btn.className = 'py-2.5 px-2 rounded-xl border-2 border-rose-600 bg-rose-600 text-white text-xs font-black cursor-pointer transition shadow-sm';
      else if (act && s === 'tentative') btn.className = 'py-2.5 px-2 rounded-xl border-2 border-amber-500 bg-amber-500 text-white text-xs font-black cursor-pointer transition shadow-sm';
      else btn.className = 'py-2.5 px-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-bold cursor-pointer transition';
    });
  };

  window.openRsvpChangeRequestModal = function (eventId, eventTitle, eventStart) {
    _ensureRsvpChangeRequestModal();
    var ev = null;
    if (typeof getBrigadeEvents === 'function') {
      ev = getBrigadeEvents().find(function (x) { return x.id === eventId; });
    }
    var targetList = [];
    if (ev && Array.isArray(ev.attendees)) {
      var seen = {};
      ev.attendees.forEach(function (a) {
        if (!a) return;
        var em = String(a.email || '').toLowerCase().trim();
        var calId = String(window.__brigadeCalendarId || '').toLowerCase().trim();
        if (em && ((calId && em === calId) || em.endsWith('@group.calendar.google.com'))) return;
        var c = typeof findContactForAttendee === 'function' ? findContactForAttendee(em, a.displayName || a.name || '') : null;
        var nm = (c ? ((c.firstName || '') + ' ' + (c.lastName || '')).trim() : '') || a.displayName || a.name || em;
        var rl = (c && c.role) || '';
        var key = em || ('nm:' + nm.toLowerCase());
        if (!nm || seen[key]) return;
        seen[key] = true;
        targetList.push({ email: em, name: nm, role: rl });
      });
    }
    _rsvpReqCtx = {
      eventId: eventId || (ev && ev.id) || '',
      eventTitle: eventTitle || (ev && ev.summary) || 'אירוע חטיבתי',
      eventStart: eventStart || (ev && ev.start) || '',
      targets: targetList
    };
    var sel = document.getElementById('rsvpReqTargetSelect');
    if (sel) {
      var u = _user();
      var myEm = u && u.email ? u.email.toLowerCase().trim() : '';
      var opts = '<option value="__self__">👤 אני (' + _esc((u && u.displayName) || myEm || 'עצמי') + ')</option>';
      targetList.forEach(function (t, i) {
        opts += '<option value="' + i + '">' + _esc(t.name) + (t.role ? ' — ' + _esc(t.role) : '') + '</option>';
      });
      sel.innerHTML = opts;
      var selfIdx = targetList.findIndex(function (t) { return t.email && t.email === myEm; });
      if (selfIdx >= 0) sel.value = String(selfIdx);
    }
    var lbl = document.getElementById('rsvpReqEventLabel');
    if (lbl) lbl.textContent = _rsvpReqCtx.eventTitle + (_rsvpReqCtx.eventStart ? ' • ' + String(_rsvpReqCtx.eventStart).split('T')[0] : '');
    var inp = document.getElementById('rsvpReqReasonInput');
    if (inp) inp.value = '';
    window.selectRsvpReqStatus('accepted');
    var modal = document.getElementById('rsvpChangeRequestModal');
    if (modal) modal.classList.remove('hidden');
  };

  window.closeRsvpChangeRequestModal = function () {
    var modal = document.getElementById('rsvpChangeRequestModal');
    if (modal) modal.classList.add('hidden');
    _rsvpReqCtx = null;
  };

  window.submitRsvpChangeRequest = function (ev) {
    if (ev && ev.preventDefault) ev.preventDefault();
    var db = _db(), u = _user();
    if (!db || !u || !u.email || !_rsvpReqCtx || !_rsvpReqCtx.eventId) {
      _toast('יש להתחבר למערכת כדי לשלוח בקשת שינוי', 'warning');
      return;
    }
    var reason = (document.getElementById('rsvpReqReasonInput') || {}).value || '';
    reason = reason.trim().slice(0, 300);
    if ((_rsvpReqStatus === 'declined' || _rsvpReqStatus === 'tentative') && !reason) {
      _toast('נא לכתוב סיבה או שם נציג לפני השליחה', 'warning');
      var inp = document.getElementById('rsvpReqReasonInput');
      if (inp) inp.focus();
      return;
    }
    var emailLow = u.email.toLowerCase().trim();
    var myContact = typeof findContactForAttendee === 'function' ? findContactForAttendee(emailLow, u.displayName || '') : null;
    var reqName = (myContact ? ((myContact.firstName || '') + ' ' + (myContact.lastName || '')).trim() : '') ||
                  (localStorage.getItem('relashon_custom_name_' + emailLow) || '').trim() ||
                  u.displayName || emailLow.split('@')[0];
    var reqRole = myContact && myContact.role ? myContact.role : '';

    var btn = document.getElementById('rsvpReqSubmitBtn');
    if (btn) btn.disabled = true;

    var reqEventTitle = String(_rsvpReqCtx.eventTitle || '').slice(0, 120);
    var reqEventId = String(_rsvpReqCtx.eventId || '').slice(0, 200);
    var reqStatusCopy = _rsvpReqStatus;
    var selEl = document.getElementById('rsvpReqTargetSelect');
    var pickedTarget = (selEl && selEl.value !== '__self__' && _rsvpReqCtx.targets) ? _rsvpReqCtx.targets[Number(selEl.value)] : null;
    var payload = {
      eventId: reqEventId,
      eventTitle: String(_rsvpReqCtx.eventTitle).slice(0, 200),
      eventStart: String(_rsvpReqCtx.eventStart || '').slice(0, 60),
      requesterEmail: emailLow,
      requesterName: String(reqName).slice(0, 120),
      requesterRole: String(reqRole).slice(0, 120),
      requestedStatus: _rsvpReqStatus,
      reason: reason,
      status: 'pending',
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    };
    if (pickedTarget) {
      payload.targetEmail = (pickedTarget.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(pickedTarget.email)) ? pickedTarget.email : '';
      if (pickedTarget.name) payload.targetName = String(pickedTarget.name).slice(0, 120);
      if (pickedTarget.role) payload.targetRole = String(pickedTarget.role).slice(0, 120);
    }
    db.collection('rsvp_change_requests').add(payload).then(function () {
      if (btn) btn.disabled = false;
      window.closeRsvpChangeRequestModal();
      _toast('✅ בקשת השינוי נשלחה לרל״ש 187! תקבל עדכון לאחר האישור.', 'success');
      if (typeof window.relashonSendCloudPush === 'function') {
        var forTxt = payload.targetName && payload.targetName !== payload.requesterName ? (' עבור ' + payload.targetName) : '';
        window.relashonSendCloudPush({
          target: 'admin',
          title: '📋 בקשת שינוי הגעה — ' + reqName + forTxt,
          body: _statusHe(reqStatusCopy) + ' • ' + reqEventTitle + (reason ? ' — ' + reason.slice(0, 90) : ''),
          url: 'https://achiyasasson.github.io/relashon-1871/?tab=rsvp&ev=' + encodeURIComponent(reqEventId),
          tag: 'rsvp-req'
        });
      }
    }).catch(function (err) {
      if (btn) btn.disabled = false;
      console.warn('RSVP change request error:', err);
      _toast('שגיאה בשליחת הבקשה — בדוק חיבור והרשאות', 'error');
    });
  };

  function _statusHe(st) {
    if (st === 'accepted') return 'אישור הגעה ✓';
    if (st === 'declined') return 'לא מגיע / דחייה ✕';
    return 'שולח נציג / טנטטיבי 👤';
  }

  window.renderAdminRsvpRequestsPanel = function () {
    var rsvpTab = document.getElementById('tabContentRsvp');
    if (!rsvpTab) return;
    var panel = document.getElementById('v16AdminRsvpReqPanel');
    var pending = _liveRsvpRequests.filter(function (r) { return r.status === 'pending'; });

    if (window.currentUserRole !== 'admin' || pending.length === 0) {
      if (panel) panel.remove();
      return;
    }
    if (!panel) {
      panel = document.createElement('div');
      panel.id = 'v16AdminRsvpReqPanel';
      panel.className = 'rounded-3xl p-4 sm:p-5 bg-gradient-to-l from-amber-50 via-white to-white dark:from-amber-950/35 dark:via-slate-900 dark:to-slate-900 border-2 border-amber-400/70 dark:border-amber-600/50 shadow-lg space-y-3';
      rsvpTab.insertBefore(panel, rsvpTab.firstChild);
    }
    panel.innerHTML =
      '<div class="flex items-center justify-between gap-2 flex-wrap">' +
        '<div class="flex items-center gap-2">' +
          '<span class="w-8 h-8 rounded-xl bg-amber-500 text-white flex items-center justify-center font-black text-sm shadow-sm">' + pending.length + '</span>' +
          '<div>' +
            '<h4 class="font-display font-black text-sm text-slate-900 dark:text-white">בקשות שינוי אישור הגעה ממתינות לאישורך</h4>' +
            '<p class="text-[11px] text-slate-500 dark:text-slate-400">אישור יעדכן את הסטטוס והסיבה לצמיתות ביומן ובלוח ה-RSVP</p>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="space-y-2.5">' +
        pending.map(function (req) {
          var who = _esc(req.requesterName || req.requesterEmail) + (req.requesterRole ? ' (' + _esc(req.requesterRole) + ')' : '');
          var badgeCls = req.requestedStatus === 'accepted'
            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
            : (req.requestedStatus === 'declined' ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300' : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300');
          return '<div class="p-3.5 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3">' +
            '<div class="min-w-0 space-y-1">' +
              '<div class="flex items-center gap-2 flex-wrap">' +
                '<span class="font-black text-xs text-slate-900 dark:text-white">👤 ' + who + '</span>' +
                (req.targetName && req.targetName !== req.requesterName ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-black bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-200">🎯 עבור: ' + _esc(req.targetName) + (req.targetRole ? ' (' + _esc(req.targetRole) + ')' : '') + '</span>' : '') +
                '<span class="px-2 py-0.5 rounded-full text-[10px] font-black ' + badgeCls + '">' + _statusHe(req.requestedStatus) + '</span>' +
              '</div>' +
              '<div class="text-xs font-bold text-indigo-700 dark:text-indigo-300 truncate">📅 ' + _esc(req.eventTitle || '') + (req.eventStart ? ' • ' + _esc(String(req.eventStart).split('T')[0]) : '') + '</div>' +
              (req.reason ? '<div class="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-900/60 px-2.5 py-1 rounded-lg border border-slate-200/60 dark:border-slate-700/60">💬 <b>סיבה / הערה:</b> ' + _esc(req.reason) + '</div>' : '') +
            '</div>' +
            '<div class="flex items-center gap-1.5 shrink-0">' +
              '<button type="button" onclick="resolveAdminRsvpRequest(\'' + escAttrJs(req.id) + '\', true)" class="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black cursor-pointer transition shadow-sm">✓ אשר ועדכן לצמיתות</button>' +
              '<button type="button" onclick="resolveAdminRsvpRequest(\'' + escAttrJs(req.id) + '\', false)" class="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-700 hover:bg-rose-500 hover:text-white text-slate-600 dark:text-slate-200 text-xs font-bold cursor-pointer transition">✕ דחה</button>' +
            '</div>' +
          '</div>';
        }).join('') +
      '</div>';
  };

  window.resolveAdminRsvpRequest = function (reqId, approve) {
    if (window.currentUserRole !== 'admin') return;
    var db = _db();
    var req = _liveRsvpRequests.find(function (r) { return r.id === reqId; });
    if (!db || !req) return;

    if (approve) {
      var hasTarget = Boolean((req.targetEmail && String(req.targetEmail).trim()) || (req.targetName && String(req.targetName).trim()));
      var pEmail = String(hasTarget ? (req.targetEmail || '') : (req.requesterEmail || '')).toLowerCase().trim();
      var pName = (hasTarget && req.targetName) ? req.targetName : req.requesterName;
      var pRole = (hasTarget && req.targetRole) ? req.targetRole : (req.requesterRole || '');
      var emails = [];
      if (pEmail) emails.push(pEmail);
      if (typeof findContactForAttendee === 'function') {
        var c = findContactForAttendee(pEmail, pName);
        if (c) {
          if (c.email && emails.indexOf(c.email.toLowerCase()) === -1) emails.push(c.email.toLowerCase());
          if (c.workEmail && emails.indexOf(c.workEmail.toLowerCase()) === -1) emails.push(c.workEmail.toLowerCase());
        }
      }
      if (typeof getBrigadeEvents === 'function') {
        var evObj = getBrigadeEvents().find(function (x) { return x && x.id === req.eventId; });
        if (evObj && Array.isArray(evObj.attendees)) {
          var nLow = String(pName || '').trim().toLowerCase();
          var rLow = String(pRole || '').trim().toLowerCase();
          evObj.attendees.forEach(function (a) {
            var aEm = String(a.email || '').toLowerCase().trim();
            var aNm = String(a.displayName || a.name || '').trim().toLowerCase();
            if (aEm && ((nLow && aNm === nLow) || (rLow && aNm.indexOf(rLow) !== -1))) {
              if (emails.indexOf(aEm) === -1) emails.push(aEm);
            }
          });
        }
      }
      var targetStatus = req.requestedStatus === 'tentative' ? 'declined' : req.requestedStatus;
      var noteText = req.requestedStatus === 'tentative'
        ? (req.reason ? 'נציג: ' + req.reason : 'שולח נציג')
        : (req.reason || '');
      if (emails.length) {
        if (typeof window.__origChangeAttendeeStatus === 'function') {
          window.__origChangeAttendeeStatus(req.eventId, emails, targetStatus, noteText);
        } else if (typeof changeAttendeeStatus === 'function') {
          changeAttendeeStatus(req.eventId, emails, targetStatus, noteText);
        }
      } else {
        _toast('לא נמצא מייל תואם לעדכון — יש לעדכן ידנית באישורי ההגעה', 'warning');
        return;
      }
    }

    db.collection('rsvp_change_requests').doc(reqId).update({
      status: approve ? 'approved' : 'rejected',
      resolvedAt: firebase.firestore.FieldValue.serverTimestamp()
    }).then(function () {
      _toast(approve ? '✅ הבקשה אושרה והסטטוס עודכן לצמיתות!' : 'הבקשה נדחתה', approve ? 'success' : 'info');
    }).catch(function (err) {
      console.warn('Resolve RSVP request error:', err);
      _toast('שגיאה בעדכון הבקשה', 'error');
    });
  };

  function _startAdminRsvpRequestsListener() {
    var db = _db();
    if (!db || window.currentUserRole !== 'admin' || _rsvpReqUnsub) return;
    _rsvpReqUnsub = db.collection('rsvp_change_requests')
      .where('status', '==', 'pending')
      .orderBy('createdAt', 'desc')
      .limit(50)
      .onSnapshot(function (snap) {
        var arr = [];
        snap.forEach(function (doc) {
          var d = doc.data() || {};
          d.id = doc.id;
          arr.push(d);
          if (_knownRsvpReqIds !== null && !_knownRsvpReqIds[doc.id]) {
            var who = (d.requesterName || d.requesterEmail || 'משתמש') + (d.requesterRole ? ' (' + d.requesterRole + ')' : '');
            var title = '📋 בקשת שינוי RSVP מ-' + who;
            var body = _statusHe(d.requestedStatus) + ' • ' + (d.eventTitle || '') + (d.reason ? ' — ' + d.reason : '');
            if (typeof window.showLiveAlertBanner === 'function') {
              window.showLiveAlertBanner('📋', title, body, 'טפל בבקשה ←', function () {
                if (typeof switchTab === 'function') switchTab('rsvp');
                setTimeout(window.renderAdminRsvpRequestsPanel, 120);
              });
            }
            if (typeof triggerNativeNotification === 'function') {
              triggerNativeNotification(title, body, 'rsvp_req_' + doc.id);
            }
          }
        });
        _knownRsvpReqIds = {};
        arr.forEach(function (x) { _knownRsvpReqIds[x.id] = true; });
        _liveRsvpRequests = arr;
        window.renderAdminRsvpRequestsPanel();
      }, function (err) {
        // Fallback query without composite index if index isn't built yet
        console.warn('rsvp_change_requests ordered listener fallback:', err && err.message);
        if (_rsvpReqUnsub) { _rsvpReqUnsub(); _rsvpReqUnsub = null; }
        _rsvpReqUnsub = db.collection('rsvp_change_requests').where('status', '==', 'pending').onSnapshot(function (snap2) {
          var arr2 = [];
          snap2.forEach(function (doc) {
            var d = doc.data() || {};
            d.id = doc.id;
            arr2.push(d);
            if (_knownRsvpReqIds !== null && !_knownRsvpReqIds[doc.id]) {
              var who = (d.requesterName || d.requesterEmail || 'משתמש') + (d.requesterRole ? ' (' + d.requesterRole + ')' : '');
              var title = '📋 בקשת שינוי RSVP מ-' + who;
              var body = _statusHe(d.requestedStatus) + ' • ' + (d.eventTitle || '') + (d.reason ? ' — ' + d.reason : '');
              if (typeof window.showLiveAlertBanner === 'function') {
                window.showLiveAlertBanner('📋', title, body, 'טפל בבקשה ←', function () {
                  if (typeof switchTab === 'function') switchTab('rsvp');
                  setTimeout(window.renderAdminRsvpRequestsPanel, 120);
                });
              }
            }
          });
          _knownRsvpReqIds = {};
          arr2.forEach(function (x) { _knownRsvpReqIds[x.id] = true; });
          _liveRsvpRequests = arr2;
          window.renderAdminRsvpRequestsPanel();
        }, function () {});
      });
  }

  // Inject Viewer "בקש שינוי סטטוס" OR Admin "שלח התראת Push לטלפון" bar into active RSVP card!
  function _injectViewerRsvpTrigger() {
    var rsvpCard = document.getElementById('rsvpActiveMeetingCard');
    var oldVbtn = document.getElementById('v16ViewerReqRsvpBtn');
    var oldAbar = document.getElementById('v16AdminPushRsvpBar');
    if (window.currentUserRole === 'admin') {
      if (oldVbtn) oldVbtn.remove();
      window.renderAdminRsvpRequestsPanel();
      if (rsvpCard && typeof selectedRsvpEventId !== 'undefined' && selectedRsvpEventId) {
        if (!oldAbar) {
          var abar = document.createElement('div');
          abar.id = 'v16AdminPushRsvpBar';
          abar.className = 'mt-3 pt-3 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-2 flex-wrap';
          abar.innerHTML =
            '<span class="text-xs font-bold text-slate-500 dark:text-slate-400">שלח סטטוס הגעה או תזכורת בהתראת Push לטלפון (פתיחה ישירה לזימון זה):</span>' +
            '<button type="button" onclick="openDesktopRsvpPushModal(selectedRsvpEventId)" class="px-3.5 py-2 rounded-xl bg-gradient-to-l from-indigo-600 to-blue-600 hover:opacity-95 text-white text-xs font-black shadow-md cursor-pointer transition flex items-center gap-1.5">🔔 שלח סטטוס / התראה לטלפון</button>';
          rsvpCard.appendChild(abar);
        }
      }
      return;
    }
    if (oldAbar) oldAbar.remove();
    var oldApanel = document.getElementById('v16AdminRsvpReqPanel');
    if (oldApanel) oldApanel.remove();
    if (rsvpCard && typeof selectedRsvpEventId !== 'undefined' && selectedRsvpEventId) {
      if (!oldVbtn) {
        var bar = document.createElement('div');
        bar.id = 'v16ViewerReqRsvpBtn';
        bar.className = 'mt-3 pt-3 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-2 flex-wrap';
        bar.innerHTML =
          '<span class="text-xs font-bold text-slate-500 dark:text-slate-400">רוצה לעדכן סטטוס הגעה שלך או של משתתף אחר בדיון זה?</span>' +
          '<button type="button" onclick="openRsvpChangeRequestModal(selectedRsvpEventId)" class="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black shadow-sm cursor-pointer transition flex items-center gap-1.5">📋 בקש שינוי סטטוס מהרל״ש</button>';
        rsvpCard.appendChild(bar);
      }
    }
  }

  /* ==========================================================================
   * 2. CALENDAR CONFLICT DETECTOR (Memoized Overlapping Meetings)
   * ========================================================================== */
  var _conflictsMemoKey = '';
  var _conflictsMemoVal = [];
  window.detectCalendarConflicts = function () {
    if (typeof getBrigadeEvents !== 'function') return [];
    var allEvs = getBrigadeEvents() || [];
    var now = new Date();
    now.setHours(0, 0, 0, 0);
    var firstEv = allEvs[0], lastEv = allEvs[allEvs.length - 1];
    var memoKey = now.getTime() + '|' + allEvs.length + '|' + (firstEv && firstEv.id || '') + '|' + (lastEv && lastEv.id || '') + '|' + (lastEv && lastEv.start || '');
    if (memoKey === _conflictsMemoKey) return _conflictsMemoVal;
    var cutoff = new Date(now.getTime() + 30 * 86400000);
    var timed = allEvs.filter(function (ev) {
      if (!ev || ev.allDay || !ev.start || String(ev.start).indexOf('T') === -1) return false;
      var s = new Date(ev.start);
      return !isNaN(s.getTime()) && s >= now && s <= cutoff;
    });

    var byDay = {};
    timed.forEach(function (ev) {
      var d = _dateIsoIl(ev);
      if (!d) return;
      (byDay[d] || (byDay[d] = [])).push(ev);
    });

    var seniorRegex = /(סמח״ט|סמח"ט|מח״ט|מח"ט|רמ״ט|רמ"ט|מג״ד|מג"ד)/g;
    var conflicts = [];

    Object.keys(byDay).sort().forEach(function (dayIso) {
      var list = byDay[dayIso].map(function (ev) {
        var s = new Date(ev.start).getTime();
        var e = ev.end ? new Date(ev.end).getTime() : s + 3600000;
        if (isNaN(e) || e <= s) e = s + 3600000;
        var people = {};
        if (Array.isArray(ev.attendees)) {
          ev.attendees.forEach(function (a) {
            var em = (a.email || '').toLowerCase().trim();
            var calId = String(window.__brigadeCalendarId || '').toLowerCase().trim();
            if (em && !(calId && em === calId) && !em.endsWith('@group.calendar.google.com')) people[em] = a.displayName || a.name || em;
          });
        }
        var txt = (ev.summary || '') + ' ' + (ev.description || '');
        var roles = txt.match(seniorRegex) || [];
        return { ev: ev, s: s, e: e, people: people, roles: roles };
      }).sort(function (a, b) { return a.s - b.s; });

      for (var i = 0; i < list.length; i++) {
        for (var j = i + 1; j < list.length; j++) {
          var A = list[i], B = list[j];
          if (B.s >= A.e) break;
          var shared = [];
          Object.keys(A.people).forEach(function (em) {
            if (B.people[em]) {
              var c = typeof findContactForAttendee === 'function' ? findContactForAttendee(em, A.people[em]) : null;
              shared.push(c ? ((c.role || '') + ' ' + (c.firstName || '')).trim() : A.people[em]);
            }
          });
          A.roles.forEach(function (r) {
            if (B.roles.indexOf(r) !== -1 && shared.indexOf(r) === -1) shared.push(r);
          });
          if (shared.length > 0) {
            conflicts.push({
              dayIso: dayIso,
              eventA: A.ev,
              eventB: B.ev,
              shared: shared.slice(0, 4)
            });
          }
        }
      }
    });
    _conflictsMemoKey = memoKey;
    _conflictsMemoVal = conflicts;
    return conflicts;
  };

  window.updateCalConflictBadge = function () {
    var conflicts = window.detectCalendarConflicts();
    var targetBar = document.getElementById('calStickyFilterBar') || document.getElementById('calDesktopIntroCard');
    if (!targetBar) return;
    var btn = document.getElementById('v16CalConflictPill');
    if (conflicts.length === 0) {
      if (btn) btn.remove();
      return;
    }
    var txt = '⚠️ ' + conflicts.length + ' חפיפות';
    if (!btn) {
      btn = document.createElement('button');
      btn.id = 'v16CalConflictPill';
      btn.type = 'button';
      btn.onclick = window.openCalConflictsModal;
      btn.className = 'px-2.5 py-1 rounded-full bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/60 text-amber-800 dark:text-amber-300 text-[11px] font-black inline-flex items-center gap-1 cursor-pointer transition shrink-0';
      targetBar.appendChild(btn);
    }
    if (btn.textContent !== txt) btn.textContent = txt;
  };

  window.openCalConflictsModal = function () {
    var conflicts = window.detectCalendarConflicts();
    var host = _ensureModalHost();
    var modal = document.getElementById('v16ConflictsModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'v16ConflictsModal';
      modal.className = 'hidden fixed inset-0 z-[130] bg-slate-950/75 flex items-center justify-center p-4';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.addEventListener('click', function (ev) { if (ev.target === modal) modal.classList.add('hidden'); });
      host.appendChild(modal);
    }
    modal.innerHTML =
      '<div class="w-full max-w-lg max-h-[82vh] flex flex-col rounded-3xl bg-white dark:bg-slate-900 border border-amber-300/70 dark:border-amber-700/60 shadow-2xl overflow-hidden">' +
        '<div class="px-5 py-4 bg-amber-500/10 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">' +
          '<div>' +
            '<h3 class="font-display font-black text-base text-slate-900 dark:text-white">⚠️ גלאי חפיפות בלו״ז (30 יום קרובים)</h3>' +
            '<p class="text-xs text-slate-500 dark:text-slate-400">' + conflicts.length + ' התנגשויות שעות לאותם מפקדים / תפקידים</p>' +
          '</div>' +
          '<button type="button" onclick="document.getElementById(\'v16ConflictsModal\').classList.add(\'hidden\')" class="w-8 h-8 rounded-full hover:bg-slate-200/60 dark:hover:bg-slate-800 text-slate-500 cursor-pointer">✕</button>' +
        '</div>' +
        '<div class="p-4 overflow-y-auto space-y-3">' +
          (conflicts.length === 0
            ? '<div class="text-center py-8 text-sm font-bold text-emerald-600 dark:text-emerald-400">✅ אין חפיפות בלו״ז הקרוב!</div>'
            : conflicts.map(function (c) {
                return '<div class="p-3.5 rounded-2xl bg-amber-50/60 dark:bg-slate-800/80 border border-amber-200 dark:border-amber-800/50 space-y-2">' +
                  '<div class="flex items-center justify-between gap-2 text-xs">' +
                    '<span class="font-black text-amber-800 dark:text-amber-300">📅 ' + _esc(c.dayIso) + '</span>' +
                    '<span class="text-[11px] font-bold text-slate-600 dark:text-slate-300 truncate">משותף: ' + _esc(c.shared.join(', ')) + '</span>' +
                  '</div>' +
                  '<div class="grid grid-cols-1 sm:grid-cols-2 gap-2">' +
                    '<button type="button" onclick="document.getElementById(\'v16ConflictsModal\').classList.add(\'hidden\');openCalEventModalById(\'' + escAttrJs(c.eventA.id) + '\')" class="text-right p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-indigo-400 cursor-pointer transition">' +
                      '<div class="font-black text-xs text-slate-900 dark:text-white truncate">' + _esc(c.eventA.summary) + '</div>' +
                      '<div class="text-[11px] font-mono text-indigo-600 dark:text-indigo-400 mt-0.5">' + _esc(_clockIl(c.eventA.start)) + ' - ' + _esc(_clockIl(c.eventA.end)) + '</div>' +
                    '</button>' +
                    '<button type="button" onclick="document.getElementById(\'v16ConflictsModal\').classList.add(\'hidden\');openCalEventModalById(\'' + escAttrJs(c.eventB.id) + '\')" class="text-right p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-indigo-400 cursor-pointer transition">' +
                      '<div class="font-black text-xs text-slate-900 dark:text-white truncate">' + _esc(c.eventB.summary) + '</div>' +
                      '<div class="text-[11px] font-mono text-rose-600 dark:text-rose-400 mt-0.5">' + _esc(_clockIl(c.eventB.start)) + ' - ' + _esc(_clockIl(c.eventB.end)) + '</div>' +
                    '</button>' +
                  '</div>' +
                '</div>';
              }).join('')) +
        '</div>' +
      '</div>';
    modal.classList.remove('hidden');
  };

  /* ==========================================================================
   * 4. GLOBAL QUICK SEARCH COMMAND PALETTE (Ctrl+K / Cmd+K)
   * ========================================================================== */
  var _qsItems = [];
  var _qsActiveIdx = 0;

  function _ensureQuickSearchModal() {
    if (document.getElementById('globalQuickSearchModal')) return;
    var host = _ensureModalHost();
    var wrap = document.createElement('div');
    wrap.id = 'globalQuickSearchModal';
    wrap.className = 'hidden fixed inset-0 z-[140] bg-slate-950/75 flex items-start justify-center pt-[10vh] p-4';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.innerHTML =
      '<div class="w-full max-w-xl rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden">' +
        '<div class="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-3">' +
          '<span class="text-lg">🔍</span>' +
          '<input id="globalQuickSearchInput" type="search" autocomplete="off" placeholder="חפש קצין, טלפון, דיון, משימה או תבנית... (Ctrl+K)" class="flex-1 bg-transparent text-sm font-bold text-slate-900 dark:text-white outline-none">' +
          '<kbd class="hidden sm:inline-block px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[10px] font-mono text-slate-500 border border-slate-200 dark:border-slate-700">ESC</kbd>' +
        '</div>' +
        '<div id="globalQuickSearchResults" class="max-h-[58vh] overflow-y-auto p-2 space-y-1"></div>' +
        '<div class="px-4 py-2 bg-slate-50 dark:bg-slate-950/60 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500">' +
          '<span>↑↓ ניווט • Enter בחירה</span>' +
          '<span>רלש״ון 187 • חיפוש מהיר</span>' +
        '</div>' +
      '</div>';
    wrap.addEventListener('click', function (ev) { if (ev.target === wrap) window.closeGlobalQuickSearch(); });
    host.appendChild(wrap);

    var inp = document.getElementById('globalQuickSearchInput');
    inp.addEventListener('input', function () { _renderQuickSearch(inp.value); });
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); window.closeGlobalQuickSearch(); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); _qsActiveIdx = Math.min(_qsItems.length - 1, _qsActiveIdx + 1); _highlightQs(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); _qsActiveIdx = Math.max(0, _qsActiveIdx - 1); _highlightQs(); }
      else if (e.key === 'Enter' && _qsItems[_qsActiveIdx]) { e.preventDefault(); _qsItems[_qsActiveIdx].action(); }
    });
  }

  function _highlightQs() {
    var box = document.getElementById('globalQuickSearchResults');
    if (!box) return;
    Array.prototype.forEach.call(box.querySelectorAll('[data-qs-idx]'), function (el) {
      var act = parseInt(el.getAttribute('data-qs-idx'), 10) === _qsActiveIdx;
      el.classList.toggle('bg-indigo-50', act);
      el.classList.toggle('dark:bg-indigo-950/50', act);
    });
  }

  function _renderQuickSearch(rawQ) {
    var box = document.getElementById('globalQuickSearchResults');
    if (!box) return;
    var q = (rawQ || '').toLowerCase().trim();
    _qsItems = [];
    _qsActiveIdx = 0;

    // 1. Contacts
    var cList = typeof getContacts === 'function' ? getContacts() : [];
    cList.filter(function (c) {
      if (!q) return false;
      var hay = ((c.role || '') + ' ' + (c.firstName || '') + ' ' + (c.lastName || '') + ' ' + (c.phone || '') + ' ' + (c.email || '')).toLowerCase();
      return hay.indexOf(q) !== -1;
    }).slice(0, 6).forEach(function (c) {
      var nm = ((c.firstName || '') + ' ' + (c.lastName || '')).trim();
      _qsItems.push({
        icon: '📞',
        group: 'אלפון',
        title: (c.role ? c.role + ' — ' : '') + nm,
        sub: (c.phone || 'ללא טלפון') + (c.email ? ' • ' + c.email : ''),
        phone: c.phone || '',
        action: function () {
          window.closeGlobalQuickSearch();
          if (typeof switchTab === 'function') switchTab('phonebook');
          setTimeout(function () {
            var si = document.getElementById('phonebookSearchInput');
            if (si) { si.value = nm || c.role || ''; if (typeof renderPhonebookTable === 'function') renderPhonebookTable(); }
          }, 80);
        }
      });
    });

    // 2. Events
    var evs = typeof getBrigadeEvents === 'function' ? getBrigadeEvents() : [];
    evs.filter(function (ev) {
      if (!q) return typeof isEventUpcoming === 'function' ? isEventUpcoming(ev) : true;
      var hay = ((ev.summary || '') + ' ' + (ev.location || '') + ' ' + (ev.description || '')).toLowerCase();
      return hay.indexOf(q) !== -1;
    }).slice(0, q ? 6 : 4).forEach(function (ev) {
      _qsItems.push({
        icon: '📅',
        group: 'לו״ז',
        title: ev.summary || 'אירוע',
        sub: _dateIsoIl(ev) + (ev.allDay ? ' • כל היום' : ' • ' + _clockIl(ev.start)) + (ev.location ? ' • ' + ev.location : ''),
        action: function () {
          window.closeGlobalQuickSearch();
          if (typeof openCalEventModalById === 'function') openCalEventModalById(ev.id);
        }
      });
    });

    // 3. Tasks (Admin only)
    if (window.currentUserRole === 'admin' && typeof getTasks === 'function') {
      getTasks().filter(function (t) {
        if (!q) return !t.completed;
        var hay = ((t.title || '') + ' ' + (t.assignee || '') + ' ' + (t.notes || '')).toLowerCase();
        return hay.indexOf(q) !== -1;
      }).slice(0, q ? 5 : 3).forEach(function (t, idx) {
        _qsItems.push({
          icon: t.completed ? '✅' : '📋',
          group: 'משימות',
          title: t.title || 'משימה',
          sub: (t.assignee || 'לשכה') + (t.dueDate ? ' • יעד: ' + t.dueDate : ''),
          action: function () {
            window.closeGlobalQuickSearch();
            if (typeof switchTab === 'function') switchTab('tasks');
            setTimeout(function () {
              var allT = getTasks();
              var realIdx = allT.indexOf(t);
              if (realIdx >= 0 && typeof openTaskDetailsModal === 'function') openTaskDetailsModal(realIdx);
            }, 80);
          }
        });
      });
    }

    // 4. Quick Actions
    if (!q || 'הדפס תדריך pdf'.indexOf(q) !== -1) {
      _qsItems.push({
        icon: '🖨️',
        group: 'פעולה מהירה',
        title: 'הפקת תדריך יומי להדפסה / PDF',
        sub: 'דף לו״ז + אישורי הגעה נקי להדפסה',
        action: function () { window.closeGlobalQuickSearch(); window.openPrintCommandBrief('day'); }
      });
    }
    if (!q || 'חפיפות התנגשות לוז'.indexOf(q) !== -1) {
      _qsItems.push({
        icon: '⚠️',
        group: 'פעולה מהירה',
        title: 'בדיקת חפיפות בלו״ז הקרוב',
        sub: 'מאתר התנגשויות שעות לאותם מפקדים',
        action: function () { window.closeGlobalQuickSearch(); window.openCalConflictsModal(); }
      });
    }

    if (_qsItems.length === 0) {
      box.innerHTML = '<div class="text-center py-8 text-xs text-slate-400">לא נמצאו תוצאות עבור "' + _esc(rawQ) + '"</div>';
      return;
    }

    box.innerHTML = '';
    _qsItems.forEach(function (item, i) {
      var row = document.createElement('div');
      row.setAttribute('data-qs-idx', String(i));
      row.className = 'px-3 py-2.5 rounded-xl hover:bg-indigo-50 dark:hover:bg-indigo-950/40 flex items-center justify-between gap-2 cursor-pointer transition';
      var quickPhone = item.phone
        ? '<div class="flex items-center gap-1 shrink-0">' +
            '<a href="tel:' + _esc(item.phone) + '" onclick="event.stopPropagation()" class="px-2 py-1 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold">חייג</a>' +
            '<a href="' + _esc(typeof getWhatsAppUrl === 'function' ? getWhatsAppUrl(item.phone) : '#') + '" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()" class="px-2 py-1 rounded-lg bg-green-500/15 text-green-700 dark:text-green-300 text-[11px] font-bold">WA</a>' +
          '</div>'
        : '<span class="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-500 shrink-0">' + _esc(item.group) + '</span>';
      row.innerHTML =
        '<div class="flex items-center gap-2.5 min-w-0">' +
          '<span class="text-base shrink-0">' + item.icon + '</span>' +
          '<div class="min-w-0">' +
            '<div class="font-bold text-xs text-slate-900 dark:text-white truncate">' + _esc(item.title) + '</div>' +
            '<div class="text-[11px] text-slate-500 dark:text-slate-400 truncate">' + _esc(item.sub) + '</div>' +
          '</div>' +
        '</div>' + quickPhone;
      row.onclick = item.action;
      box.appendChild(row);
    });
    _highlightQs();
  }

  window.openGlobalQuickSearch = function () {
    _ensureQuickSearchModal();
    var modal = document.getElementById('globalQuickSearchModal');
    var inp = document.getElementById('globalQuickSearchInput');
    if (modal) modal.classList.remove('hidden');
    if (inp) { inp.value = ''; _renderQuickSearch(''); setTimeout(function () { inp.focus(); }, 40); }
  };

  window.closeGlobalQuickSearch = function () {
    var modal = document.getElementById('globalQuickSearchModal');
    if (modal) modal.classList.add('hidden');
  };

  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K' || e.key === 'ל')) {
      e.preventDefault();
      var m = document.getElementById('globalQuickSearchModal');
      if (m && !m.classList.contains('hidden')) window.closeGlobalQuickSearch();
      else window.openGlobalQuickSearch();
    }
  });

  /* ==========================================================================
   * 6. PRINTABLE / PDF COMMAND BRIEF (Daily & Weekly)
   * ========================================================================== */
  window.openPrintCommandBrief = function (rangeMode) {
    var mode = rangeMode === 'week' ? 'week' : 'day';
    var baseDate = typeof currentCalDate !== 'undefined' && currentCalDate instanceof Date ? new Date(currentCalDate) : new Date();
    baseDate.setHours(0, 0, 0, 0);
    var days = [];
    if (mode === 'day') {
      days.push(new Date(baseDate));
    } else {
      var startSun = new Date(baseDate);
      startSun.setDate(baseDate.getDate() - baseDate.getDay());
      for (var d = 0; d < 7; d++) {
        var dd = new Date(startSun);
        dd.setDate(startSun.getDate() + d);
        days.push(dd);
      }
    }

    var allEvs = typeof getBrigadeEvents === 'function' ? getBrigadeEvents() : [];
    var hebDays = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
    var totalCount = 0;

    var sectionsHtml = days.map(function (dt) {
      var iso = dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0');
      var dayEvs = allEvs.filter(function (ev) {
        return typeof isEventOnDate === 'function' ? isEventOnDate(ev, iso) : _dateIsoIl(ev) === iso;
      }).sort(function (a, b) { return new Date(a.start) - new Date(b.start); });
      totalCount += dayEvs.length;
      if (mode === 'week' && dayEvs.length === 0) return '';
      var hebDate = typeof getHebrewDateString === 'function' ? getHebrewDateString(dt) : '';
      return '<section class="pb-section">' +
        '<h2 class="pb-day-title">יום ' + hebDays[dt.getDay()] + ', ' + dt.toLocaleDateString('he-IL') + (hebDate ? ' (' + _esc(hebDate) + ')' : '') + ' — ' + dayEvs.length + ' אירועים</h2>' +
        (dayEvs.length === 0
          ? '<p class="pb-empty">אין דיונים או אירועים מתוכננים ליום זה.</p>'
          : '<table class="pb-table"><thead><tr><th style="width:15%">שעה</th><th style="width:32%">דיון / פעילות</th><th style="width:20%">מיקום</th><th style="width:33%">תמונת מצב RSVP</th></tr></thead><tbody>' +
            dayEvs.map(function (ev) {
              var timeTxt = ev.allDay ? 'כל היום' : (_clockIl(ev.start) + (ev.end ? ' - ' + _clockIl(ev.end) : ''));
              var rsvpTxt = '—';
              if (Array.isArray(ev.attendees) && ev.attendees.length > 0 && typeof unifyAttendees === 'function') {
                var u = unifyAttendees(ev.attendees);
                var acc = u.filter(function (x) { return x.responseStatus === 'accepted'; }).length;
                var dec = u.filter(function (x) { return x.responseStatus === 'declined'; });
                var pend = u.length - acc - dec.length;
                rsvpTxt = '✓ ' + acc + ' אישרו | ? ' + pend + ' ממתינים' + (dec.length ? ' | ✕ ' + dec.length + ' דחו' : '');
                if (dec.length > 0) {
                  rsvpTxt += '<div class="pb-declines">' + dec.map(function (x) {
                    return '• ' + _esc(x.displayName) + (x.comment ? ' (' + _esc(x.comment) + ')' : '');
                  }).join(' , ') + '</div>';
                }
              }
              return '<tr><td class="pb-mono">' + _esc(timeTxt) + '</td><td><b>' + _esc(ev.summary || '') + '</b></td><td>' + _esc(ev.location || '—') + '</td><td>' + rsvpTxt + '</td></tr>';
            }).join('') +
            '</tbody></table>') +
      '</section>';
    }).join('');

    var root = document.getElementById('relashonPrintBriefRoot');
    if (!root) {
      root = document.createElement('div');
      root.id = 'relashonPrintBriefRoot';
      document.body.appendChild(root);
    }
    root.innerHTML =
      '<div class="pb-header">' +
        '<div style="display:flex;align-items:center;gap:12px;">' +
          '<img src="./icon-192.png" alt="187" style="width:46px;height:46px;object-fit:contain;">' +
          '<div><h1 style="font-size:20px;font-weight:900;margin:0;">חטיבת יהונתן 187 — ' + (mode === 'week' ? 'תדריך לו״ז שבועי' : 'תדריך לו״ז יומי') + '</h1>' +
          '<div style="font-size:12px;color:#475569;">הופק ממערכת רלש״ון 187 • ' + new Date().toLocaleString('he-IL') + ' • סה״כ ' + totalCount + ' אירועים</div></div>' +
        '</div>' +
      '</div>' +
      (sectionsHtml || '<p class="pb-empty">אין אירועים בטווח שנבחר.</p>');

    document.body.classList.add('printing-command-brief');
    var cleanup = function () {
      document.body.classList.remove('printing-command-brief');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    setTimeout(function () { window.print(); }, 120);
  };

  /* ==========================================================================
   * 7. OPERATIONAL MODE (מצב חמ״ל / חירום) — REAL-TIME ACROSS ALL USERS
   * ========================================================================== */
  window.__operationalMode = false;

  window.applyOperationalMode = function (enabled) {
    window.__operationalMode = !!enabled;
    document.body.classList.toggle('ops-mode-active', window.__operationalMode);

    var pill = document.getElementById('v16OpsActiveBanner');
    if (window.__operationalMode) {
      if (!pill) {
        pill = document.createElement('div');
        pill.id = 'v16OpsActiveBanner';
        pill.className = 'w-full bg-rose-700 text-white text-center text-[11px] font-black py-1 px-3 flex items-center justify-center gap-2 z-[60]';
        pill.innerHTML = '<span>🛡️ מצב חמ״ל / חירום פעיל — ממשק מבצעי נקי (רכיבי פנאי מוסתרים)</span>';
        document.body.insertBefore(pill, document.body.firstChild);
      }
    } else if (pill) {
      pill.remove();
    }

    var btn = document.getElementById('v16OpsModeBtn');
    if (btn) {
      btn.classList.toggle('bg-rose-600', window.__operationalMode);
      btn.classList.toggle('text-white', window.__operationalMode);
      btn.classList.toggle('bg-slate-100', !window.__operationalMode);
      btn.classList.toggle('dark:bg-slate-800', !window.__operationalMode);
      btn.title = window.__operationalMode ? 'כבה מצב חמ״ל' : 'הפעל מצב חמ״ל / חירום לכלל המשתמשים';
    }
  };

  window.toggleOperationalMode = async function () {
    if (window.currentUserRole !== 'admin') return;
    var next = !window.__operationalMode;
    window.applyOperationalMode(next);
    var db = _db();
    if (db) {
      try {
        var payload = { operationalMode: next, lastUpdated: new Date().toISOString() };
        await Promise.all([
          db.collection('bureau_data').doc('state_187').set(payload, { merge: true }),
          db.collection('public_view').doc('state_187').set(payload, { merge: true })
        ]);
        _toast(next ? '🛡️ מצב חמ״ל הופעל לכלל המשתמשים!' : '✅ חזרה למצב שגרה רגיל', next ? 'warning' : 'success');
      } catch (err) {
        console.warn('Operational mode sync error:', err);
        _toast('שגיאה בסנכרון מצב חמ״ל לענן', 'error');
      }
    }
  };

  /* ==========================================================================
   * 8. SMART OFFLINE-FIRST FIELD MODE BANNER
   * ========================================================================== */
  function _updateOfflineBanner() {
    var existing = document.getElementById('v16OfflineFieldBanner');
    if (!navigator.onLine) {
      var lastUpd = '';
      try {
        var iso = localStorage.getItem('relashon_last_updated');
        if (iso) {
          var dt = new Date(iso);
          if (!isNaN(dt.getTime())) lastUpd = ' • עודכן לשעה ' + dt.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' });
        }
      } catch (e) {}
      if (!existing) {
        existing = document.createElement('div');
        existing.id = 'v16OfflineFieldBanner';
        existing.className = 'w-full bg-amber-600 text-white text-center text-xs font-black py-1.5 px-3 z-[65] flex items-center justify-center gap-2 shadow-sm';
        document.body.insertBefore(existing, document.body.firstChild);
      }
      existing.innerHTML = '<span>📡 מצב לא מקוון (שטח) — מציג אלפון ולו״ז שמורים במכשיר' + _esc(lastUpd) + '</span>';
    } else if (existing) {
      existing.remove();
    }
  }

  window.addEventListener('offline', _updateOfflineBanner);
  window.addEventListener('online', function () {
    _updateOfflineBanner();
    _toast('✅ החיבור לרשת חזר — מסנכרן נתונים...', 'success');
    if (window.currentUserRole === 'admin' && typeof pullDataFromCloud === 'function') {
      pullDataFromCloud(true);
    } else if (window.currentUserRole === 'viewer' && typeof syncViewerLiveFromAppsScript === 'function') {
      syncViewerLiveFromAppsScript(true);
    }
  });

  /* ==========================================================================
   * HEADER TOOLBAR INJECTION & LIFECYCLE HOOKS
   * ========================================================================== */
  function _injectHeaderControls() {
    var accessBtn = document.getElementById('adminAccessBtn');
    var parent = accessBtn && accessBtn.parentNode;
    if (!parent) return;

    // 1. Global Quick Search (Ctrl+K) button
    if (!document.getElementById('v16QuickSearchBtn')) {
      var qsBtn = document.createElement('button');
      qsBtn.id = 'v16QuickSearchBtn';
      qsBtn.type = 'button';
      qsBtn.onclick = window.openGlobalQuickSearch;
      qsBtn.className = 'btn-press px-2.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-indigo-100 dark:hover:bg-indigo-950/60 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition';
      qsBtn.title = 'חיפוש מהיר בכל המערכת (Ctrl+K)';
      qsBtn.innerHTML = '<span>🔍</span><span class="hidden xl:inline text-[11px] opacity-75">Ctrl+K</span>';
      parent.insertBefore(qsBtn, accessBtn);
    }

    // 2. Print Command Brief button
    if (!document.getElementById('v16PrintBriefBtn')) {
      var prBtn = document.createElement('button');
      prBtn.id = 'v16PrintBriefBtn';
      prBtn.type = 'button';
      prBtn.onclick = function () {
        var mode = (typeof activeCalView !== 'undefined' && activeCalView === 'week') ? 'week' : 'day';
        window.openPrintCommandBrief(mode);
      };
      prBtn.className = 'btn-press px-2.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-emerald-100 dark:hover:bg-emerald-950/60 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1 cursor-pointer transition';
      prBtn.title = 'הדפסת דף תדריך יומי / שבועי (PDF)';
      prBtn.innerHTML = '<span>🖨️</span><span class="hidden xl:inline text-[11px]">תדריך</span>';
      parent.insertBefore(prBtn, accessBtn);
    }

    // 3. Operational Mode button (Admin ONLY)
    if (!document.getElementById('v16OpsModeBtn')) {
      var opsBtn = document.createElement('button');
      opsBtn.id = 'v16OpsModeBtn';
      opsBtn.type = 'button';
      opsBtn.onclick = window.toggleOperationalMode;
      opsBtn.className = 'hidden btn-press px-2.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-rose-600 hover:text-white text-slate-700 dark:text-slate-200 text-xs font-black flex items-center gap-1 cursor-pointer transition';
      opsBtn.title = 'הפעל/כבה מצב חמ״ל / חירום לכלל המשתמשים';
      opsBtn.innerHTML = '<span>🛡️</span><span class="hidden xl:inline text-[11px]">חמ״ל</span>';
      parent.insertBefore(opsBtn, accessBtn);
    }
    var opsEl = document.getElementById('v16OpsModeBtn');
    if (opsEl) opsEl.classList.toggle('hidden', window.currentUserRole !== 'admin');
    _ensureCompactTabletNav();
  }

  function _syncCompactTabletNavActive(tab) {
    var bar = document.getElementById('v16CompactNavBar');
    if (!bar) return;
    var activeTab = tab || window.currentActiveTab || 'overview';
    Array.prototype.forEach.call(bar.querySelectorAll('[data-v16-tab]'), function (btn) {
      var isAct = btn.getAttribute('data-v16-tab') === activeTab;
      btn.classList.toggle('is-active', isAct);
      btn.setAttribute('aria-current', isAct ? 'page' : 'false');
    });
  }

  function _ensureCompactTabletNav() {
    var mainEl = document.querySelector('main');
    if (!mainEl) return;
    if (!document.getElementById('v16CompactNavBar')) {
      var nav = document.createElement('nav');
      nav.id = 'v16CompactNavBar';
      nav.setAttribute('aria-label', 'ניווט מהיר לטאבלט');
      nav.className = 'lg:hidden flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1';
      var items = [
        { id: 'overview', label: '🏠 ראשי' },
        { id: 'calendar', label: '📅 יומן' },
        { id: 'rsvp', label: '✅ אישורי הגעה' },
        { id: 'phonebook', label: '📖 אלפון' },
        { id: 'tasks', label: '☑️ משימות', adminOnly: true },
        { id: 'templates', label: '💬 תבניות', adminOnly: true }
      ];
      nav.innerHTML = items.map(function (it) {
        return '<button type="button" data-v16-tab="' + it.id + '"' +
          (it.adminOnly ? ' data-v16-admin-only="1"' : '') +
          ' onclick="switchTab(\'' + it.id + '\')" class="v16-compact-tab shrink-0 px-3 py-1.5 rounded-full text-xs font-extrabold transition cursor-pointer">' +
          it.label + '</button>';
      }).join('');
      mainEl.insertBefore(nav, mainEl.firstChild);
    }
    var isAdmin = window.currentUserRole === 'admin';
    var bar = document.getElementById('v16CompactNavBar');
    if (bar) {
      Array.prototype.forEach.call(bar.querySelectorAll('[data-v16-admin-only="1"]'), function (b) {
        b.classList.toggle('hidden', !isAdmin);
      });
    }
    _syncCompactTabletNavActive();
  }

  // Hook renderRsvpDashboard, renderRsvpMeetingsView & renderActiveCalendarView cleanly
  var _origRenderRsvp = window.renderRsvpDashboard;
  if (typeof _origRenderRsvp === 'function') {
    window.renderRsvpDashboard = function () {
      var res = _origRenderRsvp.apply(this, arguments);
      setTimeout(_injectViewerRsvpTrigger, 20);
      return res;
    };
  }
  var _origRenderRsvpMeetings = window.renderRsvpMeetingsView;
  if (typeof _origRenderRsvpMeetings === 'function') {
    window.renderRsvpMeetingsView = function () {
      var res = _origRenderRsvpMeetings.apply(this, arguments);
      setTimeout(_injectViewerRsvpTrigger, 20);
      return res;
    };
  }
  var _origSwitchTabV16 = window.switchTab;
  if (typeof _origSwitchTabV16 === 'function') {
    window.switchTab = function (tab) {
      var res = _origSwitchTabV16.apply(this, arguments);
      _syncCompactTabletNavActive(tab);
      return res;
    };
  }
  var _origRenderCal = window.renderActiveCalendarView;
  if (typeof _origRenderCal === 'function') {
    window.renderActiveCalendarView = function () {
      var res = _origRenderCal.apply(this, arguments);
      if (window.currentActiveTab === 'calendar') window.updateCalConflictBadge();
      return res;
    };
  }

  /* ==========================================================================
   * 6. DESKTOP CLOUD PUSH (FCM HTTP v1 PARITY WITH MOBILE)
   * ========================================================================== */
  var _FCM_VAPID_KEY = 'BCidUjVH1FYcbgNWykvLZtHilnCeLJnYDyZYEEqoDRCnsW3_wGkT2FsLwpYRZXzQnbx8oYofM2gfPbcplMHPUYY';
  var _desktopFcmBound = false;
  var _desktopFcmRegistered = false;

  function _getDesktopDeviceId() {
    try {
      var id = localStorage.getItem('relashon_device_id');
      if (!id) {
        id = 'd_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 10);
        localStorage.setItem('relashon_device_id', id);
      }
      return id;
    } catch (e) {
      return 'd_desktop';
    }
  }

  function _isTrustedAppsScriptUrl(u) {
    return typeof u === 'string' && /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{20,120}\/exec$/.test(u.trim());
  }

  function _getDesktopPushBackendUrl() {
    if (window.currentUserRole === 'admin') {
      try {
        var u1 = localStorage.getItem('relashon_cloud_url');
        if (_isTrustedAppsScriptUrl(u1)) return u1.trim();
      } catch (e) {}
      if (typeof DEFAULT_LIVE_SYNC_URL === 'string' && _isTrustedAppsScriptUrl(DEFAULT_LIVE_SYNC_URL)) return DEFAULT_LIVE_SYNC_URL.trim();
    }
    if (typeof _viewerSyncEndpointUrl === 'string' && _isTrustedAppsScriptUrl(_viewerSyncEndpointUrl)) return _viewerSyncEndpointUrl.trim();
    try {
      var u2 = localStorage.getItem('relashon_cloud_url');
      if (_isTrustedAppsScriptUrl(u2)) return u2.trim();
    } catch (e) {}
    return (typeof DEFAULT_LIVE_SYNC_URL === 'string' && _isTrustedAppsScriptUrl(DEFAULT_LIVE_SYNC_URL)) ? DEFAULT_LIVE_SYNC_URL.trim() : '';
  }

  window.relashonSendCloudPush = function (payload) {
    try {
      var url = _getDesktopPushBackendUrl();
      var u = _user();
      if (!_isTrustedAppsScriptUrl(url) || !u || typeof u.getIdToken !== 'function') return Promise.resolve({ status: 'skipped' });
      return u.getIdToken().then(function (idToken) {
        return fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify(Object.assign({ action: 'send_push', idToken: idToken }, payload || {}))
        }).then(function (r) { return r.json(); });
      }).catch(function () { return { status: 'error' }; });
    } catch (e) {
      return Promise.resolve({ status: 'error' });
    }
  };

  window.relashonRegisterDesktopFcm = function () {
    if (_desktopFcmRegistered) return Promise.resolve();
    try {
      var db = _db(), u = _user();
      if (!db || !u || !u.email) return Promise.resolve();
      if (!('Notification' in window) || Notification.permission !== 'granted') return Promise.resolve();
      if (!('serviceWorker' in navigator) || !window.firebase || typeof firebase.messaging !== 'function') return Promise.resolve();
      if (typeof firebase.messaging.isSupported === 'function' && !firebase.messaging.isSupported()) return Promise.resolve();
      _desktopFcmRegistered = true;
      return navigator.serviceWorker.register('./sw.js').then(function () {
        return navigator.serviceWorker.ready;
      }).then(function (reg) {
        var messaging = firebase.messaging();
        return messaging.getToken({ vapidKey: _FCM_VAPID_KEY, serviceWorkerRegistration: reg }).then(function (token) {
          if (!token || token.length < 20) return;
          var emailLow = u.email.toLowerCase().trim();
          var docId = emailLow + '__' + _getDesktopDeviceId();
          db.collection('push_tokens').doc(docId).set({
            token: token,
            email: emailLow,
            role: window.currentUserRole === 'admin' ? 'admin' : 'viewer',
            platform: 'desktop-web',
            updatedAt: firebase.firestore.FieldValue.serverTimestamp()
          }).catch(function () {});
          if (!_desktopFcmBound) {
            _desktopFcmBound = true;
            messaging.onMessage(function (payload) {
              var n = (payload && payload.notification) || (payload && payload.data) || {};
              var linkUrl = (payload && payload.data && payload.data.url) || (payload && payload.fcmOptions && payload.fcmOptions.link) || '';
              if (n.title && typeof window.showLiveAlertBanner === 'function') {
                window.showLiveAlertBanner('🔔', n.title, n.body || '', linkUrl ? 'פתח ←' : '', linkUrl ? function () { _applyDeepLinkParams(linkUrl); } : null);
              }
            });
          }
        });
      }).catch(function () { _desktopFcmRegistered = false; });
    } catch (e) {
      _desktopFcmRegistered = false;
      return Promise.resolve();
    }
  };

  window.relashonCleanupV16Listeners = function (removeToken) {
    if (_rsvpReqUnsub) { try { _rsvpReqUnsub(); } catch (e) {} _rsvpReqUnsub = null; }
    _knownRsvpReqIds = null;
    _liveRsvpRequests = [];
    _desktopFcmRegistered = false;
    if (removeToken) {
      try {
        var db = _db(), u = _user();
        if (db && u && u.email) {
          db.collection('push_tokens').doc(u.email.toLowerCase().trim() + '__' + _getDesktopDeviceId()).delete().catch(function () {});
        }
      } catch (e) {}
    }
  };

  /* ==========================================================================
   * 7. DESKTOP TARGETED RSVP PUSH MODAL (ADMIN -> ANY REGISTERED SITE USER)
   * ========================================================================== */
  window.openDesktopRsvpPushModal = function (eventId) {
    if (window.currentUserRole !== 'admin') return;
    var evs = typeof getBrigadeEvents === 'function' ? getBrigadeEvents() : [];
    var ev = evs.find(function (e) { return e && e.id === eventId; });
    if (!ev) { _toast('בחר דיון תחילה', 'warning'); return; }

    var host = _ensureModalHost();
    var modal = document.getElementById('v16RsvpPushModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'v16RsvpPushModal';
      modal.className = 'hidden fixed inset-0 z-[135] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.addEventListener('click', function (e) { if (e.target === modal) modal.classList.add('hidden'); });
      host.appendChild(modal);
    }

    var dateIso = _dateIsoIl(ev);
    var timeStr = ev.allDay ? 'כל היום' : (typeof formatIsoClockIl === 'function' ? formatIsoClockIl(ev.start) : '');
    var _calIdLow = String(window.__brigadeCalendarId || '').toLowerCase().trim();
    var rawAtts = Array.isArray(ev.attendees) ? ev.attendees.filter(function (a) {
      if (!a) return false;
      var em = String(a.email || '').toLowerCase().trim();
      return !(_calIdLow && em === _calIdLow) && !em.endsWith('@group.calendar.google.com');
    }) : [];
    var ovAll = {};
    try { ovAll = JSON.parse(localStorage.getItem('relashon_rsvp_overrides') || '{}'); } catch (e) {}
    var ovEv = ovAll[ev.id] || {};
    var accN = 0, decN = 0, pendN = 0;
    rawAtts.forEach(function (a) {
      var em = String(a.email || '').toLowerCase().trim();
      var ovHit = (em && ovAll[ev.id + '_' + em]) || ovEv[em];
      var st = (ovHit && ovHit.status) || a.responseStatus || a.status || 'needsAction';
      if (st === 'accepted') accN++;
      else if (st === 'declined' || st === 'tentative') decN++;
      else pendN++;
    });
    var pctN = rawAtts.length ? Math.round((accN / rawAtts.length) * 100) : 0;
    var pushPresets = {
      status: {
        title: ('📊 סטטוס הגעה: ' + (ev.summary || '')).slice(0, 115),
        body: ('✓ ' + accN + '/' + rawAtts.length + ' אישרו (' + pctN + '%) • ⏳ ' + pendN + ' ממתינים • ✗ ' + decN + ' דחו — לחץ לצפייה בסטטוס המלא 👆').slice(0, 230)
      },
      remind: {
        title: ('📋 נדרש אישור הגעה: ' + (ev.summary || '')).slice(0, 115),
        body: ('📅 ' + dateIso + (timeStr ? ' • ' + timeStr : '') + (ev.location ? ' • ' + ev.location : '') + ' — נא לאשר הגעה באתר רל״שון 187 🫡').slice(0, 230)
      }
    };
    var defTitle = pushPresets.status.title;
    var defBody = pushPresets.status.body;

    modal.innerHTML =
      '<div class="w-full max-w-xl rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-6 text-center shadow-2xl">' +
        '<div class="text-sm font-black text-slate-700 dark:text-slate-200">⏳ טוען רשימת משתמשים רשומים והתראות פעילות...</div>' +
      '</div>';
    modal.classList.remove('hidden');

    var db = _db(), me = _user();
    var myEmail = me && me.email ? me.email.toLowerCase().trim() : '';
    if (!db) {
      modal.classList.add('hidden');
      _toast('שירות הנתונים אינו זמין כרגע', 'error');
      return;
    }

    Promise.all([
      db.collection('push_tokens').get().catch(function () { return null; }),
      db.collection('access_requests').where('status', '==', 'approved').get().catch(function () { return null; }),
      db.collection('user_profiles').get().catch(function () { return null; })
    ]).then(function (results) {
      var tokSnap = results[0], accSnap = results[1], profSnap = results[2];
      var byEmail = {};
      function ensureUser(rawEm) {
        var em = String(rawEm || '').toLowerCase().trim();
        if (!em || em.indexOf('@') === -1) return null;
        if (!byEmail[em]) {
          var c = typeof findContactForAttendee === 'function' ? findContactForAttendee(em, '') : null;
          byEmail[em] = {
            email: em,
            name: (c ? ((c.firstName || '') + ' ' + (c.lastName || '')).trim() : '') || em.split('@')[0],
            role: (c && c.role) || (em === myEmail ? 'רל״ש (מנהל)' : ''),
            devices: 0,
            isAdmin: em === myEmail
          };
        }
        return byEmail[em];
      }
      if (myEmail) ensureUser(myEmail);
      if (accSnap) accSnap.forEach(function (d) {
        var x = d.data() || {};
        var u = ensureUser(x.email || d.id);
        if (u && x.displayName && u.name === u.email.split('@')[0]) u.name = x.displayName;
      });
      if (profSnap) profSnap.forEach(function (d) {
        var x = d.data() || {};
        var u = ensureUser(x.email || d.id);
        if (u && x.displayName && u.name === u.email.split('@')[0]) u.name = x.displayName;
      });
      if (tokSnap) tokSnap.forEach(function (d) {
        var x = d.data() || {};
        var u = ensureUser(x.email);
        if (u && x.token) u.devices++;
      });

      var regUsers = Object.keys(byEmail).map(function (k) { return byEmail[k]; }).sort(function (a, b) {
        if (b.devices !== a.devices) return b.devices - a.devices;
        return a.name.localeCompare(b.name, 'he');
      });

      // Match meeting attendees
      var attByEmail = {};
      var overrides = {};
      try { overrides = JSON.parse(localStorage.getItem('relashon_rsvp_overrides') || '{}'); } catch (e) {}
      var evOv = overrides[ev.id] || {};
      (ev.attendees || []).forEach(function (a) {
        var em = String(a.email || '').toLowerCase().trim();
        if (!em) return;
        var ovHit = overrides[ev.id + '_' + em] || evOv[em];
        var st = (ovHit && ovHit.status) || a.responseStatus || a.status || 'needsAction';
        attByEmail[em] = { status: st };
        var c = typeof findContactForAttendee === 'function' ? findContactForAttendee(em, a.displayName || '') : null;
        if (c) {
          if (c.email) attByEmail[c.email.toLowerCase().trim()] = { status: st };
          if (c.workEmail) attByEmail[c.workEmail.toLowerCase().trim()] = { status: st };
        }
      });

      var invited = [], others = [];
      var selected = {};
      regUsers.forEach(function (u) {
        var att = attByEmail[u.email] || null;
        var item = Object.assign({}, u, { att: att });
        if (att) {
          invited.push(item);
          if (item.devices > 0 && att.status === 'needsAction') selected[u.email] = true;
        } else {
          others.push(item);
        }
      });

      function stPill(att) {
        if (!att) return '';
        if (att.status === 'accepted') return '<span class="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">✓ אישר</span>';
        if (att.status === 'tentative') return '<span class="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">👤 נציג</span>';
        if (att.status === 'declined') return '<span class="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300">✗ דחה</span>';
        return '<span class="px-2 py-0.5 rounded-full text-[10px] font-black bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">⏳ ממתין</span>';
      }

      function buildRows(list, q) {
        var ql = (q || '').trim().toLowerCase();
        return list.filter(function (u) {
          return !ql || (u.name + ' ' + u.role + ' ' + u.email).toLowerCase().indexOf(ql) !== -1;
        }).map(function (u) {
          var checked = !!selected[u.email];
          return '<label class="flex items-start gap-2.5 p-2.5 rounded-2xl border ' + (checked ? 'border-indigo-500 bg-indigo-50/60 dark:bg-indigo-950/30' : 'border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-800/50') + ' cursor-pointer transition">' +
            '<input type="checkbox" class="v16-push-chk mt-1 w-4 h-4 accent-indigo-600" value="' + _esc(u.email) + '"' + (checked ? ' checked' : '') + '>' +
            '<div class="flex-1 min-w-0">' +
              '<div class="flex items-center justify-between gap-2">' +
                '<span class="font-black text-xs text-slate-900 dark:text-white truncate">' + _esc(u.name) + (u.role ? ' <span class="font-semibold text-slate-500 dark:text-slate-400">(' + _esc(u.role) + ')</span>' : '') + '</span>' +
                (u.devices > 0
                  ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 shrink-0">🔔 פעיל (' + u.devices + ')</span>'
                  : '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200/80 text-slate-600 dark:bg-slate-700 dark:text-slate-300 shrink-0">⚪ ללא התראות</span>') +
              '</div>' +
              '<div class="flex items-center gap-2 flex-wrap mt-1">' +
                stPill(u.att) +
                '<span class="text-[11px] font-mono text-slate-500 dark:text-slate-400" dir="ltr">' + _esc(u.email) + '</span>' +
              '</div>' +
            '</div>' +
          '</label>';
        }).join('');
      }

      modal.innerHTML =
        '<div class="w-full max-w-xl max-h-[88vh] flex flex-col rounded-3xl bg-white dark:bg-slate-900 border border-indigo-300/70 dark:border-indigo-700/60 shadow-2xl overflow-hidden text-right">' +
          '<div class="px-5 py-4 bg-gradient-to-l from-indigo-600 to-blue-600 text-white flex items-center justify-between">' +
            '<div class="min-w-0">' +
              '<h3 class="font-display font-black text-base truncate">🔔 שליחת התראת אישור הגעה לטלפון</h3>' +
              '<p class="text-xs text-indigo-100 truncate">' + _esc(ev.summary || '') + ' • ' + _esc(dateIso) + '</p>' +
            '</div>' +
            '<button type="button" id="v16PushCloseX" class="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center font-black cursor-pointer">✕</button>' +
          '</div>' +
          '<div class="p-4 space-y-3 overflow-y-auto flex-1">' +
            '<div class="grid grid-cols-2 gap-1.5">' +
              '<button type="button" id="v16PushPresetStatus" class="py-2 px-3 rounded-xl bg-indigo-600 text-white text-xs font-black cursor-pointer transition">📊 שלח סטטוס הגעה</button>' +
              '<button type="button" id="v16PushPresetRemind" class="py-2 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer transition">⏰ תזכורת לאישור</button>' +
            '</div>' +
            '<div class="grid grid-cols-1 gap-2">' +
              '<div><label class="block text-[11px] font-black text-slate-600 dark:text-slate-300 mb-1">כותרת ההתראה</label><input id="v16PushTitle" maxlength="120" value="' + _esc(defTitle) + '" class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white"></div>' +
              '<div><label class="block text-[11px] font-black text-slate-600 dark:text-slate-300 mb-1">תוכן ההודעה (לחיצה תפתח ישירות את עמוד אישורי ההגעה של הזימון)</label><textarea id="v16PushBody" rows="2" maxlength="240" class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white">' + _esc(defBody) + '</textarea></div>' +
            '</div>' +
            '<input id="v16PushSearch" type="search" placeholder="🔍 חפש משתמש רשום לפי שם, תפקיד או מייל..." class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white">' +
            '<div class="flex items-center gap-1.5 flex-wrap">' +
              '<button type="button" id="v16PushPickPend" class="px-2.5 py-1 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 text-[11px] font-black cursor-pointer">⏳ ממתינים עם התראות</button>' +
              '<button type="button" id="v16PushPickAll" class="px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 text-[11px] font-black cursor-pointer">🔔 כל מי שהפעיל התראות</button>' +
              '<button type="button" id="v16PushPickNone" class="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[11px] font-bold cursor-pointer">✕ נקה</button>' +
            '</div>' +
            '<div id="v16PushMsg" class="hidden p-2.5 rounded-xl text-xs font-bold bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 border border-amber-300/60"></div>' +
            '<div id="v16PushListHost" class="space-y-3"></div>' +
          '</div>' +
          '<div class="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 flex items-center justify-between gap-2">' +
            '<button type="button" id="v16PushCancel" class="px-4 py-2.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer">ביטול</button>' +
            '<button type="button" id="v16PushSend" class="flex-1 py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-black shadow-md cursor-pointer transition">🔔 שלח התראה לטלפון</button>' +
          '</div>' +
        '</div>';

      var listHost = document.getElementById('v16PushListHost');
      var sendBtn = document.getElementById('v16PushSend');
      var searchInp = document.getElementById('v16PushSearch');
      var msgBox = document.getElementById('v16PushMsg');

      function updateBtn() {
        var keys = Object.keys(selected).filter(function (k) { return selected[k]; });
        var act = keys.filter(function (k) { return byEmail[k] && byEmail[k].devices > 0; }).length;
        sendBtn.disabled = keys.length === 0;
        sendBtn.textContent = '🔔 שלח התראה לטלפון (' + keys.length + (act !== keys.length ? ' • ' + act + ' פעילים' : '') + ')';
      }

      function renderLists() {
        var q = searchInp.value || '';
        var invH = buildRows(invited, q);
        var othH = buildRows(others, q);
        listHost.innerHTML =
          (invH ? '<div class="space-y-1.5"><div class="text-[11px] font-black text-indigo-700 dark:text-indigo-300">📋 מוזמנים לדיון זה שרשומים לאתר</div>' + invH + '</div>' : '') +
          (othH ? '<div class="space-y-1.5"><div class="text-[11px] font-black text-slate-600 dark:text-slate-300">👥 שאר המשתמשים הרשומים לאתר</div>' + othH + '</div>' : '') +
          (!invH && !othH ? '<div class="text-center py-6 text-xs text-slate-500">לא נמצאו משתמשים רשומים תואמים</div>' : '');
        listHost.querySelectorAll('.v16-push-chk').forEach(function (chk) {
          chk.addEventListener('change', function () {
            if (chk.checked) selected[chk.value] = true;
            else delete selected[chk.value];
            updateBtn();
          });
        });
        updateBtn();
      }

      document.getElementById('v16PushCloseX').onclick = function () { modal.classList.add('hidden'); };
      document.getElementById('v16PushCancel').onclick = function () { modal.classList.add('hidden'); };
      var pStBtn = document.getElementById('v16PushPresetStatus');
      var pRmBtn = document.getElementById('v16PushPresetRemind');
      function setPreset(key) {
        var tEl = document.getElementById('v16PushTitle'), bEl = document.getElementById('v16PushBody');
        if (tEl) tEl.value = pushPresets[key].title;
        if (bEl) bEl.value = pushPresets[key].body;
        var actCls = 'py-2 px-3 rounded-xl bg-indigo-600 text-white text-xs font-black cursor-pointer transition';
        var offCls = 'py-2 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer transition';
        if (pStBtn) pStBtn.className = key === 'status' ? actCls : offCls;
        if (pRmBtn) pRmBtn.className = key === 'remind' ? actCls : offCls;
      }
      if (pStBtn) pStBtn.onclick = function () { setPreset('status'); };
      if (pRmBtn) pRmBtn.onclick = function () { setPreset('remind'); };
      searchInp.addEventListener('input', renderLists);
      document.getElementById('v16PushPickPend').onclick = function () {
        selected = {};
        invited.forEach(function (u) { if (u.devices > 0 && u.att && u.att.status === 'needsAction') selected[u.email] = true; });
        renderLists();
      };
      document.getElementById('v16PushPickAll').onclick = function () {
        selected = {};
        regUsers.forEach(function (u) { if (u.devices > 0 && !u.isAdmin) selected[u.email] = true; });
        if (!Object.keys(selected).length) regUsers.forEach(function (u) { if (u.devices > 0) selected[u.email] = true; });
        renderLists();
      };
      document.getElementById('v16PushPickNone').onclick = function () { selected = {}; renderLists(); };

      sendBtn.onclick = function () {
        var emails = Object.keys(selected).filter(function (k) { return selected[k]; });
        if (!emails.length) return;
        var ttl = (document.getElementById('v16PushTitle').value || '').trim();
        var bd = (document.getElementById('v16PushBody').value || '').trim();
        if (!ttl) { _toast('נא להזין כותרת', 'warning'); return; }
        sendBtn.disabled = true;
        sendBtn.textContent = '⏳ שולח התראות...';
        msgBox.classList.add('hidden');

        window.relashonSendCloudPush({
          target: 'emails',
          emails: emails,
          title: ttl,
          body: bd,
          url: 'https://achiyasasson.github.io/relashon-1871/?tab=rsvp&ev=' + encodeURIComponent(ev.id),
          tag: 'rsvp-nudge-' + String(ev.id || '').slice(0, 20) + '-' + Date.now()
        }).then(function (res) {
          if (res && res.status === 'success' && res.sent > 0) {
            modal.classList.add('hidden');
            _toast('✅ התראת אישור הגעה נשלחה ל-' + res.sent + ' מכשיר/ים! 🔔', 'success');
          } else {
            updateBtn();
            msgBox.textContent = (res && res.status === 'success' && res.totalMatched === 0)
              ? '⚠️ לאף אחד מהמשתמשים שנבחרו אין כרגע התראות Push מופעלות בטלפון.'
              : ('✕ ' + ((res && res.error) || 'לא ניתן לשלוח — ודא ששרת ה-Push הוגדר'));
            msgBox.classList.remove('hidden');
          }
        });
      };

      renderLists();
    });
  };

  var _lastDeepLinkKey = '';
  function _applyDeepLinkParams(rawUrl) {
    try {
      var u = new URL(rawUrl || location.href, location.href);
      var tab = u.searchParams.get('tab');
      var evId = u.searchParams.get('ev');
      if (!tab && !evId) return;
      var key = (tab || '') + '|' + (evId || '');
      if (!rawUrl && key === _lastDeepLinkKey) return;
      _lastDeepLinkKey = key;
      if (evId && typeof selectedRsvpEventId !== 'undefined') selectedRsvpEventId = evId;
      if (tab === 'rsvp' && typeof switchTab === 'function') {
        switchTab('rsvp');
        if (evId) {
          setTimeout(function () {
            if (typeof selectRsvpMeeting === 'function') selectRsvpMeeting(evId);
            else if (typeof navigateToRsvpEvent === 'function') navigateToRsvpEvent(evId);
          }, 180);
        }
      }
    } catch (e) {}
  }

  document.addEventListener('keydown', function (ev) {
    if (ev.key !== 'Escape') return;
    var decModal = document.getElementById('rsvpDeclineReasonModal');
    if (decModal && !decModal.classList.contains('hidden') && typeof window.closeRsvpDeclineReasonModal === 'function') {
      window.closeRsvpDeclineReasonModal();
    }
    var reqModal = document.getElementById('rsvpChangeRequestModal');
    if (reqModal && !reqModal.classList.contains('hidden') && typeof window.closeRsvpChangeRequestModal === 'function') {
      window.closeRsvpChangeRequestModal();
    }
    ['v16RsvpPushModal', 'v16ConflictsModal', 'v16ReqAdminModal', 'globalQuickSearchModal'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el && !el.classList.contains('hidden')) el.classList.add('hidden');
    });
  });

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', function (ev) {
      var d = ev && ev.data;
      if (d && d.type === 'RELASHON_NAVIGATE' && d.url) _applyDeepLinkParams(d.url);
    });
  }

  /* ==========================================================================
   * 8. SUPER-ADMIN MODE TOGGLE & DELEGATED ADMIN REQUESTS / INSTANT REVOCATION
   * ========================================================================== */
  var _ownAccessUnsub = null;
  var _superAccessUnsub = null;
  var _superAccessList = [];
  var _myAdminReqStatus = '';

  function _isSuperAdmin() {
    return window.__isRelashonSuperAdmin === true;
  }

  function _syncDesktopRoleControls() {
    var badge = document.getElementById('viewerModeHeaderBadge');
    var accessBtn = document.getElementById('adminAccessBtn');
    var parent = (accessBtn && accessBtn.parentElement) || (badge && badge.parentElement);
    if (!parent) return;

    var isSuper = _isSuperAdmin();
    var role = window.currentUserRole;

    // Only Super-Admin can see the Access Control button
    if (accessBtn) accessBtn.classList.toggle('hidden', !(isSuper && role === 'admin'));

    // 1. Super-Admin Mode Toggle Button (Admin <-> Viewer)
    var togBtn = document.getElementById('v16SuperModeToggleBtn');
    if (isSuper) {
      if (!togBtn) {
        togBtn = document.createElement('button');
        togBtn.id = 'v16SuperModeToggleBtn';
        togBtn.type = 'button';
        togBtn.onclick = function () { window.toggleDesktopSuperAdminMode(); };
        parent.insertBefore(togBtn, badge || accessBtn);
      }
      if (role === 'admin') {
        togBtn.className = 'btn-press px-2.5 py-1.5 rounded-xl bg-sky-100 dark:bg-sky-950/70 hover:bg-sky-600 hover:text-white text-sky-800 dark:text-sky-200 border border-sky-300/70 dark:border-sky-800 text-xs font-black flex items-center gap-1 cursor-pointer transition shrink-0';
        togBtn.title = 'עבור למצב צפייה (תצוגת צופה)';
        togBtn.innerHTML = '<span>👁️</span><span class="hidden sm:inline">מצב צפייה</span>';
      } else {
        togBtn.className = 'btn-press px-3 py-1.5 rounded-xl bg-gradient-to-l from-amber-500 to-indigo-600 hover:opacity-95 text-white text-xs font-black flex items-center gap-1 shadow-md cursor-pointer transition shrink-0';
        togBtn.title = 'חזור למצב ניהול מלא';
        togBtn.innerHTML = '<span>👑</span><span>חזור לניהול</span>';
      }
      togBtn.style.setProperty('display', 'inline-flex', 'important');
    } else if (togBtn) {
      togBtn.remove();
    }

    // 2. Approved Viewer: "בקש מצב ניהול" button
    var reqBtn = document.getElementById('v16RequestAdminBtn');
    if (!isSuper && role === 'viewer') {
      if (!reqBtn) {
        reqBtn = document.createElement('button');
        reqBtn.id = 'v16RequestAdminBtn';
        reqBtn.type = 'button';
        reqBtn.onclick = function () { window.openDesktopRequestAdminModal(); };
        parent.insertBefore(reqBtn, badge || parent.firstChild);
      }
      var isPend = _myAdminReqStatus === 'pending';
      reqBtn.className = isPend
        ? 'btn-press px-2.5 py-1.5 rounded-xl bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-200 border border-amber-300/70 dark:border-amber-700 text-xs font-black flex items-center gap-1 cursor-pointer shrink-0'
        : 'btn-press px-2.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-black flex items-center gap-1 shadow-sm cursor-pointer transition shrink-0';
      reqBtn.innerHTML = isPend ? '<span>⏳</span><span class="hidden sm:inline">ממתין לניהול</span>' : '<span>👑</span><span class="hidden sm:inline">בקש מצב ניהול</span>';
      reqBtn.style.setProperty('display', 'inline-flex', 'important');
    } else if (reqBtn) {
      reqBtn.remove();
    }

    // 3. Delegated Admin active badge
    var delBadge = document.getElementById('v16DelegatedAdminBadge');
    if (!isSuper && role === 'admin') {
      if (!delBadge) {
        delBadge = document.createElement('span');
        delBadge.id = 'v16DelegatedAdminBadge';
        delBadge.className = 'px-2.5 py-1.5 rounded-xl bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-200 border border-amber-400/70 text-xs font-black inline-flex items-center gap-1 shrink-0';
        delBadge.innerHTML = '<span>👑</span><span>מצב ניהול זמני</span>';
        parent.insertBefore(delBadge, badge || parent.firstChild);
      }
    } else if (delBadge) {
      delBadge.remove();
    }
  }

  function _applyDesktopRoleSwitch(nextRole, silentToast) {
    window.currentUserRole = nextRole;
    document.body.classList.toggle('viewer-mode', nextRole !== 'admin');
    try { localStorage.setItem('relashon_verified_role', nextRole); } catch (e) {}

    if (nextRole === 'admin') {
      if (typeof startFirestoreRealtimeListener === 'function') startFirestoreRealtimeListener();
      _startAdminRsvpRequestsListener();
      if (_isSuperAdmin() && typeof startAdminAccessRequestsListener === 'function') startAdminAccessRequestsListener();
    } else {
      if (_rsvpReqUnsub) { try { _rsvpReqUnsub(); } catch (e) {} _rsvpReqUnsub = null; }
      if (typeof accessRequestsUnsubscribe === 'function') { try { accessRequestsUnsubscribe(); } catch (e) {} }
      ['v16AdminRsvpReqPanel', 'v16AdminPushRsvpBar'].forEach(function (id) {
        var el = document.getElementById(id);
        if (el) el.remove();
      });
      if (!_isSuperAdmin()) {
        try { localStorage.removeItem('relashon_tasks'); } catch (e) {}
      }
      if ((window.currentActiveTab === 'tasks' || window.currentActiveTab === 'templates') && typeof switchTab === 'function') {
        switchTab('overview');
      }
      if (typeof startViewerRealtimeListener === 'function') startViewerRealtimeListener();
    }

    // Keep user_profiles role aligned with active permission so Firestore profile updates never hit stale role
    try {
      var db = _db(), u = _user();
      if (db && u && u.email) {
        db.collection('user_profiles').doc(u.email.toLowerCase().trim()).set({
          role: nextRole === 'admin' ? 'admin' : 'viewer',
          lastSeen: firebase.firestore.FieldValue.serverTimestamp()
        }, { merge: true }).catch(function () {});
      }
    } catch (e) {}

    _injectHeaderControls();
    _syncDesktopRoleControls();
    if (typeof window.renderViewerOpenSchedules === 'function') window.renderViewerOpenSchedules();
    setTimeout(_injectViewerRsvpTrigger, 120);
    if (silentToast) _toast(silentToast, 'info');
  }

  window.toggleDesktopSuperAdminMode = function () {
    if (!_isSuperAdmin()) return;
    var nextRole = window.currentUserRole === 'admin' ? 'viewer' : 'admin';
    _applyDesktopRoleSwitch(nextRole, nextRole === 'viewer' ? '👁️ עברת למצב צפייה (תצוגת צופה)' : '👑 חזרת למצב ניהול מלא');
  };

  window.openDesktopRequestAdminModal = function () {
    if (_isSuperAdmin() || window.currentUserRole === 'admin') return;
    var host = _ensureModalHost();
    var modal = document.getElementById('v16ReqAdminModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'v16ReqAdminModal';
      modal.className = 'hidden fixed inset-0 z-[135] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.addEventListener('click', function (e) { if (e.target === modal) modal.classList.add('hidden'); });
      host.appendChild(modal);
    }
    modal.innerHTML =
      '<div class="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border border-amber-300/70 dark:border-amber-700/60 shadow-2xl overflow-hidden text-right">' +
        '<div class="px-5 py-4 bg-gradient-to-l from-amber-500 to-indigo-600 text-white flex items-center justify-between">' +
          '<div><h3 class="font-display font-black text-base">👑 בקשה לכניסה למצב ניהול</h3><p class="text-xs text-amber-100">הבקשה תישלח בהתראה למנהל הראשי לאישור</p></div>' +
          '<button type="button" id="v16ReqAdmX" class="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 font-black cursor-pointer">✕</button>' +
        '</div>' +
        '<div class="p-5 space-y-4">' +
          (_myAdminReqStatus === 'pending' ? '<div class="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300/60 text-xs font-bold text-amber-800 dark:text-amber-200">⏳ בקשתך כבר ממתינה לאישור המנהל הראשי.</div>' : '') +
          '<div><label class="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">סיבה / הערה למנהל הראשי (אופציונלי):</label>' +
          '<textarea id="v16ReqAdmReason" rows="3" maxlength="300" placeholder="לדוגמה: מחליף רל״ש לעדכון לו״ז ואישורי הגעה..." class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"></textarea></div>' +
          '<div class="flex items-center justify-end gap-2">' +
            '<button type="button" id="v16ReqAdmCancel" class="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-bold cursor-pointer">ביטול</button>' +
            '<button type="button" id="v16ReqAdmSubmit" class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black shadow-sm cursor-pointer">👑 שלח בקשה למנהל הראשי</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    modal.classList.remove('hidden');
    document.getElementById('v16ReqAdmX').onclick = function () { modal.classList.add('hidden'); };
    document.getElementById('v16ReqAdmCancel').onclick = function () { modal.classList.add('hidden'); };
    document.getElementById('v16ReqAdmSubmit').onclick = function () {
      var db = _db(), u = _user();
      if (!db || !u || !u.email) return;
      var em = u.email.toLowerCase().trim();
      var reason = ((document.getElementById('v16ReqAdmReason') || {}).value || '').trim().slice(0, 300);
      var btn = document.getElementById('v16ReqAdmSubmit');
      if (btn) btn.disabled = true;
      db.collection('access_requests').doc(em).update({
        adminRequestStatus: 'pending',
        adminRequestReason: reason,
        adminRequestedAt: new Date().toISOString()
      }).then(function () {
        _myAdminReqStatus = 'pending';
        modal.classList.add('hidden');
        _syncDesktopRoleControls();
        _toast('👑 בקשתך למצב ניהול נשלחה למנהל הראשי!', 'success');
        if (typeof window.relashonSendCloudPush === 'function') {
          window.relashonSendCloudPush({
            target: 'admin',
            title: '👑 בקשה לכניסה למצב ניהול',
            body: (u.displayName || em) + (reason ? ': ' + reason.slice(0, 140) : ' מבקש הרשאת מצב ניהול'),
            tag: 'admin-req-' + Date.now()
          });
        }
      }).catch(function () {
        if (btn) btn.disabled = false;
        _toast('שגיאה בשליחת הבקשה — נסה שוב', 'error');
      });
    };
  };

  window.setDesktopDelegatedAdmin = function (targetEmail, grant) {
    if (!_isSuperAdmin() || !targetEmail) return;
    var db = _db();
    var em = String(targetEmail).toLowerCase().trim();
    db.collection('access_requests').doc(em).update({
      adminGranted: !!grant,
      adminRequestStatus: grant ? 'approved' : 'revoked',
      adminUpdatedAt: new Date().toISOString()
    }).then(function () {
      _toast(grant ? '👑 אושר מצב ניהול למשתמש!' : '⬇️ המשתמש הוצא ממצב ניהול!', 'success');
      if (typeof window.relashonSendCloudPush === 'function') {
        window.relashonSendCloudPush({
          target: 'emails',
          emails: [em],
          title: grant ? '👑 אושר לך מצב ניהול!' : '👁️ הוחזרת למצב צפייה',
          body: grant ? 'המנהל הראשי פתח לך גישה למצב ניהול ברל״שון 187.' : 'הרשאת מצב הניהול הסתיימה — המערכת חזרה למצב צפייה בלבד.',
          tag: 'admin-grant-' + Date.now()
        });
      }
    }).catch(function () { _toast('שגיאה בעדכון ההרשאה', 'error'); });
  };

  function _renderSuperAdminDelegatedPanel() {
    var modal = document.getElementById('accessControlModal');
    if (!modal || !_isSuperAdmin()) return;
    var inner = modal.querySelector('div.bg-white, div.dark\\:bg-slate-900') || modal.firstElementChild;
    if (!inner) return;
    var panel = document.getElementById('v16DelegatedAdminPanel');
    var adminReqs = _superAccessList.filter(function (r) { return r.status === 'approved' && r.adminRequestStatus === 'pending' && !r.adminGranted; });
    var activeAdmins = _superAccessList.filter(function (r) { return r.status === 'approved' && r.adminGranted === true; });
    var approvedViewers = _superAccessList.filter(function (r) { return r.status === 'approved' && !r.adminGranted; });

    if (!panel) {
      panel = document.createElement('div');
      panel.id = 'v16DelegatedAdminPanel';
      panel.className = 'p-3.5 rounded-2xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-300/70 dark:border-amber-700/60 space-y-2.5 overflow-y-auto max-h-56';
      var secondChild = inner.children[1];
      if (secondChild) inner.insertBefore(panel, secondChild);
      else inner.appendChild(panel);
    }

    var html = '<div class="text-xs font-black text-amber-900 dark:text-amber-200 flex items-center justify-between">' +
      '<span>👑 ניהול מצב ניהול זמני (מנהל ראשי בלבד)</span>' +
      '<span class="text-[10px] font-bold">' + activeAdmins.length + ' פעילים • ' + adminReqs.length + ' בקשות</span></div>';

    if (adminReqs.length) {
      html += '<div class="space-y-1.5">' + adminReqs.map(function (r) {
        return '<div class="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-amber-400/70 flex items-center justify-between gap-2">' +
          '<div class="min-w-0"><div class="text-xs font-black text-slate-900 dark:text-white truncate">🔔 ' + _esc(r.displayName || r.email) + '</div>' +
          '<div class="text-[11px] font-mono text-slate-500 truncate" dir="ltr">' + _esc(r.email) + '</div>' +
          (r.adminRequestReason ? '<div class="text-[11px] text-amber-800 dark:text-amber-300">💬 ' + _esc(r.adminRequestReason) + '</div>' : '') + '</div>' +
          '<div class="flex items-center gap-1 shrink-0">' +
            '<button type="button" onclick="setDesktopDelegatedAdmin(\'' + escAttrJs(r.email || r.id) + '\', true)" class="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black cursor-pointer">👑 אשר ניהול</button>' +
            '<button type="button" onclick="setDesktopDelegatedAdmin(\'' + escAttrJs(r.email || r.id) + '\', false)" class="px-2 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold cursor-pointer">✕</button>' +
          '</div></div>';
      }).join('') + '</div>';
    }

    if (activeAdmins.length) {
      html += '<div class="space-y-1.5"><div class="text-[11px] font-black text-indigo-800 dark:text-indigo-300">מנהלים זמניים פעילים כרגע:</div>' +
        activeAdmins.map(function (r) {
          return '<div class="p-2 rounded-xl bg-white dark:bg-slate-900 border border-indigo-300/70 flex items-center justify-between gap-2">' +
            '<div class="min-w-0 text-xs font-bold text-slate-900 dark:text-white truncate">👑 ' + _esc(r.displayName || r.email) + ' <span class="text-[10px] font-mono text-slate-500" dir="ltr">(' + _esc(r.email) + ')</span></div>' +
            '<button type="button" onclick="setDesktopDelegatedAdmin(\'' + escAttrJs(r.email || r.id) + '\', false)" class="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-black cursor-pointer shrink-0">⬇️ הוצא מניהול</button>' +
          '</div>';
        }).join('') + '</div>';
    }

    if (approvedViewers.length) {
      html += '<div class="flex items-center gap-1.5 flex-wrap pt-1"><span class="text-[10px] font-bold text-slate-600 dark:text-slate-400">העלאה מהירה למצב ניהול:</span>' +
        approvedViewers.slice(0, 12).map(function (r) {
          return '<button type="button" onclick="setDesktopDelegatedAdmin(\'' + escAttrJs(r.email || r.id) + '\', true)" class="px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:border-indigo-500 text-[10px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer">👑 ' + _esc(r.displayName || r.email.split('@')[0]) + '</button>';
        }).join('') + '</div>';
    }

    panel.innerHTML = html;
  }

  function _startDesktopAccessListeners() {
    var db = _db(), u = _user();
    if (!db || !u || !u.email) return;
    var myEm = u.email.toLowerCase().trim();

    if (_isSuperAdmin()) {
      if (!_superAccessUnsub) {
        var firstSup = true;
        _superAccessUnsub = db.collection('access_requests').onSnapshot(function (snap) {
          var arr = [];
          snap.forEach(function (d) { arr.push(Object.assign({ id: d.id }, d.data())); });
          var prevReqCnt = _superAccessList.filter(function (x) { return x.status === 'approved' && x.adminRequestStatus === 'pending' && !x.adminGranted; }).length;
          _superAccessList = arr;
          var nowReqCnt = arr.filter(function (x) { return x.status === 'approved' && x.adminRequestStatus === 'pending' && !x.adminGranted; }).length;
          if (!firstSup && nowReqCnt > prevReqCnt) {
            var newest = arr.find(function (x) { return x.status === 'approved' && x.adminRequestStatus === 'pending' && !x.adminGranted; });
            if (typeof window.showLiveAlertBanner === 'function') {
              window.showLiveAlertBanner('👑', 'בקשה למצב ניהול', (newest ? (newest.displayName || newest.email) : 'משתמש') + ' מבקש כניסה למצב ניהול', 'טפל ←', function () {
                if (typeof openAccessControlModal === 'function') openAccessControlModal();
              });
            }
          }
          firstSup = false;
          _renderSuperAdminDelegatedPanel();
        }, function () {});
      }
      // Hook openAccessControlModal once so the delegated panel always renders when modal opens
      if (typeof window.openAccessControlModal === 'function' && !window.__v16HookedAccessModal) {
        window.__v16HookedAccessModal = true;
        var origAcc = window.openAccessControlModal;
        window.openAccessControlModal = function () {
          var r = origAcc.apply(this, arguments);
          setTimeout(_renderSuperAdminDelegatedPanel, 40);
          return r;
        };
      }
    } else if (!_ownAccessUnsub) {
      _ownAccessUnsub = db.collection('access_requests').doc(myEm).onSnapshot(function (snap) {
        if (!snap.exists) {
          if (typeof window.relashonCleanupV16Listeners === 'function') window.relashonCleanupV16Listeners(true);
          if (typeof lockSystemNow === 'function') lockSystemNow(true);
          return;
        }
        var d = snap.data() || {};
        _myAdminReqStatus = d.adminRequestStatus || '';
        if (d.status !== 'approved') {
          if (typeof window.relashonCleanupV16Listeners === 'function') window.relashonCleanupV16Listeners(true);
          if (typeof lockSystemNow === 'function') lockSystemNow(true);
          return;
        }
        var granted = d.adminGranted === true;
        if (granted && window.currentUserRole !== 'admin') {
          _applyDesktopRoleSwitch('admin', '👑 הרל״ש אישר לך מצב ניהול!');
        } else if (!granted && window.currentUserRole === 'admin') {
          _applyDesktopRoleSwitch('viewer', '👁️ הוחזרת למצב צפייה בלבד');
        } else {
          _syncDesktopRoleControls();
        }
      }, function () {});
    }
  }

  var _origCleanupV16 = window.relashonCleanupV16Listeners;
  window.relashonCleanupV16Listeners = function (removeToken) {
    if (_ownAccessUnsub) { try { _ownAccessUnsub(); } catch (e) {} _ownAccessUnsub = null; }
    if (_superAccessUnsub) { try { _superAccessUnsub(); } catch (e) {} _superAccessUnsub = null; }
    _superAccessList = [];
    _myAdminReqStatus = '';
    if (typeof _origCleanupV16 === 'function') _origCleanupV16(removeToken);
  };

  // Bootstrap once DOM & Auth settle
  function _bootstrapV16() {
    _updateOfflineBanner();
    _injectHeaderControls();
    if (window.currentUserRole === 'admin') _startAdminRsvpRequestsListener();
    if (window.currentUserRole) {
      _syncDesktopRoleControls();
      _startDesktopAccessListeners();
      window.relashonRegisterDesktopFcm();
      _applyDeepLinkParams();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { setTimeout(_bootstrapV16, 250); });
  } else {
    setTimeout(_bootstrapV16, 250);
  }

  // Watch for auth/role becoming ready — clears cleanly for BOTH admin and viewer!
  var _roleCheck = setInterval(function () {
    if (window.currentUserRole) {
      _injectHeaderControls();
      _syncDesktopRoleControls();
      _startDesktopAccessListeners();
      if (window.currentUserRole === 'admin') _startAdminRsvpRequestsListener();
      window.relashonRegisterDesktopFcm();
      _applyDeepLinkParams();
      clearInterval(_roleCheck);
    }
  }, 1000);
})();
