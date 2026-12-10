/* ============================================================================
 * Relashon 187 — New Schedule / Invitation Workflow Pipeline (v18.9.0)
 * Shared state machine (Desktop + Mobile) + Desktop Kanban / Pipeline / Modal
 * & Bidirectional Live Interface with the RSVP ("אישורי הגעה") Tab.
 * ============================================================================ */
(function () {
  'use strict';

  var STAGES = {
    received:            { id: 'received',            num: 1, title: 'קבלת הזימון',                       shortTitle: 'קבלת זימון',     icon: '📥', color: 'indigo',  branch: 'main' },
    sent_for_approval:   { id: 'sent_for_approval',   num: 2, title: 'שליחה לעוזר ולמוזמנים הרלוונטיים',  shortTitle: 'שליחה לעוזר',    icon: '📤', color: 'sky',     branch: 'main' },
    approval_decision:   { id: 'approval_decision',   num: 3, title: 'בדיקת אישור (מסתדר / לא מסתדר)',   shortTitle: 'אישור / חלופה',  icon: '⚖️', color: 'amber',   branch: 'decision' },
    conflict_choice:     { id: 'conflict_choice',     num: 3, title: 'לא מסתדר — בחירת מסלול',           shortTitle: 'לא מסתדר',       icon: '🔀', color: 'rose',    branch: 'conflict' },
    reschedule_attempt:  { id: 'reschedule_attempt',  num: 3, title: 'ניסיון להעביר לזמן מתאים',         shortTitle: 'ניסיון הזזה',    icon: '🔄', color: 'amber',   branch: 'conflict' },
    cannot_move_consult: { id: 'cannot_move_consult', num: 3, title: 'אין אפשרות להזיז — פנייה לבכיר',   shortTitle: 'פנייה לבכיר',    icon: '📞', color: 'rose',    branch: 'conflict' },
    add_to_calendar:     { id: 'add_to_calendar',     num: 4, title: 'הכנסה ליומן החטיבתי',               shortTitle: 'הכנסה ליומן',    icon: '📅', color: 'violet',  branch: 'main' },
    send_invites:        { id: 'send_invites',        num: 5, title: 'שליחת זימון למוזמנים',              shortTitle: 'שליחה למוזמנים', icon: '✉️', color: 'blue',    branch: 'main' },
    rsvp_followup:       { id: 'rsvp_followup',       num: 6, title: 'בירור סטטוס הגעה של כלל המוזמנים', shortTitle: 'אישורי הגעה',    icon: '👥', color: 'teal',    branch: 'main' },
    done:                { id: 'done',                num: 7, title: 'הושלם — תואם והוכנס ליומן',        shortTitle: 'הושלם ✓',        icon: '✅', color: 'emerald', branch: 'done' },
    declined_closed:     { id: 'declined_closed',     num: 7, title: 'נסגר — עודכן שלא יכולים להגיע',    shortTitle: 'לא יכולים ✕',    icon: '🚫', color: 'slate',   branch: 'closed' }
  };

  var MAIN_STEP_IDS = [
    'received',
    'sent_for_approval',
    'approval_decision',
    'add_to_calendar',
    'send_invites',
    'rsvp_followup'
  ];

  var HE_DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];

  function _esc(s) {
    if (typeof escapeHtml === 'function') return escapeHtml(s);
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function _escAttrJs(s) {
    if (typeof escAttrJs === 'function') return escAttrJs(s);
    return _esc(String(s == null ? '' : s)
      .replace(/\\/g, '\\\\')
      .replace(/'/g, "\\'")
      .replace(/\r/g, '\\r')
      .replace(/\n/g, '\\n')
      .replace(/\u2028/g, '\\u2028')
      .replace(/\u2029/g, '\\u2029'));
  }

  function _norm(s) {
    return String(s == null ? '' : s).trim();
  }

  function _todayIso() {
    if (typeof getTodayIsoIl === 'function') return getTodayIsoIl();
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function formatDateHe(iso) {
    var s = _norm(iso);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return s || 'טרם נקבע';
    var parts = s.split('-').map(Number);
    var dt = new Date(parts[0], parts[1] - 1, parts[2]);
    var dayName = isNaN(dt.getTime()) ? '' : (' (יום ' + HE_DAYS[dt.getDay()] + ')');
    return String(parts[2]).padStart(2, '0') + '/' + String(parts[1]).padStart(2, '0') + '/' + parts[0] + dayName;
  }

  function formatDateShort(iso) {
    var s = _norm(iso);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return s || 'ללא תאריך';
    var p = s.split('-');
    return p[2] + '/' + p[1];
  }

  function formatTimeStamp(iso) {
    if (!iso) return '';
    try {
      var d = new Date(iso);
      if (isNaN(d.getTime())) return '';
      return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + ' ' +
        String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    } catch (e) {
      return '';
    }
  }

  function isScheduleTask(tk) {
    return !!(tk && (tk.kind === 'schedule_invite' || (tk.workflow && typeof tk.workflow === 'object' && tk.workflow.stage)));
  }

  function getStageMeta(stageId) {
    return STAGES[stageId] || STAGES.sent_for_approval;
  }

  function ensureWorkflow(tk) {
    if (!tk) return null;
    if (!tk.workflow || typeof tk.workflow !== 'object') {
      tk.workflow = {};
    }
    var wf = tk.workflow;
    if (!wf.stage || !STAGES[wf.stage]) wf.stage = tk.completed ? 'done' : 'sent_for_approval';
    if (!wf.round || wf.round < 1) wf.round = 1;
    if (typeof wf.source !== 'string') wf.source = '';
    if (typeof wf.targetOfficer !== 'string') wf.targetOfficer = tk.assignee || '';
    if (typeof wf.targetOfficerEmail !== 'string') wf.targetOfficerEmail = '';
    if (typeof wf.targetOfficerPhone !== 'string') wf.targetOfficerPhone = '';
    if (typeof wf.assistantName !== 'string') wf.assistantName = '';
    if (typeof wf.assistantPhone !== 'string') wf.assistantPhone = '';
    if (typeof wf.proposedDate !== 'string') wf.proposedDate = /^\d{4}-\d{2}-\d{2}$/.test(tk.dueDate || '') ? tk.dueDate : '';
    if (typeof wf.proposedStartTime !== 'string') wf.proposedStartTime = '10:00';
    if (typeof wf.proposedEndTime !== 'string') wf.proposedEndTime = '11:00';
    if (typeof wf.location !== 'string') wf.location = '';
    if (typeof wf.externalParticipants !== 'string') wf.externalParticipants = '';
    if (typeof wf.agenda !== 'string') wf.agenda = '';
    if (!Array.isArray(wf.invitees)) wf.invitees = [];
    if (typeof wf.hasMoreInvitees !== 'boolean') wf.hasMoreInvitees = wf.invitees.length > 0;
    if (typeof wf.linkedEventId !== 'string') wf.linkedEventId = '';
    if (typeof wf.calendarAddedManual !== 'boolean') wf.calendarAddedManual = false;
    if (typeof wf.declineReason !== 'string') wf.declineReason = '';
    if (typeof wf.outcome !== 'string') wf.outcome = wf.stage === 'done' ? 'scheduled' : wf.stage === 'declined_closed' ? 'declined' : '';
    if (typeof wf.googleTaskId !== 'string') wf.googleTaskId = '';
    if (typeof wf.geminiUpdatedAt !== 'string') wf.geminiUpdatedAt = '';
    if (!Array.isArray(wf.history)) wf.history = [];
    tk.kind = 'schedule_invite';
    return wf;
  }

  function computeProgress(wf) {
    var st = wf && wf.stage ? wf.stage : 'sent_for_approval';
    if (st === 'done' || st === 'declined_closed') return 100;
    var map = {
      received: 14,
      sent_for_approval: 28,
      approval_decision: 42,
      conflict_choice: 42,
      reschedule_attempt: 50,
      cannot_move_consult: 50,
      add_to_calendar: 64,
      send_invites: 80,
      rsvp_followup: 92
    };
    return map[st] || 25;
  }

  function _snapshotWf(tk) {
    var wf = ensureWorkflow(tk);
    return {
      stage: wf.stage,
      round: wf.round,
      targetOfficer: wf.targetOfficer,
      targetOfficerEmail: wf.targetOfficerEmail,
      targetOfficerPhone: wf.targetOfficerPhone,
      assistantName: wf.assistantName,
      assistantPhone: wf.assistantPhone,
      proposedDate: wf.proposedDate,
      proposedStartTime: wf.proposedStartTime,
      proposedEndTime: wf.proposedEndTime,
      location: wf.location,
      linkedEventId: wf.linkedEventId,
      calendarAddedManual: wf.calendarAddedManual,
      hasMoreInvitees: wf.hasMoreInvitees,
      declineReason: wf.declineReason,
      outcome: wf.outcome,
      completed: !!tk.completed,
      dueDate: tk.dueDate || '',
      assignee: tk.assignee || ''
    };
  }

  function createScheduleTask(fields) {
    var f = fields || {};
    var nowIso = new Date().toISOString();
    var pDate = _norm(f.proposedDate);
    var startT = _norm(f.proposedStartTime) || '10:00';
    var endT = _norm(f.proposedEndTime) || '11:00';
    var officer = _norm(f.targetOfficer) || 'מח״ט';
    var invitees = Array.isArray(f.invitees) ? f.invitees : [];

    var tk = {
      id: Date.now() + Math.floor(Math.random() * 1000),
      kind: 'schedule_invite',
      title: _norm(f.title) || 'זימון חדש',
      assignee: _norm(f.assignee) || 'רל״ש',
      priority: f.priority || 'high',
      dueDate: pDate || '',
      notes: _norm(f.notes),
      completed: false,
      createdAt: nowIso,
      workflow: {
        stage: 'sent_for_approval',
        round: 1,
        source: _norm(f.source),
        targetOfficer: officer,
        targetOfficerEmail: _norm(f.targetOfficerEmail).toLowerCase(),
        targetOfficerPhone: _norm(f.targetOfficerPhone),
        assistantName: _norm(f.assistantName),
        assistantPhone: _norm(f.assistantPhone),
        proposedDate: pDate,
        proposedStartTime: startT,
        proposedEndTime: endT,
        location: _norm(f.location),
        externalParticipants: _norm(f.externalParticipants),
        agenda: _norm(f.agenda),
        invitees: invitees,
        hasMoreInvitees: invitees.length > 0,
        linkedEventId: _norm(f.linkedEventId),
        calendarAddedManual: false,
        declineReason: '',
        outcome: '',
        googleTaskId: _norm(f.googleTaskId),
        geminiUpdatedAt: _norm(f.geminiUpdatedAt),
        history: [
          {
            ts: nowIso,
            fromStage: 'received',
            toStage: 'sent_for_approval',
            label: '📥 הזימון נקלט (עבור ' + officer + ')',
            note: pDate ? ('מועד מוצע: ' + formatDateShort(pDate) + ' ' + startT) : '',
            snapshot: null
          }
        ]
      }
    };
    return tk;
  }

  function transitionStage(tk, toStage, opts) {
    if (!tk || !STAGES[toStage]) return false;
    var wf = ensureWorkflow(tk);
    var o = opts || {};
    var fromStage = wf.stage;
    var snap = _snapshotWf(tk);

    if (o.newDate !== undefined) {
      wf.proposedDate = _norm(o.newDate);
      if (wf.proposedDate) tk.dueDate = wf.proposedDate;
    }
    if (o.newStartTime !== undefined && _norm(o.newStartTime)) wf.proposedStartTime = _norm(o.newStartTime);
    if (o.newEndTime !== undefined && _norm(o.newEndTime)) wf.proposedEndTime = _norm(o.newEndTime);
    if (o.linkedEventId !== undefined) wf.linkedEventId = _norm(o.linkedEventId);
    if (o.calendarAddedManual !== undefined) wf.calendarAddedManual = !!o.calendarAddedManual;
    if (o.hasMoreInvitees !== undefined) wf.hasMoreInvitees = !!o.hasMoreInvitees;
    if (o.declineReason !== undefined) wf.declineReason = _norm(o.declineReason);

    if (o.delegateOfficer) {
      wf.round = (wf.round || 1) + 1;
      wf.targetOfficer = _norm(o.delegateOfficer);
      wf.targetOfficerEmail = _norm(o.delegateEmail).toLowerCase();
      wf.targetOfficerPhone = _norm(o.delegatePhone);
      wf.assistantName = _norm(o.delegateAssistant);
      wf.assistantPhone = _norm(o.delegateAssistantPhone);
    }

    wf.stage = toStage;
    if (toStage === 'done') {
      tk.completed = true;
      wf.outcome = 'scheduled';
    } else if (toStage === 'declined_closed') {
      tk.completed = true;
      wf.outcome = 'declined';
    } else {
      tk.completed = false;
      wf.outcome = '';
    }

    wf.history.push({
      ts: new Date().toISOString(),
      fromStage: fromStage,
      toStage: toStage,
      label: o.label || (STAGES[toStage].icon + ' ' + STAGES[toStage].title),
      note: _norm(o.note),
      snapshot: snap
    });
    if (wf.history.length > 40) wf.history = wf.history.slice(-40);
    return true;
  }

  function canUndo(tk) {
    if (!tk || !tk.workflow || !Array.isArray(tk.workflow.history)) return false;
    for (var i = tk.workflow.history.length - 1; i >= 0; i--) {
      if (tk.workflow.history[i] && tk.workflow.history[i].snapshot) return true;
    }
    return false;
  }

  function undoLastTransition(tk) {
    if (!canUndo(tk)) return false;
    var wf = ensureWorkflow(tk);
    var entry = wf.history.pop();
    while (entry && !entry.snapshot && wf.history.length > 0) {
      entry = wf.history.pop();
    }
    if (!entry || !entry.snapshot) return false;
    var snap = entry.snapshot;
    wf.stage = snap.stage || 'sent_for_approval';
    wf.round = snap.round || 1;
    wf.targetOfficer = snap.targetOfficer || '';
    wf.targetOfficerEmail = snap.targetOfficerEmail || '';
    wf.targetOfficerPhone = snap.targetOfficerPhone || '';
    wf.assistantName = snap.assistantName || '';
    wf.assistantPhone = snap.assistantPhone || '';
    wf.proposedDate = snap.proposedDate || '';
    wf.proposedStartTime = snap.proposedStartTime || '10:00';
    wf.proposedEndTime = snap.proposedEndTime || '11:00';
    wf.location = snap.location || '';
    wf.linkedEventId = snap.linkedEventId || '';
    wf.calendarAddedManual = !!snap.calendarAddedManual;
    wf.hasMoreInvitees = !!snap.hasMoreInvitees;
    wf.declineReason = snap.declineReason || '';
    wf.outcome = snap.outcome || '';
    tk.completed = !!snap.completed;
    tk.dueDate = snap.dueDate || '';
    tk.assignee = snap.assignee || tk.assignee;
    return true;
  }

  function findContactMatch(contacts, query) {
    var q = _norm(query).toLowerCase();
    if (!q || !Array.isArray(contacts)) return null;
    return contacts.find(function (c) {
      var full = ((c.firstName || '') + ' ' + (c.lastName || '')).trim().toLowerCase();
      var role = (c.role || '').trim().toLowerCase();
      return role === q || full === q || (c.email || '').trim().toLowerCase() === q;
    }) || contacts.find(function (c) {
      var full = ((c.firstName || '') + ' ' + (c.lastName || '')).trim().toLowerCase();
      var role = (c.role || '').trim().toLowerCase();
      return q.length >= 2 && (role.indexOf(q) !== -1 || full.indexOf(q) !== -1);
    }) || null;
  }

  function findLinkedEvent(tk, events) {
    if (!tk || !tk.workflow || !tk.workflow.linkedEventId || !Array.isArray(events)) return null;
    var id = tk.workflow.linkedEventId;
    return events.find(function (ev) { return ev && ev.id === id; }) || null;
  }

  function findTasksForEvent(tasksList, eventId) {
    if (!eventId || !Array.isArray(tasksList)) return [];
    return tasksList.filter(function (tk) {
      return isScheduleTask(tk) && tk.workflow && tk.workflow.linkedEventId === eventId;
    });
  }

  // Dynamic Brigade 187 Skill Rules (matched strictly by Phonebook role — ZERO hardcoded names/emails)
  function isKamsachitOfficer(wf, contacts) {
    if (!wf) return false;
    var off = _norm(wf.targetOfficer);
    if (/קמש["״']?חית/.test(off)) return true;
    var m = findContactMatch(contacts, off);
    return !!(m && /קמש["״']?חית/.test(String(m.role || '')));
  }

  function findKamsachitDeputy(contacts) {
    if (!Array.isArray(contacts)) return null;
    return contacts.find(function (c) {
      return /ע\.?\s*קמש["״']?ח/.test(String(c.role || ''));
    }) || null;
  }

  function isMagad72Officer(wf, contacts) {
    if (!wf) return false;
    var off = _norm(wf.targetOfficer);
    if (/מג["״']?ד\s*72/.test(off)) return true;
    var m = findContactMatch(contacts, off);
    return !!(m && /מג["״']?ד\s*72/.test(String(m.role || '')));
  }

  function findShalisha72(contacts) {
    if (!Array.isArray(contacts)) return null;
    return contacts.find(function (c) {
      return /שליש[הת]\s*72/.test(String(c.role || ''));
    }) || null;
  }

  // Strictly redacted read-only projection for Approved Viewers (public_view/state_187.openSchedules)
  function buildPublicOpenSchedules(tasksList) {
    if (!Array.isArray(tasksList)) return [];
    var closedRe = /(אישי|פרטי|סגור|רפואי|רופא|חסוי)/;
    var out = [];
    for (var i = 0; i < tasksList.length && out.length < 150; i++) {
      var tk = tasksList[i];
      if (!isScheduleTask(tk) || tk.completed) continue;
      var wf = ensureWorkflow(tk);
      if (wf.stage === 'done' || wf.stage === 'declined_closed') continue;
      var rawTitle = _norm(tk.title) || 'זימון בטיפול';
      var isClosed = closedRe.test(rawTitle);
      var lastHist = Array.isArray(wf.history) && wf.history.length ? wf.history[wf.history.length - 1] : null;
      out.push({
        id: String(tk.id || ''),
        title: isClosed ? 'לו״ז סגור בטיפול' : rawTitle.slice(0, 160),
        priority: String(tk.priority || 'normal').slice(0, 20),
        stage: String(wf.stage || 'sent_for_approval').slice(0, 40),
        round: Number(wf.round) > 1 ? Number(wf.round) : 1,
        targetOfficer: _norm(wf.targetOfficer).slice(0, 80),
        proposedDate: _norm(wf.proposedDate).slice(0, 20),
        proposedStartTime: _norm(wf.proposedStartTime).slice(0, 10),
        proposedEndTime: _norm(wf.proposedEndTime).slice(0, 10),
        location: isClosed ? '' : _norm(wf.location).slice(0, 120),
        source: isClosed ? '' : _norm(wf.source).slice(0, 80),
        linkedEventId: _norm(wf.linkedEventId).slice(0, 160),
        updatedAt: String((lastHist && lastHist.ts) || tk.createdAt || new Date().toISOString()).slice(0, 40)
      });
    }
    return out;
  }

  function buildWhatsAppMessage(kind, tk, extra) {
    var wf = ensureWorkflow(tk);
    var hoursStr = (wf.proposedStartTime || '10:00') + (wf.proposedEndTime ? ('–' + wf.proposedEndTime) : '');
    var dtLine = wf.proposedDate
      ? ('📅 תאריך: ' + formatDateHe(wf.proposedDate) + '\n⏰ שעה: ' + hoursStr)
      : ('📅 תאריך: טרם נקבע\n⏰ שעה: ' + hoursStr);
    var dtCompact = (wf.proposedDate ? formatDateHe(wf.proposedDate) : 'טרם נקבע') + ' בשעה ' + hoursStr + (wf.location ? (' | ' + wf.location) : '');
    var locLine = wf.location ? ('📍 מיקום/לינק: ' + wf.location) : '';
    var srcLine = wf.source ? ('📌 גורם מזמן: ' + wf.source) : '';
    var agendaText = wf.agenda || tk.notes || '';
    var lines = [];

    if (kind === 'check_availability') {
      // Exact Step A wording from brigade-external-schedule skill
      var greet = wf.assistantName ? ('היי ' + wf.assistantName + ',') : ('היי ' + (wf.targetOfficer || '') + ',');
      lines.push(greet);
      lines.push('התקבל זימון עבור ' + (wf.targetOfficer || 'הבכיר') + ' לגבי: ' + (tk.title || '') + '.');
      lines.push(dtLine);
      if (locLine) lines.push(locLine);
      if (wf.externalParticipants) lines.push('👥 משתתפים בולטים מקרב גורמי החוץ: ' + wf.externalParticipants);
      else if (wf.source) lines.push('👥 גורם מזמן / חוץ: ' + wf.source);
      lines.push('האם מאושר ומסתדר בלוז כדי שאאשר מולם?');
    } else if (kind === 'exec_post_schedule') {
      // Exact Step C wording (WITHOUT asking for attendance status!)
      lines.push('אהלן,');
      lines.push('שולח לך זימון ל' + (tk.title || ''));
      if (agendaText) lines.push(agendaText);
      lines.push('נקבע ל: ' + dtCompact);
    } else if (kind === 'shalisha72_post_schedule') {
      // Exact Step C special rule for מג"ד 72 -> שלישה 72
      var shFirst = (extra && extra.shalishaFirstName) ? (' ' + extra.shalishaFirstName) : '';
      lines.push('אהלן' + shFirst + ',');
      lines.push('שולח לך לעדכון זימון חיצוני עבור מג"ד 72 ל' + (tk.title || ''));
      if (agendaText) lines.push(agendaText);
      lines.push('נקבע ל: ' + dtCompact);
    } else if (kind === 'gemini_continue_prompt') {
      var stMeta = getStageMeta(wf.stage);
      lines.push('עדכון מאתר רל״שון 187 לזימון "' + (tk.title || '') + '":');
      lines.push('• בכיר: ' + (wf.targetOfficer || '—') + (wf.round > 1 ? (' (סבב ' + wf.round + ')') : ''));
      lines.push('• מועד: ' + dtCompact);
      if (agendaText) lines.push('• אג\'נדה: ' + agendaText);
      lines.push('• שלב נוכחי באתר: ' + stMeta.title + ' (' + wf.stage + ')');
      lines.push('תעדכן את המשימה ברשימת "לוז חדש" ב-Google Tasks ותפיק את הפלט הנדרש לשלב זה לפי הסקיל.');
    } else if (kind === 'reschedule') {
      lines.push('שלום 👋');
      lines.push('בהמשך לזימון *' + (tk.title || '') + '* (' + (wf.proposedDate ? formatDateShort(wf.proposedDate) + ' ' + wf.proposedStartTime : '') + ') עבור ' + (wf.targetOfficer || 'המפקד') + ':');
      lines.push('לצערנו המועד המקורי לא מסתדר בלו״ז.');
      if (extra && extra.newDate) {
        lines.push('האם ניתן להעביר למועד חלופי: *' + formatDateHe(extra.newDate) + ' בשעה ' + (extra.newStartTime || wf.proposedStartTime) + '*?');
      } else {
        lines.push('נשמח לבדוק אפשרות להזזה למועד חלופי מתאים.');
      }
      lines.push('— לשכת חטיבה 187');
    } else if (kind === 'consult_officer') {
      lines.push('שלום ' + (wf.targetOfficer || 'המפקד') + ' 👋');
      lines.push('לגבי הזימון: *' + (tk.title || '') + '*');
      lines.push(dtLine);
      if (srcLine) lines.push(srcLine);
      lines.push('');
      lines.push('המועד לא מסתדר בלו״ז ואין אפשרות להזיז אותו.');
      lines.push('איך תרצה שאפעל?');
      lines.push('1️⃣ לעדכן שלא נוכל להשתתף ולסגור');
      lines.push('2️⃣ להעביר את הזימון לקצין / נציג אחר (נא לציין למי)');
      lines.push('— לשכת 187');
    } else if (kind === 'decline_notice') {
      lines.push('שלום 👋');
      lines.push('בהמשך לזימון *' + (tk.title || '') + '* (' + (wf.proposedDate ? formatDateShort(wf.proposedDate) + ' ' + wf.proposedStartTime : '') + '):');
      lines.push('לצערנו ' + (wf.targetOfficer || 'נציג החטיבה') + ' לא יוכל להשתתף במועד זה' + (extra && extra.reason ? (' (' + extra.reason + ')') : '') + '.');
      lines.push('תודה על ההבנה — לשכת חטיבה 187');
    } else if (kind === 'invite_dispatch') {
      lines.push('שלום לכולם 👋');
      lines.push('להלן פרטי הזימון שאושר והוכנס ליומן החטיבתי:');
      lines.push('📋 *' + (tk.title || '') + '*');
      lines.push(dtLine);
      if (locLine) lines.push(locLine);
      if (wf.targetOfficer) lines.push('🎖️ מוביל / בכיר: ' + wf.targetOfficer);
      lines.push('');
      lines.push('נא לאשר הגעה ביומן או בהודעה חוזרת.');
      lines.push('— לשכת חטיבה 187 🫡');
    } else if (kind === 'rsvp_nudge') {
      lines.push('שלום 👋');
      lines.push('תזכורת קצרה לאישור הגעה לדיון:');
      lines.push('📋 *' + (tk.title || '') + '*');
      lines.push(dtLine);
      if (locLine) lines.push(locLine);
      if (extra && Array.isArray(extra.pendingNames) && extra.pendingNames.length) {
        lines.push('⏳ ממתינים לאישור: ' + extra.pendingNames.join(', '));
      }
      lines.push('');
      lines.push('נא לעדכן האם מגיעים / שולחים נציג.');
      lines.push('— לשכת חטיבה 187');
    }
    return lines.join('\n');
  }

  // Export shared engine immediately (works for both Desktop & Mobile)
  var API = {
    STAGES: STAGES,
    MAIN_STEP_IDS: MAIN_STEP_IDS,
    isScheduleTask: isScheduleTask,
    getStageMeta: getStageMeta,
    ensureWorkflow: ensureWorkflow,
    computeProgress: computeProgress,
    createScheduleTask: createScheduleTask,
    transitionStage: transitionStage,
    canUndo: canUndo,
    undoLastTransition: undoLastTransition,
    findContactMatch: findContactMatch,
    findLinkedEvent: findLinkedEvent,
    findTasksForEvent: findTasksForEvent,
    isKamsachitOfficer: isKamsachitOfficer,
    findKamsachitDeputy: findKamsachitDeputy,
    isMagad72Officer: isMagad72Officer,
    findShalisha72: findShalisha72,
    buildPublicOpenSchedules: buildPublicOpenSchedules,
    buildWhatsAppMessage: buildWhatsAppMessage,
    formatDateHe: formatDateHe,
    formatDateShort: formatDateShort,
    formatTimeStamp: formatTimeStamp
  };
  window.RelashonScheduleWF = API;

  /* ==========================================================================
   * DESKTOP UI INTEGRATION (Runs ONLY on Desktop index.html where renderTasks exists)
   * ========================================================================== */
  function _isDesktopApp() {
    return typeof window.renderTasks === 'function' && !window.RelashonMobile;
  }

  function _toast(msg, type) {
    if (typeof showToast === 'function') showToast(msg, type);
  }

  function _openWa(phone, text) {
    var clean = String(phone || '').replace(/[^0-9]/g, '');
    if (clean.indexOf('0') === 0) clean = '972' + clean.slice(1);
    var url = clean
      ? ('https://wa.me/' + clean + '?text=' + encodeURIComponent(text || ''))
      : ('https://wa.me/?text=' + encodeURIComponent(text || ''));
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  function _copyTxt(text, toastMsg) {
    if (typeof copyRawText === 'function') {
      copyRawText(text);
      if (toastMsg) _toast(toastMsg);
      return;
    }
    try {
      navigator.clipboard.writeText(text);
      _toast(toastMsg || 'הועתק ללוח!');
    } catch (e) {}
  }

  function _getTasksArr() {
    return typeof getTasks === 'function' ? getTasks() : (window.tasks || []);
  }

  function _getContactsArr() {
    return typeof getContacts === 'function' ? getContacts() : (window.contacts || []);
  }

  function _getEventsArr() {
    return typeof getBrigadeEvents === 'function' ? getBrigadeEvents() : [];
  }

  function _findTaskById(taskId) {
    var arr = _getTasksArr();
    return arr.find(function (t) { return t && String(t.id) === String(taskId); }) || null;
  }

  function _saveAndRefreshAll(changedTask) {
    var arr = _getTasksArr();
    if (typeof saveTasks === 'function') saveTasks(arr);
    if (typeof window.renderTasks === 'function') window.renderTasks();
    if (typeof updateDashboardStats === 'function') updateDashboardStats();
    if (typeof updateTaskTabStats === 'function') updateTaskTabStats();
    _injectRsvpLinkedBanner();
    if (changedTask && isScheduleTask(changedTask)) {
      _pushTaskToGeminiBg(changedTask);
    }
  }

  function _pushTaskToGeminiBg(tk) {
    if (window.currentUserRole === 'viewer' || !tk || !tk.workflow) return;
    var cloudUrl = typeof getCloudUrl === 'function' ? getCloudUrl() : '';
    if (!cloudUrl) return;
    fetch(cloudUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'push_schedule_task_to_gemini', task: tk })
    }).then(function (r) { return r.json(); }).then(function (res) {
      if (res && res.status === 'success' && res.googleTaskId) {
        var live = _findTaskById(tk.id);
        if (live && live.workflow && live.workflow.googleTaskId !== res.googleTaskId) {
          live.workflow.googleTaskId = res.googleTaskId;
          live.workflow.geminiUpdatedAt = res.geminiUpdatedAt || new Date().toISOString();
          if (typeof saveTasks === 'function') saveTasks(_getTasksArr());
        }
      }
    }).catch(function () {});
  }

  window.swSyncWithGeminiNow = function () {
    if (window.currentUserRole === 'viewer') return;
    var cloudUrl = typeof getCloudUrl === 'function' ? getCloudUrl() : '';
    if (!cloudUrl) { _toast('כתובת הענן (Apps Script) אינה מוגדרת', 'warning'); return; }
    var btn = document.getElementById('swBtnSyncGemini');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ מסנכרן עם ג׳מיני...'; }
    fetch(cloudUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'sync_gemini_tasks' })
    }).then(function (r) { return r.json(); }).then(function (res) {
      if (btn) { btn.disabled = false; btn.textContent = '✨ סנכרן עם ג׳מיני'; }
      if (!res) { _toast('לא התקבלה תשובה מסנכרון ג׳מיני', 'warning'); return; }
      if (res.status === 'needs_auth') {
        _toast('⚙️ להפעלה חד-פעמית: הרץ setupGeminiTasksSync בעורך Apps Script ואשר גישה ל-Google Tasks', 'warning');
        return;
      }
      if (res.status !== 'success') {
        _toast('שגיאה בסנכרון מול ג׳מיני', 'error');
        return;
      }
      if (Array.isArray(res.tasks)) {
        if (typeof saveTasks === 'function') saveTasks(res.tasks);
        if (typeof window.renderTasks === 'function') window.renderTasks();
        if (typeof updateDashboardStats === 'function') updateDashboardStats();
      }
      var imp = res.imported || 0, upd = res.updatedFromGemini || 0, push = res.pushedToGemini || 0;
      if (imp + upd + push > 0) {
        _toast('✨ סונכרן עם ג׳מיני! נקלטו ' + imp + ', עודכנו ' + upd + ', נשלחו ' + push);
      } else {
        _toast('✨ הכל מסונכרן עם ג׳מיני (Google Tasks: לוז חדש) ✓');
      }
    }).catch(function () {
      if (btn) { btn.disabled = false; btn.textContent = '✨ סנכרן עם ג׳מיני'; }
      _toast('שגיאת תקשורת בסנכרון עם ג׳מיני', 'error');
    });
  };

  function _getLiveRsvpSummary(tk) {
    var ev = findLinkedEvent(tk, _getEventsArr());
    if (!ev) return null;
    var atts = typeof unifyAttendees === 'function' ? unifyAttendees(ev.attendees) : [];
    var acc = 0, dec = 0, tent = 0, pend = 0;
    atts.forEach(function (a) {
      var st = String(a.responseStatus || 'needsAction').toLowerCase();
      if (st === 'accepted') acc++;
      else if (st === 'declined') dec++;
      else if (st === 'tentative') tent++;
      else pend++;
    });
    return { ev: ev, atts: atts, total: atts.length, acc: acc, dec: dec, tent: tent, pend: pend };
  }

  function _stageColorClasses(color) {
    var map = {
      indigo:  'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/90 dark:text-indigo-200 border-indigo-300 dark:border-indigo-800',
      sky:     'bg-sky-100 text-sky-800 dark:bg-sky-950/90 dark:text-sky-200 border-sky-300 dark:border-sky-800',
      amber:   'bg-amber-100 text-amber-800 dark:bg-amber-950/90 dark:text-amber-200 border-amber-300 dark:border-amber-800',
      rose:    'bg-rose-100 text-rose-800 dark:bg-rose-950/90 dark:text-rose-200 border-rose-300 dark:border-rose-800',
      violet:  'bg-violet-100 text-violet-800 dark:bg-violet-950/90 dark:text-violet-200 border-violet-300 dark:border-violet-800',
      blue:    'bg-blue-100 text-blue-800 dark:bg-blue-950/90 dark:text-blue-200 border-blue-300 dark:border-blue-800',
      teal:    'bg-teal-100 text-teal-800 dark:bg-teal-950/90 dark:text-teal-200 border-teal-300 dark:border-teal-800',
      emerald: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/90 dark:text-emerald-200 border-emerald-300 dark:border-emerald-800',
      slate:   'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-300 dark:border-slate-700'
    };
    return map[color] || map.indigo;
  }

  var _activeModalTaskId = null;
  var _scheduleSubFilter = 'active'; // 'active' | 'approval' | 'conflict' | 'calendar' | 'rsvp' | 'done' | 'all'
  var _editingTaskId = null;

  function _ensureModalHost() {
    var host = document.getElementById('swModalsHost');
    if (!host) {
      host = document.createElement('div');
      host.id = 'swModalsHost';
      document.body.appendChild(host);
    }
    return host;
  }

  /* --------------------------------------------------------------------------
   * A. CREATE / EDIT "לו״ז חדש" TASK MODAL (Desktop)
   * -------------------------------------------------------------------------- */
  window.openNewScheduleTaskModal = function (existingTaskId) {
    if (window.currentUserRole === 'viewer') return;
    _editingTaskId = existingTaskId || null;
    var existing = existingTaskId ? _findTaskById(existingTaskId) : null;
    var wf = existing ? ensureWorkflow(existing) : null;
    var contactsList = _getContactsArr();

    var host = _ensureModalHost();
    var old = document.getElementById('swCreateModal');
    if (old) old.remove();

    var existingInvEmails = {};
    var customInvitees = [];
    if (wf && Array.isArray(wf.invitees)) {
      wf.invitees.forEach(function (inv) {
        var em = (inv.email || '').toLowerCase().trim();
        var matched = contactsList.some(function (c) {
          return (c.email && c.email.toLowerCase().trim() === em) ||
            ((c.role || '').trim() && (c.role || '').trim() === (inv.role || '').trim());
        });
        if (matched && em) existingInvEmails[em] = true;
        else if (!matched && (inv.name || inv.role || inv.email)) customInvitees.push(inv.name || inv.role || inv.email);
      });
    }

    var officerOptions = contactsList.map(function (c, idx) {
      var full = ((c.firstName || '') + ' ' + (c.lastName || '')).trim();
      var label = (c.role ? c.role : full) + (c.role && full ? (' — ' + full) : '');
      var val = c.role || full;
      var sel = wf && (wf.targetOfficer === val || (wf.targetOfficerEmail && c.email && wf.targetOfficerEmail === c.email.toLowerCase())) ? ' selected' : '';
      return '<option value="' + _esc(val) + '" data-cidx="' + idx + '"' + sel + '>' + _esc(label) + '</option>';
    }).join('');

    var inviteeChecks = contactsList.map(function (c, idx) {
      var full = ((c.firstName || '') + ' ' + (c.lastName || '')).trim();
      var lbl = (c.role || full) + (c.role && full ? (' (' + full + ')') : '');
      var em = (c.email || '').toLowerCase().trim();
      var chk = em && existingInvEmails[em] ? ' checked' : '';
      return '<label class="flex items-center gap-2 p-1.5 rounded-xl hover:bg-indigo-50/70 dark:hover:bg-slate-800 cursor-pointer text-xs">' +
        '<input type="checkbox" class="sw-inv-chk rounded text-indigo-600 focus:ring-indigo-500" data-cidx="' + idx + '"' + chk + '>' +
        '<span class="truncate font-medium text-slate-800 dark:text-slate-200">' + _esc(lbl) + '</span>' +
      '</label>';
    }).join('');

    var wrap = document.createElement('div');
    wrap.id = 'swCreateModal';
    wrap.className = 'fixed inset-0 z-[80] bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.innerHTML =
      '<div class="bg-white dark:bg-slate-900 rounded-3xl max-w-2xl w-full border border-indigo-200/80 dark:border-indigo-900/70 shadow-2xl overflow-hidden my-auto text-right">' +
        '<div class="bg-gradient-to-l from-indigo-600 via-violet-600 to-purple-700 text-white px-5 py-4 flex items-center justify-between gap-3">' +
          '<div class="flex items-center gap-3">' +
            '<div class="w-10 h-10 rounded-2xl bg-white/15 backdrop-blur flex items-center justify-center text-xl">📅</div>' +
            '<div>' +
              '<h3 class="font-black text-base">' + (existing ? 'עריכת פרטי זימון / לו״ז חדש' : 'הכנסת משימת לו״ז חדש (זימון)') + '</h3>' +
              '<p class="text-[11px] text-indigo-100">שלב 1: קבלת הזימון — ייפתח אוטומטית מסלול השלבים המלא</p>' +
            '</div>' +
          '</div>' +
          '<button type="button" onclick="closeNewScheduleTaskModal()" class="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center text-white font-bold cursor-pointer">✕</button>' +
        '</div>' +
        '<form id="swCreateForm" onsubmit="submitNewScheduleTask(event)" class="p-5 space-y-4 max-h-[78vh] overflow-y-auto custom-scrollbar text-xs">' +
          '<div class="grid grid-cols-1 sm:grid-cols-3 gap-3">' +
            '<div class="sm:col-span-2">' +
              '<label class="block font-bold text-slate-700 dark:text-slate-300 mb-1">שם הדיון / הזימון *</label>' +
              '<input id="swInTitle" type="text" required maxlength="180" value="' + _esc(existing ? existing.title : '') + '" placeholder="למשל: הערכת מצב עם מפקד האוגדה / סיור גזרה" class="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 font-bold text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500">' +
            '</div>' +
            '<div>' +
              '<label class="block font-bold text-slate-700 dark:text-slate-300 mb-1">דחיפות</label>' +
              '<select id="swInPriority" class="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 font-bold text-slate-900 dark:text-white">' +
                '<option value="urgent"' + (existing && existing.priority === 'urgent' ? ' selected' : '') + '>🔴 דחוף ביותר</option>' +
                '<option value="high"' + (!existing || existing.priority === 'high' ? ' selected' : '') + '>🟠 עדיפות גבוהה</option>' +
                '<option value="normal"' + (existing && existing.priority === 'normal' ? ' selected' : '') + '>🟢 שוטף</option>' +
              '</select>' +
            '</div>' +
          '</div>' +

          '<div class="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-2xl bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200/70 dark:border-indigo-900/60">' +
            '<div>' +
              '<label class="block font-bold text-indigo-900 dark:text-indigo-200 mb-1">🎖️ הבכיר שהזימון מיועד לו</label>' +
              '<select id="swInOfficerSelect" onchange="onSwOfficerSelectChange()" class="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-indigo-200 dark:border-indigo-800 font-bold text-slate-900 dark:text-white mb-1.5">' +
                '<option value="">— בחר מאלפון המפקדים —</option>' +
                officerOptions +
              '</select>' +
              '<input id="swInOfficerText" type="text" maxlength="100" value="' + _esc(wf ? wf.targetOfficer : 'מח״ט') + '" placeholder="או הקלד שם / תפקיד בכיר" class="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white">' +
            '</div>' +
            '<div class="space-y-2">' +
              '<div>' +
                '<label class="block font-bold text-indigo-900 dark:text-indigo-200 mb-1">👤 עוזר/ת (נמשך אוטומטית מהאלפון)</label>' +
                '<input id="swInAssistantName" type="text" maxlength="100" value="' + _esc(wf ? wf.assistantName : '') + '" placeholder="שם העוזר/ת / רל״ש" class="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-indigo-200 dark:border-indigo-800 text-slate-900 dark:text-white">' +
              '</div>' +
              '<div>' +
                '<label class="block font-bold text-indigo-900 dark:text-indigo-200 mb-1">📱 טלפון עוזר/ת ל-WhatsApp</label>' +
                '<input id="swInAssistantPhone" type="tel" dir="ltr" maxlength="30" value="' + _esc(wf ? wf.assistantPhone : '') + '" placeholder="050-0000000" class="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white text-left">' +
              '</div>' +
            '</div>' +
          '</div>' +

          '<div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">' +
            '<div class="col-span-2 sm:col-span-2">' +
              '<label class="block font-bold text-slate-700 dark:text-slate-300 mb-1">📅 תאריך מוצע</label>' +
              '<input id="swInDate" type="date" value="' + _esc(wf && wf.proposedDate ? wf.proposedDate : _todayIso()) + '" class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 font-bold text-slate-900 dark:text-white">' +
            '</div>' +
            '<div>' +
              '<label class="block font-bold text-slate-700 dark:text-slate-300 mb-1">⏰ התחלה</label>' +
              '<input id="swInStartTime" type="time" value="' + _esc(wf ? wf.proposedStartTime : '10:00') + '" class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 font-bold text-slate-900 dark:text-white">' +
            '</div>' +
            '<div>' +
              '<label class="block font-bold text-slate-700 dark:text-slate-300 mb-1">⏰ סיום</label>' +
              '<input id="swInEndTime" type="time" value="' + _esc(wf ? wf.proposedEndTime : '11:00') + '" class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 font-bold text-slate-900 dark:text-white">' +
            '</div>' +
          '</div>' +

          '<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">' +
            '<div>' +
              '<label class="block font-bold text-slate-700 dark:text-slate-300 mb-1">📍 מיקום / קישור זום</label>' +
              '<input id="swInLocation" type="text" maxlength="160" value="' + _esc(wf ? wf.location : '') + '" placeholder="חדר דיונים / זום / בסיס..." class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white">' +
            '</div>' +
            '<div>' +
              '<label class="block font-bold text-slate-700 dark:text-slate-300 mb-1">📨 גורם מזמן (ממי התקבל)</label>' +
              '<input id="swInSource" type="text" maxlength="120" value="' + _esc(wf ? wf.source : '') + '" placeholder="לשכת אוגדה / פיקוד / חמ״ל..." class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white">' +
            '</div>' +
          '</div>' +

          '<div>' +
            '<div class="flex items-center justify-between mb-1.5">' +
              '<label class="font-bold text-slate-700 dark:text-slate-300">👥 מוזמנים רלוונטיים נוספים (ייכנסו ליומן ולאישורי ההגעה)</label>' +
              '<button type="button" onclick="toggleSwSeniorInvitees()" class="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer">בחר פיקוד בכיר</button>' +
            '</div>' +
            '<div class="grid grid-cols-2 sm:grid-cols-3 gap-1 max-h-36 overflow-y-auto custom-scrollbar p-2 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">' +
              (inviteeChecks || '<div class="col-span-3 text-slate-400 text-center py-2">אין אנשי קשר באלפון</div>') +
            '</div>' +
            '<input id="swInExtraInvitees" type="text" maxlength="250" value="' + _esc(customInvitees.join(', ')) + '" placeholder="מוזמנים נוספים בטקסט חופשי / אימייל (מופרד בפסיק)" class="mt-2 w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white">' +
          '</div>' +

          '<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">' +
            '<div>' +
              '<label class="block font-bold text-slate-700 dark:text-slate-300 mb-1">👥 משתתפים בולטים מקרב גורמי החוץ</label>' +
              '<input id="swInExternalParticipants" type="text" maxlength="200" value="' + _esc(wf ? wf.externalParticipants : '') + '" placeholder="רשימה מקוצרת של גורמי חוץ (להודעת העוזרת)" class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white">' +
            '</div>' +
            '<div>' +
              '<label class="block font-bold text-slate-700 dark:text-slate-300 mb-1">📋 אג׳נדה / תקציר הפגישה</label>' +
              '<input id="swInAgenda" type="text" maxlength="400" value="' + _esc(wf ? wf.agenda : '') + '" placeholder="פרטי הדיון והאג׳נדה (לזימון ולהודעה לבכיר)" class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white">' +
            '</div>' +
          '</div>' +

          '<div>' +
            '<label class="block font-bold text-slate-700 dark:text-slate-300 mb-1">📝 הערות / דגשים</label>' +
            '<textarea id="swInNotes" rows="2" maxlength="1000" placeholder="פרטים נוספים, הכנות נדרשות..." class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white">' + _esc(existing ? (existing.notes || '') : '') + '</textarea>' +
          '</div>' +

          '<div class="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">' +
            '<button type="button" onclick="closeNewScheduleTaskModal()" class="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold cursor-pointer">ביטול</button>' +
            '<button type="submit" class="px-5 py-2.5 rounded-xl bg-gradient-to-l from-indigo-600 to-violet-600 hover:opacity-95 text-white font-black shadow-lg shadow-indigo-600/25 cursor-pointer flex items-center gap-1.5">' +
              '<span>' + (existing ? '💾 שמור שינויים' : '🚀 פתח משימת לו״ז חדש') + '</span>' +
            '</button>' +
          '</div>' +
        '</form>' +
      '</div>';

    wrap.addEventListener('click', function (ev) {
      if (ev.target === wrap) window.closeNewScheduleTaskModal();
    });
    host.appendChild(wrap);
    if (!existing) {
      // Auto-select מח״ט if present in phonebook so assistant auto-populates nicely
      var sel = document.getElementById('swInOfficerSelect');
      if (sel) {
        for (var i = 0; i < sel.options.length; i++) {
          if (sel.options[i].value === 'מח״ט' || sel.options[i].value === 'מח"ט') {
            sel.selectedIndex = i;
            window.onSwOfficerSelectChange();
            break;
          }
        }
      }
    }
    var titleEl = document.getElementById('swInTitle');
    if (titleEl) titleEl.focus();
  };

  window.closeNewScheduleTaskModal = function () {
    var m = document.getElementById('swCreateModal');
    if (m) m.remove();
    _editingTaskId = null;
  };

  window.onSwOfficerSelectChange = function () {
    var sel = document.getElementById('swInOfficerSelect');
    if (!sel) return;
    var opt = sel.options[sel.selectedIndex];
    var cidx = opt ? opt.getAttribute('data-cidx') : null;
    if (cidx === null || cidx === '') return;
    var c = _getContactsArr()[Number(cidx)];
    if (!c) return;
    var full = ((c.firstName || '') + ' ' + (c.lastName || '')).trim();
    var offInp = document.getElementById('swInOfficerText');
    var asstName = document.getElementById('swInAssistantName');
    var asstPhone = document.getElementById('swInAssistantPhone');
    if (offInp) offInp.value = c.role || full;
    if (asstName) asstName.value = c.assistant || '';
    if (asstPhone) asstPhone.value = c.assistantPhone || c.phone || '';
  };

  window.toggleSwSeniorInvitees = function () {
    var contactsList = _getContactsArr();
    var boxes = document.querySelectorAll('.sw-inv-chk');
    boxes.forEach(function (cb) {
      var c = contactsList[Number(cb.getAttribute('data-cidx'))];
      if (c && (c.category === 'command' || /מח״ט|מח"ט|סמח״ט|סמח"ט|רמ״ט|רמ"ט/.test(c.role || ''))) {
        cb.checked = true;
      }
    });
  };

  window.submitNewScheduleTask = function (ev) {
    if (ev && ev.preventDefault) ev.preventDefault();
    if (window.currentUserRole === 'viewer') return;

    var title = _norm((document.getElementById('swInTitle') || {}).value);
    if (!title) { _toast('נא להזין כותרת לזימון', 'warning'); return; }
    var priority = (document.getElementById('swInPriority') || {}).value || 'high';
    var officerText = _norm((document.getElementById('swInOfficerText') || {}).value) || 'מח״ט';
    var asstName = _norm((document.getElementById('swInAssistantName') || {}).value);
    var asstPhone = _norm((document.getElementById('swInAssistantPhone') || {}).value);
    var pDate = _norm((document.getElementById('swInDate') || {}).value);
    var sTime = _norm((document.getElementById('swInStartTime') || {}).value) || '10:00';
    var eTime = _norm((document.getElementById('swInEndTime') || {}).value) || '11:00';
    var location = _norm((document.getElementById('swInLocation') || {}).value);
    var source = _norm((document.getElementById('swInSource') || {}).value);
    var externalParticipants = _norm((document.getElementById('swInExternalParticipants') || {}).value);
    var agenda = _norm((document.getElementById('swInAgenda') || {}).value);
    var notes = _norm((document.getElementById('swInNotes') || {}).value);

    var contactsList = _getContactsArr();
    var matchedOfficer = findContactMatch(contactsList, officerText);
    var officerEmail = matchedOfficer && matchedOfficer.email ? matchedOfficer.email.toLowerCase().trim() : '';
    var officerPhone = matchedOfficer && matchedOfficer.phone ? matchedOfficer.phone : '';

    var invitees = [];
    var seen = {};
    document.querySelectorAll('.sw-inv-chk:checked').forEach(function (cb) {
      var c = contactsList[Number(cb.getAttribute('data-cidx'))];
      if (!c) return;
      var em = (c.email || '').toLowerCase().trim();
      var key = em || ((c.role || '') + '_' + (c.firstName || ''));
      if (seen[key]) return;
      seen[key] = true;
      invitees.push({
        name: ((c.firstName || '') + ' ' + (c.lastName || '')).trim() || c.role || em,
        role: c.role || '',
        email: em,
        phone: c.phone || ''
      });
    });

    var extraRaw = _norm((document.getElementById('swInExtraInvitees') || {}).value);
    if (extraRaw) {
      extraRaw.split(/[,;\n]+/).forEach(function (part) {
        var p = part.trim();
        if (!p) return;
        var isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p);
        invitees.push({
          name: p,
          role: '',
          email: isEmail ? p.toLowerCase() : '',
          phone: ''
        });
      });
    }

    var arr = _getTasksArr();
    var targetId = null;
    var savedTask = null;

    if (_editingTaskId) {
      var ex = _findTaskById(_editingTaskId);
      if (ex) {
        var wf = ensureWorkflow(ex);
        ex.title = title;
        ex.priority = priority;
        ex.dueDate = pDate;
        ex.notes = notes;
        wf.targetOfficer = officerText;
        wf.targetOfficerEmail = officerEmail || wf.targetOfficerEmail;
        wf.targetOfficerPhone = officerPhone || wf.targetOfficerPhone;
        wf.assistantName = asstName;
        wf.assistantPhone = asstPhone;
        wf.proposedDate = pDate;
        wf.proposedStartTime = sTime;
        wf.proposedEndTime = eTime;
        wf.location = location;
        wf.source = source;
        wf.externalParticipants = externalParticipants;
        wf.agenda = agenda;
        wf.invitees = invitees;
        wf.hasMoreInvitees = invitees.length > 0;
        targetId = ex.id;
        savedTask = ex;
        _toast('פרטי הזימון עודכנו בהצלחה! ✓');
      }
    } else {
      var created = createScheduleTask({
        title: title,
        assignee: 'רל״ש',
        priority: priority,
        notes: notes,
        source: source,
        targetOfficer: officerText,
        targetOfficerEmail: officerEmail,
        targetOfficerPhone: officerPhone,
        assistantName: asstName,
        assistantPhone: asstPhone,
        proposedDate: pDate,
        proposedStartTime: sTime,
        proposedEndTime: eTime,
        location: location,
        externalParticipants: externalParticipants,
        agenda: agenda,
        invitees: invitees
      });
      arr.unshift(created);
      targetId = created.id;
      savedTask = created;
      _toast('📅 משימת לו״ז חדש נפתחה — ממשיך לשלבי הטיפול!');
    }

    window.closeNewScheduleTaskModal();
    _saveAndRefreshAll(savedTask);
    if (targetId) {
      window.openScheduleWorkflowModal(targetId);
    }
  };

  /* --------------------------------------------------------------------------
   * B. INTERACTIVE WORKFLOW STEPPER MODAL (Desktop)
   * -------------------------------------------------------------------------- */
  function _renderStepperStrip(wf) {
    var curStage = wf.stage;
    var isConflict = curStage === 'conflict_choice' || curStage === 'reschedule_attempt' || curStage === 'cannot_move_consult';
    var isDone = curStage === 'done';
    var isClosed = curStage === 'declined_closed';
    var curNum = getStageMeta(curStage).num;

    var stepsHtml = MAIN_STEP_IDS.map(function (sid, idx) {
      var meta = STAGES[sid];
      var stepNum = idx + 1;
      var active = sid === curStage || (sid === 'approval_decision' && isConflict);
      var completed = isDone || (stepNum < curNum && !isClosed);
      var circleCls = completed
        ? 'bg-emerald-500 text-white border-emerald-500'
        : active
          ? (isConflict ? 'bg-rose-600 text-white border-rose-600 ring-4 ring-rose-500/20' : 'bg-indigo-600 text-white border-indigo-600 ring-4 ring-indigo-500/20')
          : 'bg-slate-100 dark:bg-slate-800 text-slate-400 border-slate-300 dark:border-slate-700';
      var lblCls = active
        ? (isConflict ? 'text-rose-700 dark:text-rose-300 font-black' : 'text-indigo-700 dark:text-indigo-300 font-black')
        : completed
          ? 'text-emerald-700 dark:text-emerald-400 font-bold'
          : 'text-slate-400 dark:text-slate-500 font-medium';
      var shortLbl = (sid === 'approval_decision' && isConflict) ? getStageMeta(curStage).shortTitle : meta.shortTitle;

      return '<div class="flex flex-col items-center text-center min-w-[68px] flex-1 relative">' +
        '<div class="w-8 h-8 rounded-full border-2 flex items-center justify-center text-xs font-black transition-all ' + circleCls + '">' +
          (completed ? '✓' : meta.icon) +
        '</div>' +
        '<span class="text-[10px] mt-1 leading-tight ' + lblCls + '">' + _esc(shortLbl) + '</span>' +
      '</div>' +
      (idx < MAIN_STEP_IDS.length - 1
        ? '<div class="h-0.5 flex-1 max-w-[28px] mt-4 rounded-full ' + (completed ? 'bg-emerald-400' : 'bg-slate-200 dark:bg-slate-800') + '"></div>'
        : '');
    }).join('');

    return '<div class="flex items-start justify-between gap-1 overflow-x-auto pb-1">' + stepsHtml + '</div>';
  }

  function _renderStageBody(tk) {
    var wf = ensureWorkflow(tk);
    var st = wf.stage;
    var contactsList = _getContactsArr();
    var eventsList = _getEventsArr();
    var today = _todayIso();

    // 1 / 2. RECEIVED or SENT FOR APPROVAL
    if (st === 'received' || st === 'sent_for_approval') {
      var invChips = (wf.invitees || []).length
        ? wf.invitees.map(function (inv) {
            return '<span class="px-2.5 py-1 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200">' +
              _esc(inv.role || inv.name || inv.email) + '</span>';
          }).join('')
        : '<span class="text-slate-400 text-xs">לא הוגדרו מוזמנים נוספים</span>';

      return '<div class="space-y-4">' +
        '<div class="p-4 rounded-2xl bg-sky-50/80 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900/70 space-y-3">' +
          '<div class="flex items-center gap-2">' +
            '<span class="text-xl">📤</span>' +
            '<div>' +
              '<h4 class="font-black text-sm text-sky-900 dark:text-sky-100">שלב 2: שליחה לעוזר ולמוזמנים הרלוונטיים</h4>' +
              '<p class="text-xs text-sky-700 dark:text-sky-300">בדוק מול העוזר/ת של <strong>' + _esc(wf.targetOfficer || 'הבכיר') + '</strong> והמוזמנים הרלוונטיים האם המועד מסתדר.</p>' +
            '</div>' +
          '</div>' +
          '<div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">' +
            '<div class="p-3 rounded-xl bg-white/90 dark:bg-slate-900/80 border border-sky-200/70 dark:border-sky-800/60">' +
              '<div class="text-[11px] text-slate-500 dark:text-slate-400 font-bold">בכיר + עוזר/ת</div>' +
              '<div class="font-black text-slate-900 dark:text-white mt-0.5">' + _esc(wf.targetOfficer || '—') + (wf.assistantName ? (' • עוזר/ת: ' + _esc(wf.assistantName)) : '') + '</div>' +
              (wf.assistantPhone ? '<div class="text-[11px] text-slate-500 mt-0.5" dir="ltr">' + _esc(wf.assistantPhone) + '</div>' : '') +
            '</div>' +
            '<div class="p-3 rounded-xl bg-white/90 dark:bg-slate-900/80 border border-sky-200/70 dark:border-sky-800/60">' +
              '<div class="text-[11px] text-slate-500 dark:text-slate-400 font-bold mb-1">מוזמנים רלוונטיים (' + (wf.invitees || []).length + ')</div>' +
              '<div class="flex flex-wrap gap-1.5">' + invChips + '</div>' +
            '</div>' +
          '</div>' +
          '<div class="flex flex-wrap gap-2 pt-1">' +
            '<button type="button" onclick="swSendWa(\'check_availability\',\'assistant\')" class="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm cursor-pointer">💬 שלח ב-WhatsApp לעוזר/בכיר</button>' +
            '<button type="button" onclick="swSendWa(\'check_availability\',\'group\')" class="px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 text-emerald-800 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-800 font-bold text-xs flex items-center gap-1.5 cursor-pointer">👥 שתף נוסח בדיקה למוזמנים</button>' +
            '<button type="button" onclick="swCopyWa(\'check_availability\')" class="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 font-bold text-xs cursor-pointer">📋 העתק הודעה</button>' +
          '</div>' +
        '</div>' +
        '<div class="flex flex-col sm:flex-row gap-2.5">' +
          '<button type="button" onclick="swGoToStage(\'approval_decision\', \'📤 נשלח לעוזר ולמוזמנים — ממתין לאישור\')" class="flex-1 py-3 px-4 rounded-2xl bg-gradient-to-l from-indigo-600 to-sky-600 hover:opacity-95 text-white font-black text-sm shadow-lg shadow-indigo-600/20 cursor-pointer">✅ נשלח לעוזר ולמוזמנים — עבור לצומת האישור ◀</button>' +
        '</div>' +
      '</div>';
    }

    // 3. APPROVAL DECISION (FORK: YES vs NO)
    if (st === 'approval_decision') {
      return '<div class="space-y-4">' +
        '<div class="text-center space-y-1">' +
          '<h4 class="font-black text-base text-slate-900 dark:text-white">⚖️ שלב 3: האם המועד אושר ומסתדר?</h4>' +
          '<p class="text-xs text-slate-600 dark:text-slate-300">בחר את התשובה שהתקבלה מהעוזר/ת ומהמוזמנים של <strong>' + _esc(wf.targetOfficer) + '</strong></p>' +
        '</div>' +
        '<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">' +
          '<button type="button" onclick="swGoToStage(\'add_to_calendar\', \'✅ התקבל אישור למועד — עובר להכנסה ליומן\')" class="p-5 rounded-2xl bg-gradient-to-b from-emerald-50 to-white dark:from-emerald-950/40 dark:to-slate-900 border-2 border-emerald-300 dark:border-emerald-800 hover:border-emerald-500 hover:shadow-lg transition text-right space-y-2 cursor-pointer group">' +
            '<div class="flex items-center justify-between">' +
              '<span class="text-2xl">✅</span>' +
              '<span class="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300">אופציה ראשונה</span>' +
            '</div>' +
            '<div class="font-black text-base text-emerald-900 dark:text-emerald-200 group-hover:text-emerald-600">יש אישור!</div>' +
            '<p class="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">עוברים ישירות לשלב ההכנסה ליומן ← שליחה למוזמנים ← בירור סטטוס באישורי הגעה.</p>' +
          '</button>' +
          '<button type="button" onclick="swGoToStage(\'conflict_choice\', \'❌ המועד לא מסתדר — עובר לבדיקת חלופות\')" class="p-5 rounded-2xl bg-gradient-to-b from-rose-50 to-white dark:from-rose-950/40 dark:to-slate-900 border-2 border-rose-300 dark:border-rose-800 hover:border-rose-500 hover:shadow-lg transition text-right space-y-2 cursor-pointer group">' +
            '<div class="flex items-center justify-between">' +
              '<span class="text-2xl">❌</span>' +
              '<span class="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-300">אופציה שנייה</span>' +
            '</div>' +
            '<div class="font-black text-base text-rose-900 dark:text-rose-200 group-hover:text-rose-600">לא מסתדר</div>' +
            '<p class="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">מתפצל לבדיקת הזזה לזמן מתאים, או פנייה לבכיר (סירוב / העברה לקצין אחר).</p>' +
          '</button>' +
        '</div>' +
      '</div>';
    }

    // 3B. CONFLICT CHOICE (RESCHEDULE vs CANNOT MOVE)
    if (st === 'conflict_choice') {
      return '<div class="space-y-4">' +
        '<div class="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-center">' +
          '<h4 class="font-black text-base text-rose-900 dark:text-rose-200">🔀 המועד לא מסתדר — איך מתקדמים?</h4>' +
          '<p class="text-xs text-rose-700 dark:text-rose-300 mt-0.5">בחר האם ניתן לנסות להזיז את הזימון לזמן מתאים, או שאין אפשרות להזיז</p>' +
        '</div>' +
        '<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">' +
          '<button type="button" onclick="swGoToStage(\'reschedule_attempt\', \'🔄 מנסה להעביר את הזימון לזמן מתאים\')" class="p-5 rounded-2xl bg-gradient-to-b from-amber-50 to-white dark:from-amber-950/40 dark:to-slate-900 border-2 border-amber-300 dark:border-amber-800 hover:border-amber-500 hover:shadow-lg transition text-right space-y-2 cursor-pointer">' +
            '<div class="flex items-center justify-between">' +
              '<span class="text-2xl">🔄</span>' +
              '<span class="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300">אופציה 1</span>' +
            '</div>' +
            '<div class="font-black text-base text-amber-900 dark:text-amber-200">לנסות להעביר לזמן מתאים</div>' +
            '<p class="text-xs text-slate-600 dark:text-slate-300">אם נצליח — מעדכנים את התאריך/שעה וממשיכים ישר לשלב ההכנסה ליומן וכל שאר השלבים.</p>' +
          '</button>' +
          '<button type="button" onclick="swGoToStage(\'cannot_move_consult\', \'🚫 אין אפשרות להזיז — פונה לבכיר לבירור הנחיה\')" class="p-5 rounded-2xl bg-gradient-to-b from-rose-50 to-white dark:from-rose-950/40 dark:to-slate-900 border-2 border-rose-300 dark:border-rose-800 hover:border-rose-500 hover:shadow-lg transition text-right space-y-2 cursor-pointer">' +
            '<div class="flex items-center justify-between">' +
              '<span class="text-2xl">📞</span>' +
              '<span class="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-300">אופציה 2</span>' +
            '</div>' +
            '<div class="font-black text-base text-rose-900 dark:text-rose-200">אין אפשרות להזיז — פנייה לבכיר</div>' +
            '<p class="text-xs text-slate-600 dark:text-slate-300">פנייה אל <strong>' + _esc(wf.targetOfficer) + '</strong> לברר: להודיע שלא יכולים ולסגור, או להעביר למי שיבקש.</p>' +
          '</button>' +
        '</div>' +
      '</div>';
    }

    // 4B-1. RESCHEDULE ATTEMPT
    if (st === 'reschedule_attempt') {
      return '<div class="space-y-4">' +
        '<div class="p-4 rounded-2xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/70 space-y-3">' +
          '<div class="flex items-center justify-between flex-wrap gap-2">' +
            '<div>' +
              '<h4 class="font-black text-sm text-amber-900 dark:text-amber-100">🔄 ניסיון להעביר לזמן מתאים</h4>' +
              '<p class="text-xs text-amber-700 dark:text-amber-300">אם הצלחת לתאם מועד חדש — הזן אותו כאן ועבור ישירות לשלב ההכנסה ליומן.</p>' +
            '</div>' +
            '<button type="button" onclick="swSendWa(\'reschedule\',\'group\')" class="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer">💬 בקשת הזזה ב-WA</button>' +
          '</div>' +
          '<div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">' +
            '<div>' +
              '<label class="block font-bold text-slate-700 dark:text-slate-300 mb-1">📅 תאריך חדש</label>' +
              '<input id="swReschedDate" type="date" value="' + _esc(wf.proposedDate || today) + '" class="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-amber-300 dark:border-amber-800 font-bold text-slate-900 dark:text-white">' +
            '</div>' +
            '<div>' +
              '<label class="block font-bold text-slate-700 dark:text-slate-300 mb-1">⏰ שעת התחלה חדשה</label>' +
              '<input id="swReschedStart" type="time" value="' + _esc(wf.proposedStartTime || '10:00') + '" class="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-amber-300 dark:border-amber-800 font-bold text-slate-900 dark:text-white">' +
            '</div>' +
            '<div>' +
              '<label class="block font-bold text-slate-700 dark:text-slate-300 mb-1">⏰ שעת סיום חדשה</label>' +
              '<input id="swReschedEnd" type="time" value="' + _esc(wf.proposedEndTime || '11:00') + '" class="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-amber-300 dark:border-amber-800 font-bold text-slate-900 dark:text-white">' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">' +
          '<button type="button" onclick="swConfirmRescheduleSuccess()" class="py-3 px-4 rounded-2xl bg-gradient-to-l from-emerald-600 to-teal-600 hover:opacity-95 text-white font-black text-sm shadow-md cursor-pointer">✅ הצלחנו! עדכן תאריך והמשך ליומן ◀</button>' +
          '<button type="button" onclick="swGoToStage(\'cannot_move_consult\', \'🚫 לא הצלחנו להזיז — עובר לפנייה לבכיר\')" class="py-3 px-4 rounded-2xl bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 text-rose-800 dark:text-rose-200 border border-rose-300 dark:border-rose-800 font-black text-sm cursor-pointer">🚫 לא הצלחנו להזיז — פנייה לבכיר</button>' +
        '</div>' +
      '</div>';
    }

    // 4B-2. CANNOT MOVE -> CONSULT SENIOR OFFICER (DECLINE vs DELEGATE & LOOP)
    if (st === 'cannot_move_consult') {
      var delOptions = contactsList.map(function (c, idx) {
        var full = ((c.firstName || '') + ' ' + (c.lastName || '')).trim();
        var lbl = (c.role || full) + (c.role && full ? (' — ' + full) : '');
        return '<option value="' + _esc(c.role || full) + '" data-cidx="' + idx + '">' + _esc(lbl) + '</option>';
      }).join('');

      return '<div class="space-y-4">' +
        '<div class="p-4 rounded-2xl bg-rose-50/80 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">' +
          '<div>' +
            '<h4 class="font-black text-sm text-rose-900 dark:text-rose-100">📞 פנייה אל ' + _esc(wf.targetOfficer || 'הבכיר') + ' לבירור הנחיה</h4>' +
            '<p class="text-xs text-rose-700 dark:text-rose-300 mt-0.5">אין אפשרות להזיז את הזימון. ברר מול הבכיר מה הוא רוצה שתעשה:</p>' +
          '</div>' +
          '<button type="button" onclick="swSendWa(\'consult_officer\',\'officer\')" class="shrink-0 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm cursor-pointer">💬 פנה לבכיר ב-WhatsApp</button>' +
        '</div>' +

        '<div class="grid grid-cols-1 md:grid-cols-2 gap-3.5">' +
          // Option 1: Simply decline & finish
          '<div class="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border-2 border-slate-200 dark:border-slate-800 space-y-3 flex flex-col justify-between">' +
            '<div class="space-y-2.5">' +
              '<div class="flex items-center justify-between">' +
                '<span class="font-black text-sm text-slate-900 dark:text-white">1️⃣ פשוט להגיד שלא יכולים</span>' +
                '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">סיום משימה</span>' +
              '</div>' +
              '<p class="text-xs text-slate-600 dark:text-slate-300">מעדכנים את הגורם המזמן שלא נוכל להשתתף — וכאן המשימה נסגרת.</p>' +
              '<input id="swDeclineReasonInp" type="text" maxlength="200" placeholder="סיבה קצרה (אופציונלי, למשל: חפיפת לו״ז)" class="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white">' +
            '</div>' +
            '<div class="space-y-2 pt-1">' +
              '<button type="button" onclick="swSendDeclineWa()" class="w-full py-2 px-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800 font-bold text-xs cursor-pointer">💬 שלח הודעת "לא יכולים" ב-WA</button>' +
              '<button type="button" onclick="swConfirmDeclineClose()" class="w-full py-2.5 px-3 rounded-xl bg-slate-800 dark:bg-slate-700 hover:bg-slate-900 text-white font-black text-xs shadow-sm cursor-pointer">🚫 עדכנתי שלא יכולים — סגור משימה</button>' +
            '</div>' +
          '</div>' +

          // Option 2: Delegate to someone else -> loop back to Step 2
          '<div class="p-4 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border-2 border-indigo-200 dark:border-indigo-800 space-y-3 flex flex-col justify-between">' +
            '<div class="space-y-2.5">' +
              '<div class="flex items-center justify-between">' +
                '<span class="font-black text-sm text-indigo-900 dark:text-indigo-100">2️⃣ להעביר את הזימון לקצין אחר</span>' +
                '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 dark:bg-indigo-900 text-indigo-800 dark:text-indigo-200">חוזר לשלב 2 🔁</span>' +
              '</div>' +
              '<p class="text-xs text-indigo-800 dark:text-indigo-200">מעבירים את הזימון למי שהבכיר ביקש וחוזרים על אותם השלבים (שליחה לעוזר ולמוזמנים ← אישור ← יומן).</p>' +
              '<select id="swDelegateSelect" onchange="onSwDelegateSelectChange()" class="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-indigo-300 dark:border-indigo-700 font-bold text-xs text-slate-900 dark:text-white">' +
                '<option value="">— בחר קצין/בכיר חדש מהאלפון —</option>' +
                delOptions +
              '</select>' +
              '<input id="swDelegateNameInp" type="text" maxlength="100" placeholder="או הקלד שם / תפקיד המקבל החדש *" class="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800 text-xs text-slate-900 dark:text-white">' +
              '<div class="grid grid-cols-2 gap-1.5">' +
                '<input id="swDelegateAsstName" type="text" maxlength="80" placeholder="עוזר/ת (אופציונלי)" class="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-900 dark:text-white">' +
                '<input id="swDelegateAsstPhone" type="tel" dir="ltr" maxlength="30" placeholder="טלפון עוזר/ת" class="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] text-left text-slate-900 dark:text-white">' +
              '</div>' +
            '</div>' +
            '<button type="button" onclick="swConfirmDelegateLoop()" class="w-full py-2.5 px-3 rounded-xl bg-gradient-to-l from-indigo-600 to-violet-600 hover:opacity-95 text-white font-black text-xs shadow-md cursor-pointer">🔁 העבר זימון וחזור על השלבים (סבב ' + ((wf.round || 1) + 1) + ')</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    }

    // 4. ADD TO CALENDAR
    if (st === 'add_to_calendar') {
      var linkedEv = findLinkedEvent(tk, eventsList);
      var kamsachitAuto = isKamsachitOfficer(wf, contactsList);
      var kamsachitDeputy = kamsachitAuto ? findKamsachitDeputy(contactsList) : null;
      var upcomingEvs = eventsList
        .filter(function (e) { return e && e.id && e.summary; })
        .slice()
        .sort(function (a, b) { return String(b.start || '').localeCompare(String(a.start || '')); })
        .slice(0, 60);

      var evOptions = upcomingEvs.map(function (ev) {
        var dStr = typeof getEventLocalDateISO === 'function' ? getEventLocalDateISO(ev) : String(ev.start || '').slice(0, 10);
        return '<option value="' + _esc(ev.id) + '"' + (wf.linkedEventId === ev.id ? ' selected' : '') + '>' +
          _esc(formatDateShort(dStr) + ' • ' + ev.summary) + '</option>';
      }).join('');

      return '<div class="space-y-4">' +
        '<div class="p-4 rounded-2xl bg-violet-50/80 dark:bg-violet-950/30 border border-violet-200 dark:border-violet-900/70 space-y-3">' +
          '<div class="flex items-center gap-2">' +
            '<span class="text-xl">📅</span>' +
            '<div>' +
              '<h4 class="font-black text-sm text-violet-900 dark:text-violet-100">שלב 4: הכנסה ליומן החטיבתי (187 — ללא Google Meet אוטומטי)</h4>' +
              '<p class="text-xs text-violet-700 dark:text-violet-300">האירוע יוכנס ישירות ליומן החטיבתי + Google Calendar ויתחבר אוטומטית לעמודת "אישורי הגעה"!</p>' +
            '</div>' +
          '</div>' +
          (kamsachitAuto
            ? '<div class="p-2.5 rounded-xl bg-indigo-100/80 dark:bg-indigo-950/60 border border-indigo-300 dark:border-indigo-800 text-[11px] font-bold text-indigo-900 dark:text-indigo-200">✨ כלל קמש״חית פעיל: ' + _esc(kamsachitDeputy ? (((kamsachitDeputy.firstName || '') + ' ' + (kamsachitDeputy.lastName || '')).trim() + ' (' + (kamsachitDeputy.role || 'ע.קמש״ח') + ')') : 'ע.קמש״ח') + ' תצורף אוטומטית כמשתתפת בזימון!</div>'
            : '') +
          (linkedEv
            ? '<div class="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-800 flex items-center justify-between gap-2">' +
                '<div class="text-xs font-bold text-emerald-900 dark:text-emerald-200">✓ מקושר כבר לאירוע ביומן: <strong>' + _esc(linkedEv.summary) + '</strong></div>' +
                '<button type="button" onclick="swGoToStage(\'send_invites\', \'📅 האירוע כבר ביומן — עובר לשליחה למוזמנים\')" class="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-black text-xs cursor-pointer">המשך לשלב 5 ◀</button>' +
              '</div>'
            : '') +
          '<div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">' +
            '<button type="button" id="swBtnCreateCalEv" onclick="swCreateCalendarEventAndAdvance()" class="py-3 px-4 rounded-2xl bg-gradient-to-l from-violet-600 to-indigo-600 hover:opacity-95 text-white font-black text-xs shadow-lg shadow-violet-600/20 cursor-pointer flex items-center justify-center gap-2">📅 הכנס ליומן החטיבתי + Google Calendar</button>' +
            '<button type="button" onclick="swGoToStage(\'send_invites\', \'📅 סומן שהוכנס ליומן ידנית\', { calendarAddedManual: true })" class="py-3 px-4 rounded-2xl bg-white dark:bg-slate-900 hover:bg-slate-100 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 font-bold text-xs cursor-pointer">✓ כבר הכנסתי ידנית ליומן — המשך</button>' +
          '</div>' +
          '<div class="pt-2 border-t border-violet-200/60 dark:border-violet-800/60">' +
            '<label class="block text-[11px] font-bold text-violet-900 dark:text-violet-200 mb-1.5">🔗 או קשר לאירוע שכבר קיים ביומן החטיבתי (לסנכרון עם אישורי הגעה):</label>' +
            '<div class="flex gap-2">' +
              '<select id="swLinkExistingEvSel" class="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-violet-200 dark:border-violet-800 text-xs font-bold text-slate-900 dark:text-white">' +
                '<option value="">— בחר אירוע מהיומן —</option>' +
                evOptions +
              '</select>' +
              '<button type="button" onclick="swLinkExistingEvent(true)" class="px-3.5 py-2 rounded-xl bg-violet-100 dark:bg-violet-900/70 hover:bg-violet-200 text-violet-900 dark:text-violet-100 font-black text-xs cursor-pointer shrink-0">קשר והמשך ◀</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';
    }

    // 5. SEND INVITES TO ATTENDEES
    if (st === 'send_invites') {
      var rsvpStat = _getLiveRsvpSummary(tk);
      var totalCount = rsvpStat ? rsvpStat.total : (wf.invitees || []).length;
      var isM72 = isMagad72Officer(wf, contactsList);
      var shalisha72 = isM72 ? findShalisha72(contactsList) : null;
      return '<div class="space-y-4">' +
        '<div class="p-4 rounded-2xl bg-blue-50/80 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/70 space-y-3">' +
          '<div class="flex items-center gap-2">' +
            '<span class="text-xl">✉️</span>' +
            '<div>' +
              '<h4 class="font-black text-sm text-blue-900 dark:text-blue-100">שלב 5: שליחת הודעת עדכון לבכיר ולמוזמנים</h4>' +
              '<p class="text-xs text-blue-700 dark:text-blue-300">נוסח עדכון ישיר לבכיר (ללא שאלת סטטוס הגעה, לפי הסקיל)' + (isM72 ? ' + הודעה ייעודית לשלישה 72!' : '') + ' (' + totalCount + ' מוזמנים).</p>' +
            '</div>' +
          '</div>' +
          '<div class="flex flex-wrap gap-2">' +
            '<button type="button" onclick="swSendWa(\'exec_post_schedule\',\'officer\')" class="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs shadow-sm cursor-pointer">💬 שלח עדכון ל' + _esc(wf.targetOfficer || 'בכיר') + ' (ללא שאלת הגעה)</button>' +
            (isM72
              ? '<button type="button" onclick="swSendShalisha72Wa()" class="px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-black text-xs shadow-sm cursor-pointer">💬 עדכן שלישה 72' + (shalisha72 && shalisha72.firstName ? (' (' + _esc(shalisha72.firstName) + ')') : '') + '</button>'
              : '') +
            '<button type="button" onclick="swSendWa(\'invite_dispatch\',\'group\')" class="px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800 font-bold text-xs cursor-pointer">👥 שלח למוזמנים נוספים</button>' +
            '<button type="button" onclick="swCopyWa(\'exec_post_schedule\')" class="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 font-bold text-xs cursor-pointer">📋 העתק נוסח</button>' +
          '</div>' +
        '</div>' +

        '<div class="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-2.5">' +
          '<div class="font-black text-xs text-slate-800 dark:text-slate-200">האם יש עוד מוזמנים שצריך לברר את סטטוס ההגעה שלהם?</div>' +
          '<div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">' +
            '<button type="button" onclick="swGoToStage(\'rsvp_followup\', \'✉️ זימונים נשלחו — עובר לבירור סטטוס הגעה של כלל המוזמנים\', { hasMoreInvitees: true })" class="py-3 px-4 rounded-2xl bg-gradient-to-l from-teal-600 to-indigo-600 hover:opacity-95 text-white font-black text-xs shadow-md cursor-pointer">👥 כן — עבור לבירור סטטוס (ממשק אישורי הגעה) ◀</button>' +
            '<button type="button" onclick="swGoToStage(\'done\', \'✅ זימונים נשלחו — אין עוד מוזמנים לבירור, המשימה הושלמה!\', { hasMoreInvitees: false })" class="py-3 px-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 text-emerald-800 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-800 font-black text-xs cursor-pointer">✅ אין עוד מוזמנים — השלם משימה!</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    }

    // 6. RSVP FOLLOW-UP (LIVE INTERFACE WITH "אישורי הגעה" TAB!)
    if (st === 'rsvp_followup') {
      var rsvp = _getLiveRsvpSummary(tk);
      var upcomingEvs2 = eventsList
        .filter(function (e) { return e && e.id && e.summary; })
        .slice()
        .sort(function (a, b) { return String(b.start || '').localeCompare(String(a.start || '')); })
        .slice(0, 60);
      var linkSelectHtml =
        '<div class="flex gap-2">' +
          '<select id="swLinkExistingEvSel" class="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-teal-300 dark:border-teal-800 text-xs font-bold text-slate-900 dark:text-white">' +
            '<option value="">— בחר אירוע מאישורי ההגעה לקישור —</option>' +
            upcomingEvs2.map(function (ev) {
              var dStr = typeof getEventLocalDateISO === 'function' ? getEventLocalDateISO(ev) : String(ev.start || '').slice(0, 10);
              return '<option value="' + _esc(ev.id) + '"' + (wf.linkedEventId === ev.id ? ' selected' : '') + '>' + _esc(formatDateShort(dStr) + ' • ' + ev.summary) + '</option>';
            }).join('') +
          '</select>' +
          '<button type="button" onclick="swLinkExistingEvent(false)" class="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-black text-xs cursor-pointer shrink-0">🔗 קשר</button>' +
        '</div>';

      if (!rsvp) {
        return '<div class="space-y-4">' +
          '<div class="p-4 rounded-2xl bg-teal-50/80 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-900/70 space-y-3">' +
            '<h4 class="font-black text-sm text-teal-900 dark:text-teal-100">👥 שלב 6: בירור סטטוס הגעה (ממשק לעמודת אישורי הגעה)</h4>' +
            '<p class="text-xs text-teal-700 dark:text-teal-300">המשימה עדיין לא מקושרת לאירוע ביומן. קשר אותה לאירוע קיים או צור אירוע כדי לעקוב ולעדכן סטטוסים בזמן אמת מול עמודת "אישורי הגעה"!</p>' +
            linkSelectHtml +
            '<button type="button" onclick="swCreateCalendarEventAndAdvance(true)" class="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs cursor-pointer">📅 צור אירוע חדש ביומן וקשר לאישורי הגעה</button>' +
          '</div>' +
          '<button type="button" onclick="swGoToStage(\'done\', \'✅ בירור הסטטוסים הושלם — המשימה נסגרה בהצלחה!\')" class="w-full py-3 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm shadow-md cursor-pointer">✅ כל המוזמנים טופלו — השלם משימה</button>' +
        '</div>';
      }

      var pct = rsvp.total > 0 ? Math.round(((rsvp.total - rsvp.pend) / rsvp.total) * 100) : 100;
      var allResolved = rsvp.total > 0 && rsvp.pend === 0;
      var rowsHtml = rsvp.atts.length
        ? rsvp.atts.map(function (att, aIdx) {
            var aSt = String(att.responseStatus || 'needsAction').toLowerCase();
            var badge = aSt === 'accepted'
              ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">✓ מגיע</span>'
              : aSt === 'declined'
                ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300">✗ לא מגיע</span>'
                : aSt === 'tentative'
                  ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">👤 נציג</span>'
                  : '<span class="px-2 py-0.5 rounded-full text-[10px] font-black bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300">⏳ ממתין</span>';

            return '<div class="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">' +
              '<div class="min-w-0">' +
                '<div class="flex items-center gap-1.5 flex-wrap">' +
                  '<span class="font-bold text-xs text-slate-900 dark:text-white truncate">' + _esc(att.name || att.email) + '</span>' +
                  (att.role ? '<span class="text-[10px] text-slate-500 dark:text-slate-400">(' + _esc(att.role) + ')</span>' : '') +
                  badge +
                '</div>' +
                (att.comment ? '<div class="text-[10px] text-rose-600 dark:text-rose-400 mt-0.5">💬 ' + _esc(att.comment) + '</div>' : '') +
              '</div>' +
              '<div class="flex items-center gap-1 shrink-0">' +
                '<button type="button" onclick="swSetAttendeeRsvpByIdx(' + aIdx + ',\'accepted\')" title="אישר הגעה" class="px-2 py-1 rounded-lg text-[11px] font-black cursor-pointer ' + (aSt === 'accepted' ? 'bg-emerald-600 text-white' : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100') + '">✓</button>' +
                '<button type="button" onclick="swSetAttendeeRsvpByIdx(' + aIdx + ',\'tentative\')" title="שולח נציג" class="px-2 py-1 rounded-lg text-[11px] font-black cursor-pointer ' + (aSt === 'tentative' ? 'bg-amber-500 text-white' : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 hover:bg-amber-100') + '">👤</button>' +
                '<button type="button" onclick="swSetAttendeeRsvpByIdx(' + aIdx + ',\'declined\')" title="לא מגיע" class="px-2 py-1 rounded-lg text-[11px] font-black cursor-pointer ' + (aSt === 'declined' ? 'bg-rose-600 text-white' : 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 hover:bg-rose-100') + '">✗</button>' +
              '</div>' +
            '</div>';
          }).join('')
        : '<div class="text-center text-xs text-slate-400 py-4">אין מוזמנים רשומים באירוע זה עדיין — ניתן להוסיף מעמודת אישורי ההגעה.</div>';

      return '<div class="space-y-4">' +
        '<div class="p-4 rounded-2xl bg-teal-50/80 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-900/70 space-y-3">' +
          '<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">' +
            '<div>' +
              '<div class="flex items-center gap-1.5">' +
                '<span class="px-2 py-0.5 rounded-full text-[10px] font-black bg-teal-600 text-white">🔗 מסונכרן חי עם אישורי הגעה</span>' +
              '</div>' +
              '<h4 class="font-black text-sm text-teal-950 dark:text-teal-100 mt-1">שלב 6: בירור סטטוס הגעה — ' + _esc(rsvp.ev.summary) + '</h4>' +
            '</div>' +
            '<div class="flex flex-wrap gap-1.5">' +
              '<button type="button" onclick="swJumpToRsvpTab(\'' + _escAttrJs(rsvp.ev.id) + '\')" class="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs shadow-sm cursor-pointer">🔗 פתח בעמודת אישורי הגעה</button>' +
              (rsvp.pend > 0 ? '<button type="button" onclick="swSendRsvpNudge()" class="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer">💬 תזכורת לממתינים (' + rsvp.pend + ')</button>' : '') +
            '</div>' +
          '</div>' +

          '<div class="grid grid-cols-4 gap-2 text-center">' +
            '<div class="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800"><div class="text-base font-black text-emerald-700 dark:text-emerald-300">' + rsvp.acc + '</div><div class="text-[10px] font-bold text-emerald-800 dark:text-emerald-200">✓ אישרו</div></div>' +
            '<div class="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800"><div class="text-base font-black text-amber-700 dark:text-amber-300">' + rsvp.pend + '</div><div class="text-[10px] font-bold text-amber-800 dark:text-amber-200">⏳ ממתינים</div></div>' +
            '<div class="p-2 rounded-xl bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800"><div class="text-base font-black text-sky-700 dark:text-sky-300">' + rsvp.tent + '</div><div class="text-[10px] font-bold text-sky-800 dark:text-sky-200">👤 נציג</div></div>' +
            '<div class="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800"><div class="text-base font-black text-rose-700 dark:text-rose-300">' + rsvp.dec + '</div><div class="text-[10px] font-bold text-rose-800 dark:text-rose-200">✗ דחו</div></div>' +
          '</div>' +

          '<div class="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">' +
            '<div class="h-full bg-gradient-to-l from-emerald-500 to-teal-500 transition-all duration-300" style="width:' + pct + '%"></div>' +
          '</div>' +

          '<div class="space-y-1.5 max-h-56 overflow-y-auto custom-scrollbar pr-0.5">' + rowsHtml + '</div>' +
          '<details class="text-[11px] text-slate-500 dark:text-slate-400 pt-1">' +
            '<summary class="cursor-pointer font-bold hover:text-teal-700">החלף אירוע מקושר מאישורי ההגעה</summary>' +
            '<div class="mt-2">' + linkSelectHtml + '</div>' +
          '</details>' +
        '</div>' +

        '<button type="button" onclick="swGoToStage(\'done\', \'✅ כל סטטוסי ההגעה בוררו — המשימה הושלמה בהצלחה!\')" class="w-full py-3 px-4 rounded-2xl font-black text-sm shadow-md cursor-pointer transition ' +
          (allResolved ? 'bg-gradient-to-l from-emerald-600 to-teal-600 text-white ring-4 ring-emerald-500/20' : 'bg-emerald-600 hover:bg-emerald-700 text-white') + '">' +
          (allResolved ? '🎉 כל המוזמנים השיבו! לחץ להשלמת המשימה ✅' : '✅ סיימתי לברר סטטוסים — השלם משימה') +
        '</button>' +
      '</div>';
    }

    // DONE or DECLINED CLOSED
    var isDeclined = st === 'declined_closed';
    var linkedDoneEv = findLinkedEvent(tk, eventsList);
    return '<div class="space-y-4">' +
      '<div class="p-5 rounded-2xl text-center space-y-2 ' + (isDeclined ? 'bg-slate-100 dark:bg-slate-800/70 border border-slate-300 dark:border-slate-700' : 'bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800') + '">' +
        '<div class="text-3xl">' + (isDeclined ? '🚫' : '🎉') + '</div>' +
        '<h4 class="font-black text-base ' + (isDeclined ? 'text-slate-800 dark:text-slate-100' : 'text-emerald-900 dark:text-emerald-200') + '">' +
          (isDeclined ? 'המשימה נסגרה — עודכן שלא יכולים להגיע' : 'משימת הלו״ז הושלמה בהצלחה!') +
        '</h4>' +
        (wf.declineReason ? '<p class="text-xs text-slate-600 dark:text-slate-300">סיבה: ' + _esc(wf.declineReason) + '</p>' : '') +
        '<div class="flex flex-wrap items-center justify-center gap-2 pt-2">' +
          (linkedDoneEv ? '<button type="button" onclick="swJumpToRsvpTab(\'' + _escAttrJs(linkedDoneEv.id) + '\')" class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs cursor-pointer">🔗 צפה באישורי ההגעה</button>' : '') +
          '<button type="button" onclick="swReopenWorkflow()" class="px-4 py-2 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 font-bold text-xs cursor-pointer">↩️ פתח מחדש לטיפול</button>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  window.openScheduleWorkflowModal = function (taskId) {
    var tk = _findTaskById(taskId);
    if (!tk) return;
    var wf = ensureWorkflow(tk);
    _activeModalTaskId = tk.id;

    var host = _ensureModalHost();
    var old = document.getElementById('swTrackerModal');
    if (old) old.remove();

    var stageMeta = getStageMeta(wf.stage);
    var historyHtml = (wf.history || []).slice().reverse().map(function (h) {
      return '<div class="flex items-start gap-2 text-[11px] py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-0">' +
        '<span class="text-slate-400 font-mono shrink-0" dir="ltr">' + _esc(formatTimeStamp(h.ts)) + '</span>' +
        '<div class="min-w-0">' +
          '<div class="font-bold text-slate-800 dark:text-slate-200">' + _esc(h.label) + '</div>' +
          (h.note ? '<div class="text-slate-500 dark:text-slate-400">' + _esc(h.note) + '</div>' : '') +
        '</div>' +
      '</div>';
    }).join('');

    var wrap = document.createElement('div');
    wrap.id = 'swTrackerModal';
    wrap.className = 'fixed inset-0 z-[75] bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.innerHTML =
      '<div class="bg-white dark:bg-slate-900 rounded-3xl max-w-3xl w-full border border-indigo-200/80 dark:border-indigo-900/70 shadow-2xl overflow-hidden my-auto text-right">' +
        // Header
        '<div class="bg-gradient-to-l from-indigo-700 via-violet-700 to-slate-900 text-white px-5 py-4 space-y-2.5">' +
          '<div class="flex items-start justify-between gap-3">' +
            '<div class="min-w-0 space-y-1">' +
              '<div class="flex items-center gap-1.5 flex-wrap">' +
                '<span class="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-white/15 backdrop-blur">📅 לו״ז חדש / זימון</span>' +
                (wf.round > 1 ? '<span class="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-400/25 text-amber-200 border border-amber-300/40">🔁 סבב ' + wf.round + ' (הועבר)</span>' : '') +
                '<span class="px-2.5 py-0.5 rounded-full text-[10px] font-black ' + _stageColorClasses(stageMeta.color) + '">' + stageMeta.icon + ' ' + _esc(stageMeta.shortTitle) + '</span>' +
              '</div>' +
              '<h3 class="font-black text-lg leading-snug">' + _esc(tk.title) + '</h3>' +
            '</div>' +
            '<div class="flex items-center gap-1.5 shrink-0">' +
              '<button type="button" onclick="openNewScheduleTaskModal(\'' + _escAttrJs(tk.id) + '\')" title="ערוך פרטי זימון" class="px-2.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold cursor-pointer">✏️ ערוך</button>' +
              '<button type="button" onclick="swDeleteCurrentTask()" title="מחק משימה" class="w-8 h-8 rounded-xl bg-rose-500/30 hover:bg-rose-500/50 text-white flex items-center justify-center cursor-pointer">🗑️</button>' +
              '<button type="button" onclick="closeScheduleWorkflowModal()" title="סגור" class="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold flex items-center justify-center cursor-pointer">✕</button>' +
            '</div>' +
          '</div>' +
          '<div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-indigo-100">' +
            '<span>🎖️ <strong>' + _esc(wf.targetOfficer || '—') + '</strong>' + (wf.assistantName ? (' (עוזר/ת: ' + _esc(wf.assistantName) + ')') : '') + '</span>' +
            '<span>📅 ' + _esc(formatDateHe(wf.proposedDate)) + (wf.proposedStartTime ? (' • ' + _esc(wf.proposedStartTime) + (wf.proposedEndTime ? '–' + _esc(wf.proposedEndTime) : '')) : '') + '</span>' +
            (wf.location ? '<span>📍 ' + _esc(wf.location) + '</span>' : '') +
            (wf.source ? '<span>📨 ' + _esc(wf.source) + '</span>' : '') +
          '</div>' +
        '</div>' +

        // Stepper Strip
        '<div class="px-5 py-3.5 bg-slate-50/90 dark:bg-slate-950/60 border-b border-slate-200/80 dark:border-slate-800">' +
          _renderStepperStrip(wf) +
        '</div>' +

        // Main Action Panel
        '<div class="p-5 max-h-[60vh] overflow-y-auto custom-scrollbar space-y-4">' +
          _renderStageBody(tk) +
          (tk.notes ? '<div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300"><strong>📝 הערות:</strong> ' + _esc(tk.notes) + '</div>' : '') +
        '</div>' +

        // Footer (Undo + Gemini Copy + History)
        '<div class="px-5 py-3 bg-slate-50 dark:bg-slate-950/80 border-t border-slate-200 dark:border-slate-800 flex flex-col gap-2">' +
          '<div class="flex items-center justify-between gap-2 flex-wrap">' +
            '<div class="flex items-center gap-2 flex-wrap">' +
              (canUndo(tk) ? '<button type="button" onclick="swUndoStep()" class="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 font-bold text-xs cursor-pointer">↩️ חזור שלב אחורה</button>' : '<span class="text-[11px] text-slate-400">שלב ראשון במסלול</span>') +
              '<button type="button" onclick="swCopyWa(\'gemini_continue_prompt\')" class="px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 text-indigo-700 dark:text-indigo-200 border border-indigo-200 dark:border-indigo-800 font-bold text-xs cursor-pointer" title="העתק עדכון מובנה להמשך טיפול בג׳מיני">✨ העתק עדכון לג׳מיני</button>' +
              (wf.googleTaskId ? '<span class="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">✓ מסונכרן עם ג׳מיני</span>' : '') +
            '</div>' +
            '<button type="button" onclick="closeScheduleWorkflowModal()" class="px-4 py-1.5 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs cursor-pointer">סגור</button>' +
          '</div>' +
          '<details class="text-xs">' +
            '<summary class="cursor-pointer font-bold text-slate-500 dark:text-slate-400 hover:text-indigo-600">📜 היסטוריית שלבים (' + (wf.history || []).length + ')</summary>' +
            '<div class="mt-2 max-h-36 overflow-y-auto custom-scrollbar px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">' +
              (historyHtml || '<div class="text-slate-400 text-center py-2">אין תיעוד</div>') +
            '</div>' +
          '</details>' +
        '</div>' +
      '</div>';

    wrap.addEventListener('click', function (ev) {
      if (ev.target === wrap) window.closeScheduleWorkflowModal();
    });
    host.appendChild(wrap);
  };

  window.closeScheduleWorkflowModal = function () {
    var m = document.getElementById('swTrackerModal');
    if (m) m.remove();
    _activeModalTaskId = null;
  };

  /* --------------------------------------------------------------------------
   * C. WORKFLOW ACTIONS (Desktop)
   * -------------------------------------------------------------------------- */
  window.swGoToStage = function (toStage, label, extraOpts) {
    if (window.currentUserRole === 'viewer') return;
    var tk = _findTaskById(_activeModalTaskId);
    if (!tk) return;
    var opts = Object.assign({ label: label }, extraOpts || {});
    transitionStage(tk, toStage, opts);
    _saveAndRefreshAll(tk);
    if (toStage === 'done' && typeof _playPencilScratchSound === 'function') _playPencilScratchSound();
    window.openScheduleWorkflowModal(tk.id);
    _toast(label || 'השלב עודכן!');
  };

  window.swUndoStep = function () {
    if (window.currentUserRole === 'viewer') return;
    var tk = _findTaskById(_activeModalTaskId);
    if (!tk) return;
    if (undoLastTransition(tk)) {
      _saveAndRefreshAll(tk);
      window.openScheduleWorkflowModal(tk.id);
      _toast('↩️ הוחזר שלב אחד אחורה');
    }
  };

  window.swReopenWorkflow = function () {
    if (window.currentUserRole === 'viewer') return;
    var tk = _findTaskById(_activeModalTaskId);
    if (!tk) return;
    var wf = ensureWorkflow(tk);
    var backTo = wf.stage === 'declined_closed' ? 'cannot_move_consult' : (wf.linkedEventId ? 'rsvp_followup' : 'sent_for_approval');
    transitionStage(tk, backTo, { label: '↩️ המשימה נפתחה מחדש לטיפול' });
    _saveAndRefreshAll(tk);
    window.openScheduleWorkflowModal(tk.id);
  };

  window.swConfirmRescheduleSuccess = function () {
    if (window.currentUserRole === 'viewer') return;
    var tk = _findTaskById(_activeModalTaskId);
    if (!tk) return;
    var wf = ensureWorkflow(tk);
    var nd = _norm((document.getElementById('swReschedDate') || {}).value);
    var ns = _norm((document.getElementById('swReschedStart') || {}).value) || wf.proposedStartTime;
    var ne = _norm((document.getElementById('swReschedEnd') || {}).value) || wf.proposedEndTime;
    if (!nd) { _toast('נא לבחור תאריך חדש', 'warning'); return; }
    var oldStr = (wf.proposedDate ? formatDateShort(wf.proposedDate) : 'ללא') + ' ' + (wf.proposedStartTime || '');
    var newStr = formatDateShort(nd) + ' ' + ns;
    transitionStage(tk, 'add_to_calendar', {
      newDate: nd,
      newStartTime: ns,
      newEndTime: ne,
      label: '✅ הצלחנו להזיז מועד! עובר להכנסה ליומן',
      note: 'הוזז מ-' + oldStr + ' ל-' + newStr
    });
    _saveAndRefreshAll(tk);
    window.openScheduleWorkflowModal(tk.id);
    _toast('📅 המועד עודכן ל-' + newStr + ' — ממשיכים להכנסה ליומן!');
  };

  window.onSwDelegateSelectChange = function () {
    var sel = document.getElementById('swDelegateSelect');
    if (!sel) return;
    var opt = sel.options[sel.selectedIndex];
    var cidx = opt ? opt.getAttribute('data-cidx') : null;
    if (cidx === null || cidx === '') return;
    var c = _getContactsArr()[Number(cidx)];
    if (!c) return;
    var full = ((c.firstName || '') + ' ' + (c.lastName || '')).trim();
    var nm = document.getElementById('swDelegateNameInp');
    var an = document.getElementById('swDelegateAsstName');
    var ap = document.getElementById('swDelegateAsstPhone');
    if (nm) nm.value = c.role || full;
    if (an) an.value = c.assistant || '';
    if (ap) ap.value = c.assistantPhone || c.phone || '';
  };

  window.swConfirmDelegateLoop = function () {
    if (window.currentUserRole === 'viewer') return;
    var tk = _findTaskById(_activeModalTaskId);
    if (!tk) return;
    var wf = ensureWorkflow(tk);
    var newOff = _norm((document.getElementById('swDelegateNameInp') || {}).value);
    if (!newOff) { _toast('נא לבחור או להקליד למי להעביר את הזימון', 'warning'); return; }
    var prevOff = wf.targetOfficer || 'הבכיר';
    var matched = findContactMatch(_getContactsArr(), newOff);
    var asstN = _norm((document.getElementById('swDelegateAsstName') || {}).value) || (matched && matched.assistant ? matched.assistant : '');
    var asstP = _norm((document.getElementById('swDelegateAsstPhone') || {}).value) || (matched ? (matched.assistantPhone || matched.phone || '') : '');

    transitionStage(tk, 'sent_for_approval', {
      delegateOfficer: newOff,
      delegateEmail: matched && matched.email ? matched.email : '',
      delegatePhone: matched && matched.phone ? matched.phone : '',
      delegateAssistant: asstN,
      delegateAssistantPhone: asstP,
      label: '🔁 הזימון הועבר אל ' + newOff + ' — חוזר לשלב השליחה לעוזר (סבב ' + ((wf.round || 1) + 1) + ')',
      note: 'הועבר מ-' + prevOff + ' אל ' + newOff
    });
    _saveAndRefreshAll(tk);
    window.openScheduleWorkflowModal(tk.id);
    _toast('🔁 הזימון הועבר אל ' + newOff + ' — מתחילים סבב ' + wf.round + '!');
  };

  window.swSendDeclineWa = function () {
    var tk = _findTaskById(_activeModalTaskId);
    if (!tk) return;
    var reason = _norm((document.getElementById('swDeclineReasonInp') || {}).value);
    _openWa('', buildWhatsAppMessage('decline_notice', tk, { reason: reason }));
  };

  window.swConfirmDeclineClose = function () {
    if (window.currentUserRole === 'viewer') return;
    var tk = _findTaskById(_activeModalTaskId);
    if (!tk) return;
    var reason = _norm((document.getElementById('swDeclineReasonInp') || {}).value);
    transitionStage(tk, 'declined_closed', {
      declineReason: reason,
      label: '🚫 עודכן שלא יכולים להגיע — המשימה נסגרה',
      note: reason
    });
    _saveAndRefreshAll(tk);
    window.openScheduleWorkflowModal(tk.id);
    _toast('המשימה נסגרה (עודכן שלא יכולים)');
  };

  window.swCreateCalendarEventAndAdvance = function (stayOnRsvpStage) {
    if (window.currentUserRole === 'viewer') return;
    var tk = _findTaskById(_activeModalTaskId);
    if (!tk) return;
    var wf = ensureWorkflow(tk);
    var pDate = wf.proposedDate || _todayIso();
    var sTime = wf.proposedStartTime || '10:00';
    var eTime = wf.proposedEndTime || '11:00';
    if (eTime <= sTime) {
      var parts = sTime.split(':').map(Number);
      eTime = String(Math.min(23, (parts[0] || 10) + 1)).padStart(2, '0') + ':' + String(parts[1] || 0).padStart(2, '0');
    }
    var offset = typeof getIsraelOffsetForDate === 'function' ? getIsraelOffsetForDate(pDate, sTime) : '+02:00';
    var startIso = pDate + 'T' + sTime + ':00' + offset;
    var endIso = pDate + 'T' + eTime + ':00' + offset;

    var attendees = [];
    var seenKey = {};
    function pushAtt(email, name) {
      var em = _norm(email).toLowerCase();
      var nm = _norm(name);
      var key = em || nm.toLowerCase();
      if (!key || seenKey[key]) return;
      seenKey[key] = true;
      attendees.push({ email: em, displayName: nm || em, responseStatus: 'needsAction' });
    }

    if (wf.targetOfficerEmail) {
      pushAtt(wf.targetOfficerEmail, wf.targetOfficer);
    } else if (wf.targetOfficer) {
      var offC = findContactMatch(_getContactsArr(), wf.targetOfficer);
      if (offC && offC.email) pushAtt(offC.email, offC.role || ((offC.firstName || '') + ' ' + (offC.lastName || '')).trim());
      else pushAtt('', wf.targetOfficer);
    }
    // Special Skill Rule: קמש"חית -> always also include ע.קמש"ח from live Phonebook!
    if (isKamsachitOfficer(wf, _getContactsArr())) {
      var depC = findKamsachitDeputy(_getContactsArr());
      if (depC) {
        pushAtt(depC.email || '', depC.role || ((depC.firstName || '') + ' ' + (depC.lastName || '')).trim());
      }
    }
    (wf.invitees || []).forEach(function (inv) {
      if (inv.email) pushAtt(inv.email, inv.role || inv.name);
      else {
        var c = findContactMatch(_getContactsArr(), inv.role || inv.name);
        if (c && c.email) pushAtt(c.email, c.role || inv.name);
        else pushAtt('', inv.role || inv.name);
      }
    });
    if (window.__brigadeCalendarId) {
      attendees.push({ email: window.__brigadeCalendarId, displayName: '187 - יומן חטיבתי', responseStatus: 'accepted' });
    }

    var localId = 'ev_' + Date.now();
    var newEv = {
      id: localId,
      summary: tk.title,
      start: startIso,
      end: endIso,
      allDay: false,
      location: wf.location || '',
      description: [wf.agenda || '', wf.source ? ('גורם מזמן: ' + wf.source) : '', wf.externalParticipants ? ('גורמי חוץ: ' + wf.externalParticipants) : '', wf.targetOfficer ? ('בכיר מוביל: ' + wf.targetOfficer) : '', tk.notes || ''].filter(Boolean).join('\n'),
      category: 'meeting',
      attendees: attendees,
      htmlLink: typeof getBrigadeCalendarUrl === 'function' ? getBrigadeCalendarUrl() : ''
    };

    var evs = _getEventsArr();
    evs.unshift(newEv);
    if (typeof saveBrigadeEvents === 'function') saveBrigadeEvents(evs);

    // Sync to Google Calendar via Apps Script (fetch wrapper auto-attaches idToken!)
    var cloudUrl = typeof getCloudUrl === 'function' ? getCloudUrl() : '';
    if (cloudUrl) {
      var attEmails = attendees.map(function (a) { return a.email; }).filter(Boolean);
      fetch(cloudUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'create_event',
          summary: newEv.summary,
          start: startIso,
          end: endIso,
          allDay: false,
          location: newEv.location,
          description: newEv.description,
          attendeeEmails: attEmails
        })
      }).then(function (r) { return r.json(); }).then(function (res) {
        if (res && res.status === 'error') {
          console.warn('Schedule workflow calendar push error:', res.error);
          _toast('האירוע נשמר מקומית — שגיאה בסנכרון ליומן Google', 'warning');
          return;
        }
        if (res && res.id && res.id !== localId) {
          var liveEvs = _getEventsArr();
          var found = liveEvs.find(function (e) { return e.id === localId; });
          if (found) {
            found.id = res.id;
            if (typeof saveBrigadeEvents === 'function') saveBrigadeEvents(liveEvs);
          }
          var liveTk = _findTaskById(tk.id);
          if (liveTk && liveTk.workflow && liveTk.workflow.linkedEventId === localId) {
            liveTk.workflow.linkedEventId = res.id;
            _saveAndRefreshAll(liveTk);
            if (_activeModalTaskId && String(_activeModalTaskId) === String(tk.id)) {
              window.openScheduleWorkflowModal(tk.id);
            }
          }
        }
      }).catch(function (e) {
        console.warn('Schedule workflow calendar push notice:', e);
      });
    }

    var nextStage = stayOnRsvpStage ? 'rsvp_followup' : 'send_invites';
    transitionStage(tk, nextStage, {
      linkedEventId: localId,
      calendarAddedManual: false,
      label: '📅 האירוע הוכנס ליומן החטיבתי וקושר לאישורי הגעה',
      note: formatDateShort(pDate) + ' ' + sTime + ' (' + Math.max(0, attendees.length - (window.__brigadeCalendarId ? 1 : 0)) + ' מוזמנים)'
    });
    _saveAndRefreshAll(tk);
    if (typeof renderRsvpDashboard === 'function') renderRsvpDashboard();
    window.openScheduleWorkflowModal(tk.id);
    _toast('📅 האירוע נוסף ליומן וקושר לאישורי ההגעה!');
  };

  window.swLinkExistingEvent = function (advanceToSendInvites) {
    if (window.currentUserRole === 'viewer') return;
    var tk = _findTaskById(_activeModalTaskId);
    if (!tk) return;
    var sel = document.getElementById('swLinkExistingEvSel');
    var evId = sel ? _norm(sel.value) : '';
    if (!evId) { _toast('נא לבחור אירוע מהרשימה', 'warning'); return; }
    var ev = _getEventsArr().find(function (e) { return e.id === evId; });
    if (!ev) return;

    var wf = ensureWorkflow(tk);
    if (advanceToSendInvites) {
      transitionStage(tk, 'send_invites', {
        linkedEventId: evId,
        label: '🔗 קושר לאירוע קיים ביומן — עובר לשליחה למוזמנים',
        note: ev.summary || ''
      });
    } else {
      wf.linkedEventId = evId;
      wf.history.push({
        ts: new Date().toISOString(),
        fromStage: wf.stage,
        toStage: wf.stage,
        label: '🔗 קושר לאירוע באישורי הגעה: ' + (ev.summary || ''),
        note: '',
        snapshot: null
      });
    }
    _saveAndRefreshAll(tk);
    window.openScheduleWorkflowModal(tk.id);
    _toast('🔗 קושר לאירוע "' + (ev.summary || '') + '"!');
  };

  window.swSetAttendeeRsvpByIdx = function (attIdx, status) {
    if (window.currentUserRole === 'viewer') return;
    var tk = _findTaskById(_activeModalTaskId);
    if (!tk) return;
    var rsvp = _getLiveRsvpSummary(tk);
    if (!rsvp || !rsvp.atts || !rsvp.atts[attIdx]) return;
    var att = rsvp.atts[attIdx];
    var emails = att.emails && att.emails.length ? att.emails : [att.email || ''];
    if (typeof window.changeAttendeeStatus === 'function') {
      window.changeAttendeeStatus(rsvp.ev.id, emails, status);
    }
    if (_activeModalTaskId) {
      setTimeout(function () {
        if (_activeModalTaskId) window.openScheduleWorkflowModal(_activeModalTaskId);
        if (typeof window.renderTasks === 'function') window.renderTasks();
      }, 60);
    }
  };

  window.swJumpToRsvpTab = function (eventId) {
    window.closeScheduleWorkflowModal();
    if (typeof switchTab === 'function') switchTab('rsvp');
    setTimeout(function () {
      if (typeof selectRsvpMeeting === 'function' && eventId) {
        selectRsvpMeeting(eventId);
      } else if (typeof renderRsvpDashboard === 'function') {
        renderRsvpDashboard();
      }
      _injectRsvpLinkedBanner();
    }, 100);
  };

  window.swSendRsvpNudge = function () {
    var tk = _findTaskById(_activeModalTaskId);
    if (!tk) return;
    var rsvp = _getLiveRsvpSummary(tk);
    var pendingNames = rsvp
      ? rsvp.atts.filter(function (a) { return String(a.responseStatus || 'needsAction').toLowerCase() === 'needsAction'.toLowerCase(); }).map(function (a) { return a.role || a.name; })
      : [];
    _openWa('', buildWhatsAppMessage('rsvp_nudge', tk, { pendingNames: pendingNames }));
  };

  window.swSendWa = function (kind, target) {
    var tk = _findTaskById(_activeModalTaskId);
    if (!tk) return;
    var wf = ensureWorkflow(tk);
    var phone = '';
    if (target === 'assistant') phone = wf.assistantPhone || wf.targetOfficerPhone || '';
    else if (target === 'officer') phone = wf.targetOfficerPhone || wf.assistantPhone || '';
    var extra = {};
    if (kind === 'reschedule') {
      extra.newDate = _norm((document.getElementById('swReschedDate') || {}).value);
      extra.newStartTime = _norm((document.getElementById('swReschedStart') || {}).value);
    }
    _openWa(phone, buildWhatsAppMessage(kind, tk, extra));
  };

  window.swCopyWa = function (kind) {
    var tk = _findTaskById(_activeModalTaskId);
    if (!tk) return;
    _copyTxt(buildWhatsAppMessage(kind, tk), 'הנוסח הועתק ללוח! 📋');
  };

  window.swSendShalisha72Wa = function () {
    var tk = _findTaskById(_activeModalTaskId);
    if (!tk) return;
    var sh = findShalisha72(_getContactsArr());
    var phone = sh && sh.phone ? sh.phone : '';
    var first = sh && sh.firstName ? sh.firstName : '';
    _openWa(phone, buildWhatsAppMessage('shalisha72_post_schedule', tk, { shalishaFirstName: first }));
  };

  window.swDeleteCurrentTask = function () {
    if (window.currentUserRole === 'viewer') return;
    var tk = _findTaskById(_activeModalTaskId);
    if (!tk) return;
    var arr = _getTasksArr();
    var idx = arr.indexOf(tk);
    if (idx < 0) return;
    window.closeScheduleWorkflowModal();
    if (typeof deleteTask === 'function') deleteTask(idx);
  };

  /* --------------------------------------------------------------------------
   * D. DESKTOP KANBAN COLUMN, PIPELINE VIEW & CARDS RENDERING
   * -------------------------------------------------------------------------- */
  function _renderScheduleCardHtml(tk, compact) {
    var wf = ensureWorkflow(tk);
    var meta = getStageMeta(wf.stage);
    var pct = computeProgress(wf);
    var rsvp = _getLiveRsvpSummary(tk);
    var isConflict = meta.branch === 'conflict';
    var isDone = tk.completed;

    var borderCls = isDone
      ? 'border-r-4 border-r-emerald-500 border-slate-200 dark:border-slate-800 opacity-75 bg-slate-50/70 dark:bg-slate-900/50'
      : isConflict
        ? 'border-r-4 border-r-rose-500 border-rose-200 dark:border-rose-900/60 bg-gradient-to-b from-rose-50/40 via-white to-white dark:from-rose-950/20 dark:via-slate-900 dark:to-slate-900'
        : 'border-r-4 border-r-indigo-500 border-indigo-200/80 dark:border-indigo-900/60 bg-gradient-to-b from-indigo-50/35 via-white to-white dark:from-indigo-950/20 dark:via-slate-900 dark:to-slate-900';

    var rsvpChip = rsvp
      ? '<div class="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-teal-50/80 dark:bg-teal-950/40 border border-teal-200/80 dark:border-teal-800/60 text-[11px]">' +
          '<span class="font-bold text-teal-900 dark:text-teal-200">👥 אישורי הגעה: ✓' + rsvp.acc + ' • ⏳' + rsvp.pend + (rsvp.tent ? ' • 👤' + rsvp.tent : '') + (rsvp.dec ? ' • ✗' + rsvp.dec : '') + '</span>' +
          '<button type="button" onclick="event.stopPropagation(); swJumpToRsvpTab(\'' + _escAttrJs(rsvp.ev.id) + '\')" class="font-black text-indigo-700 dark:text-indigo-300 hover:underline cursor-pointer shrink-0">פתח ◀</button>' +
        '</div>'
      : '';

    return '<div onclick="openScheduleWorkflowModal(\'' + _escAttrJs(tk.id) + '\')" class="card-luxury rounded-2xl p-3.5 border ' + borderCls + ' shadow-sm cursor-pointer space-y-2.5 transition-all hover:shadow-md group">' +
      '<div class="flex items-start justify-between gap-2">' +
        '<div class="min-w-0 space-y-1">' +
          '<div class="flex items-center gap-1.5 flex-wrap">' +
            '<span class="px-2 py-0.5 rounded-full text-[10px] font-black border ' + _stageColorClasses(meta.color) + '">' + meta.icon + ' ' + _esc(meta.shortTitle) + '</span>' +
            (wf.round > 1 ? '<span class="px-1.5 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">🔁 סבב ' + wf.round + '</span>' : '') +
            (tk.priority === 'urgent' && !isDone ? '<span class="px-1.5 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300">🔴 דחוף</span>' : '') +
          '</div>' +
          '<h4 class="font-black text-sm ' + (isDone ? 'line-through text-slate-400' : 'text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400') + ' leading-snug">' + _esc(tk.title) + '</h4>' +
        '</div>' +
      '</div>' +

      '<div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300">' +
        '<span class="font-bold">🎖️ ' + _esc(wf.targetOfficer || '—') + '</span>' +
        (wf.proposedDate ? '<span>📅 ' + _esc(formatDateShort(wf.proposedDate)) + (wf.proposedStartTime ? ' ' + _esc(wf.proposedStartTime) : '') + '</span>' : '') +
        (wf.location && !compact ? '<span>📍 ' + _esc(wf.location) + '</span>' : '') +
      '</div>' +

      // Progress bar
      '<div class="space-y-1">' +
        '<div class="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">' +
          '<div class="h-full rounded-full transition-all duration-300 ' + (isDone ? 'bg-emerald-500' : isConflict ? 'bg-rose-500' : 'bg-indigo-500') + '" style="width:' + pct + '%"></div>' +
        '</div>' +
      '</div>' +

      rsvpChip +

      '<div class="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800/80 text-[11px]">' +
        '<span class="font-extrabold text-indigo-600 dark:text-indigo-400 flex items-center gap-1">' +
          '<span>' + (isDone ? 'צפה בסיכום' : 'התקדם בשלבים ◀') + '</span>' +
        '</span>' +
        '<span class="text-slate-400">' + pct + '%</span>' +
      '</div>' +
    '</div>';
  }

  window.setSwSubFilter = function (f) {
    _scheduleSubFilter = f || 'active';
    _renderSchedulePipelineView();
  };

  function _renderSchedulePipelineView() {
    var box = document.getElementById('tasksScheduleView');
    if (!box) return;
    var allSw = _getTasksArr().filter(isScheduleTask);
    var activeSw = allSw.filter(function (t) { return !t.completed; });
    var doneSw = allSw.filter(function (t) { return !!t.completed; });

    var cntApproval = activeSw.filter(function (t) { var s = ensureWorkflow(t).stage; return s === 'received' || s === 'sent_for_approval' || s === 'approval_decision'; }).length;
    var cntConflict = activeSw.filter(function (t) { var s = ensureWorkflow(t).stage; return s === 'conflict_choice' || s === 'reschedule_attempt' || s === 'cannot_move_consult'; }).length;
    var cntCal = activeSw.filter(function (t) { var s = ensureWorkflow(t).stage; return s === 'add_to_calendar' || s === 'send_invites'; }).length;
    var cntRsvp = activeSw.filter(function (t) { return ensureWorkflow(t).stage === 'rsvp_followup'; }).length;

    var q = (typeof taskSearchQuery === 'string' ? taskSearchQuery : '').trim().toLowerCase();
    var filtered = allSw.filter(function (t) {
      var wf = ensureWorkflow(t);
      if (_scheduleSubFilter === 'active' && t.completed) return false;
      if (_scheduleSubFilter === 'done' && !t.completed) return false;
      if (_scheduleSubFilter === 'approval' && (t.completed || !(['received', 'sent_for_approval', 'approval_decision'].indexOf(wf.stage) !== -1))) return false;
      if (_scheduleSubFilter === 'conflict' && (t.completed || !(['conflict_choice', 'reschedule_attempt', 'cannot_move_consult'].indexOf(wf.stage) !== -1))) return false;
      if (_scheduleSubFilter === 'calendar' && (t.completed || !(['add_to_calendar', 'send_invites'].indexOf(wf.stage) !== -1))) return false;
      if (_scheduleSubFilter === 'rsvp' && (t.completed || wf.stage !== 'rsvp_followup')) return false;
      if (q) {
        var hay = ((t.title || '') + ' ' + wf.targetOfficer + ' ' + wf.assistantName + ' ' + wf.source + ' ' + wf.location + ' ' + (t.notes || '')).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });

    function pill(id, label) {
      var act = _scheduleSubFilter === id;
      return '<button type="button" onclick="setSwSubFilter(\'' + id + '\')" class="px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer whitespace-nowrap ' +
        (act ? 'bg-indigo-600 text-white shadow-sm' : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:border-indigo-400') + '">' + label + '</button>';
    }

    box.innerHTML =
      '<div class="space-y-4">' +
        // Banner Header
        '<div class="rounded-3xl p-4 sm:p-5 bg-gradient-to-l from-indigo-600/10 via-violet-600/10 to-teal-500/10 dark:from-indigo-950/50 dark:via-violet-950/40 dark:to-slate-900 border border-indigo-200/80 dark:border-indigo-900/70 flex flex-col md:flex-row md:items-center justify-between gap-3">' +
          '<div class="space-y-1">' +
            '<h3 class="font-black text-base text-indigo-950 dark:text-indigo-100 flex items-center gap-2"><span>📅</span><span>עמודת מעקב לו״ז חדש וזימונים</span></h3>' +
            '<p class="text-xs text-slate-600 dark:text-slate-300">קבלת זימון ← שליחה לעוזר ומוזמנים ← אישור / הזזה / פנייה לבכיר והעברה ← הכנסה ליומן ← שליחה ← בירור סטטוס מול אישורי הגעה</p>' +
          '</div>' +
          '<div class="flex flex-wrap items-center gap-2 shrink-0">' +
            '<button type="button" id="swBtnSyncGemini" onclick="swSyncWithGeminiNow()" class="px-3.5 py-2.5 rounded-2xl bg-white dark:bg-slate-900 hover:bg-indigo-50 dark:hover:bg-slate-800 text-indigo-700 dark:text-indigo-300 border border-indigo-300 dark:border-indigo-800 font-black text-xs shadow-sm cursor-pointer flex items-center gap-1.5">✨ סנכרן עם ג׳מיני</button>' +
            '<button type="button" onclick="openNewScheduleTaskModal()" class="px-4 py-2.5 rounded-2xl bg-gradient-to-l from-indigo-600 to-violet-600 hover:opacity-95 text-white font-black text-xs shadow-lg shadow-indigo-600/25 cursor-pointer flex items-center justify-center gap-1.5">➕ הכנס משימת לו״ז חדש</button>' +
          '</div>' +
        '</div>' +

        // Stage KPI / Filter Pills
        '<div class="flex items-center gap-2 overflow-x-auto pb-1">' +
          pill('active', 'פעילים (' + activeSw.length + ')') +
          pill('approval', '📤 בדיקת אישור (' + cntApproval + ')') +
          pill('conflict', '🔀 לא מסתדר / בכיר (' + cntConflict + ')') +
          pill('calendar', '📅 יומן וזימונים (' + cntCal + ')') +
          pill('rsvp', '👥 בירור אישורי הגעה (' + cntRsvp + ')') +
          pill('done', '✅ הושלמו / נסגרו (' + doneSw.length + ')') +
          pill('all', 'הכל (' + allSw.length + ')') +
        '</div>' +

        // Cards Grid
        (filtered.length
          ? '<div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">' +
              filtered.map(function (tk) { return _renderScheduleCardHtml(tk, false); }).join('') +
            '</div>'
          : '<div class="p-10 text-center rounded-3xl bg-white/70 dark:bg-slate-900/60 border border-dashed border-indigo-300 dark:border-indigo-900 space-y-3">' +
              '<div class="text-4xl">📅</div>' +
              '<div class="font-black text-base text-slate-800 dark:text-slate-100">' + (allSw.length ? 'אין זימונים בסינון זה' : 'עדיין אין משימות לו״ז חדש במעקב') + '</div>' +
              '<p class="text-xs text-slate-500 dark:text-slate-400">הכנס זימון חדש והמערכת תלווה אותך שלב אחרי שלב עד ההכנסה ליומן ובירור אישורי ההגעה.</p>' +
              '<button type="button" onclick="openNewScheduleTaskModal()" class="px-5 py-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs shadow-md cursor-pointer">➕ הכנס לו״ז חדש ראשון</button>' +
            '</div>') +
      '</div>';
  }

  function _ensureDesktopTasksUiMounted() {
    var tasksTab = document.getElementById('tabContentTasks');
    if (!tasksTab) return false;

    // 1. Add "+ לו״ז חדש" button next to "+ משימה חדשה"
    if (!document.getElementById('btnAddScheduleTask')) {
      var addTaskBtn = tasksTab.querySelector('button[onclick="openAddTaskModal()"]');
      if (addTaskBtn && addTaskBtn.parentNode) {
        var swBtn = document.createElement('button');
        swBtn.id = 'btnAddScheduleTask';
        swBtn.type = 'button';
        swBtn.setAttribute('onclick', 'openNewScheduleTaskModal()');
        swBtn.className = 'btn-press px-3.5 py-2 rounded-xl bg-gradient-to-l from-indigo-600 to-violet-600 hover:opacity-95 text-white font-bold text-xs flex items-center gap-1.5 shadow-md shadow-indigo-600/20 transition cursor-pointer';
        swBtn.innerHTML = '<span>📅</span><span>לו״ז חדש (זימון)</span>';
        addTaskBtn.parentNode.insertBefore(swBtn, addTaskBtn.nextSibling);
      }
    }

    // 2. Add 4th view switcher button: "📅 לו״ז חדש"
    var switcher = document.getElementById('taskViewSwitcherGroup');
    if (switcher && !document.getElementById('btnTaskViewSchedule')) {
      var vBtn = document.createElement('button');
      vBtn.id = 'btnTaskViewSchedule';
      vBtn.type = 'button';
      vBtn.setAttribute('onclick', "setTaskViewMode('schedule')");
      vBtn.className = 'btn-press px-2.5 sm:px-3 py-1.5 rounded-xl font-bold text-xs flex items-center gap-1.5 transition text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer';
      vBtn.title = 'מעקב זימונים ולו״ז חדש בשלבים';
      vBtn.innerHTML = '<span>📅</span><span>לו״ז חדש</span><span id="swViewBadgeCount" class="px-1.5 py-0.5 rounded-full text-[10px] font-black bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">0</span>';
      switcher.appendChild(vBtn);
    }

    // 3. Add dedicated #tasksScheduleView container right after #tasksKanbanView
    var kanban = document.getElementById('tasksKanbanView');
    if (kanban && !document.getElementById('tasksScheduleView')) {
      var swView = document.createElement('div');
      swView.id = 'tasksScheduleView';
      swView.className = 'hidden';
      kanban.parentNode.insertBefore(swView, kanban.nextSibling);
    }

    // 4. Add dedicated 4th column in Kanban (#kanbanColScheduleWrap) at the start (RTL rightmost!)
    if (kanban && !document.getElementById('kanbanColScheduleWrap')) {
      kanban.classList.remove('md:grid-cols-3');
      kanban.classList.add('md:grid-cols-2', 'xl:grid-cols-4');
      var colWrap = document.createElement('div');
      colWrap.id = 'kanbanColScheduleWrap';
      colWrap.className = 'rounded-3xl p-4 bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-200/80 dark:border-indigo-900/60 space-y-3';
      colWrap.innerHTML =
        '<div class="flex items-center justify-between border-b border-indigo-200/60 dark:border-indigo-900/40 pb-2.5 gap-2">' +
          '<div class="flex items-center gap-2">' +
            '<span class="w-2.5 h-2.5 rounded-full bg-indigo-500"></span>' +
            '<h3 class="font-black text-sm text-indigo-900 dark:text-indigo-200">📅 לו״ז חדש (זימונים)</h3>' +
          '</div>' +
          '<div class="flex items-center gap-1.5">' +
            '<button type="button" onclick="openNewScheduleTaskModal()" class="px-2 py-0.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-black cursor-pointer" title="הכנס לו״ז חדש">+ חדש</button>' +
            '<span id="kanbanCountSchedule" class="text-xs font-black px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300 border border-indigo-300 dark:border-indigo-800">0</span>' +
          '</div>' +
        '</div>' +
        '<div id="kanbanColSchedule" class="space-y-3 min-h-[120px]"></div>';
      kanban.insertBefore(colWrap, kanban.firstChild);
    }
    return true;
  }

  /* --------------------------------------------------------------------------
   * E. BIDIRECTIONAL RSVP ("אישורי הגעה") BANNER INJECTION (Desktop)
   * -------------------------------------------------------------------------- */
  function _injectRsvpLinkedBanner() {
    var card = document.getElementById('rsvpActiveMeetingCard');
    if (!card) return;
    var old = document.getElementById('swRsvpLinkedBanner');
    if (old) old.remove();
    if (window.currentUserRole !== 'admin') return;
    if (typeof selectedRsvpEventId === 'undefined' || !selectedRsvpEventId) return;

    var linkedTasks = findTasksForEvent(_getTasksArr(), selectedRsvpEventId);
    if (!linkedTasks.length) return;
    var tk = linkedTasks.find(function (t) { return !t.completed; }) || linkedTasks[0];
    var wf = ensureWorkflow(tk);
    var meta = getStageMeta(wf.stage);

    var bar = document.createElement('div');
    bar.id = 'swRsvpLinkedBanner';
    bar.className = 'mt-3 pt-3 border-t border-indigo-200/70 dark:border-indigo-900/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-indigo-50/70 dark:bg-indigo-950/35 px-3.5 py-2.5 rounded-2xl';
    bar.innerHTML =
      '<div class="flex items-center gap-2 flex-wrap text-xs">' +
        '<span class="px-2 py-0.5 rounded-full text-[10px] font-black bg-indigo-600 text-white">📅 משימת לו״ז חדש</span>' +
        '<span class="font-black text-indigo-950 dark:text-indigo-100">' + _esc(tk.title) + '</span>' +
        '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold border ' + _stageColorClasses(meta.color) + '">' + meta.icon + ' ' + _esc(meta.shortTitle) + '</span>' +
      '</div>' +
      '<div class="flex items-center gap-1.5 shrink-0">' +
        '<button type="button" onclick="openScheduleWorkflowModal(\'' + _escAttrJs(tk.id) + '\')" class="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs shadow-sm cursor-pointer">📋 פתח מעקב שלבים</button>' +
        (!tk.completed ? '<button type="button" onclick="swQuickCompleteFromRsvp(\'' + _escAttrJs(tk.id) + '\')" class="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs shadow-sm cursor-pointer">✅ השלם משימה</button>' : '') +
      '</div>';
    card.appendChild(bar);
  }

  window.swQuickCompleteFromRsvp = function (taskId) {
    if (window.currentUserRole === 'viewer') return;
    var tk = _findTaskById(taskId);
    if (!tk) return;
    transitionStage(tk, 'done', { label: '✅ הושלם ישירות מעמודת אישורי ההגעה' });
    _saveAndRefreshAll(tk);
    if (typeof _playPencilScratchSound === 'function') _playPencilScratchSound();
    _toast('✅ משימת הלו״ז סומנה כהושלמה!');
  };

  /* --------------------------------------------------------------------------
   * E2. READ-ONLY VIEWER OPEN SCHEDULES TRACKER (Desktop Overview)
   * -------------------------------------------------------------------------- */
  var _viewerSwFilter = 'all';

  function _getViewerOpenSchedulesList() {
    // Super-Admin previewing viewer mode: project live from in-memory tasks
    if (window.__isRelashonSuperAdmin) {
      return buildPublicOpenSchedules(_getTasksArr());
    }
    if (Array.isArray(window.__viewerOpenSchedules)) {
      return window.__viewerOpenSchedules;
    }
    try {
      var cached = typeof safeStorageGet === 'function' ? safeStorageGet('relashon_viewer_open_schedules') : localStorage.getItem('relashon_viewer_open_schedules');
      if (cached) {
        var parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) {}
    return [];
  }

  window.setViewerSwFilter = function (f) {
    _viewerSwFilter = f || 'all';
    window.renderViewerOpenSchedules();
  };

  window.renderViewerOpenSchedules = function () {
    var ov = document.getElementById('tabContentOverview');
    if (!ov) return;
    var existing = document.getElementById('swViewerOverviewSection');
    if (window.currentUserRole !== 'viewer') {
      if (existing) existing.remove();
      return;
    }

    var list = _getViewerOpenSchedulesList();
    if (!existing) {
      existing = document.createElement('section');
      existing.id = 'swViewerOverviewSection';
      existing.className = 'card-luxury rounded-3xl p-4 sm:p-5 border border-indigo-200/80 dark:border-indigo-900/60 bg-gradient-to-b from-indigo-50/45 via-white to-white dark:from-indigo-950/25 dark:via-slate-900 dark:to-slate-900 shadow-sm space-y-4';
      var hero = document.getElementById('yonatanHeroCard');
      if (hero && hero.parentNode === ov) {
        ov.insertBefore(existing, hero.nextSibling);
      } else {
        ov.insertBefore(existing, ov.firstChild);
      }
    }

    var filtered = list.filter(function (item) {
      var st = item.stage || 'sent_for_approval';
      if (_viewerSwFilter === 'approval') return st === 'received' || st === 'sent_for_approval' || st === 'approval_decision';
      if (_viewerSwFilter === 'conflict') return st === 'conflict_choice' || st === 'reschedule_attempt' || st === 'cannot_move_consult';
      if (_viewerSwFilter === 'calendar') return st === 'add_to_calendar' || st === 'send_invites';
      if (_viewerSwFilter === 'rsvp') return st === 'rsvp_followup';
      return true;
    });

    function vPill(id, lbl) {
      var act = _viewerSwFilter === id;
      return '<button type="button" onclick="setViewerSwFilter(\'' + id + '\')" class="px-2.5 py-1 rounded-xl text-[11px] font-bold transition cursor-pointer whitespace-nowrap ' +
        (act ? 'bg-indigo-600 text-white shadow-sm' : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-indigo-400') + '">' + lbl + '</button>';
    }

    var eventsList = _getEventsArr();
    var cardsHtml = filtered.length
      ? '<div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">' +
          filtered.map(function (item) {
            var meta = getStageMeta(item.stage);
            var pct = computeProgress({ stage: item.stage });
            var isConflict = meta.branch === 'conflict';
            var linkedEv = item.linkedEventId ? eventsList.find(function (e) { return e && e.id === item.linkedEventId; }) : null;
            var rsvpLine = '';
            if (linkedEv && typeof unifyAttendees === 'function') {
              var atts = unifyAttendees(linkedEv.attendees);
              if (atts.length) {
                var acc = atts.filter(function (a) { return String(a.responseStatus || '').toLowerCase() === 'accepted'; }).length;
                var pend = atts.filter(function (a) { var s = String(a.responseStatus || 'needsAction').toLowerCase(); return s !== 'accepted' && s !== 'declined' && s !== 'tentative'; }).length;
                rsvpLine = '<div class="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-teal-50/80 dark:bg-teal-950/40 border border-teal-200/70 dark:border-teal-800/60 text-[11px]">' +
                  '<span class="font-bold text-teal-900 dark:text-teal-200">👥 אישורי הגעה: ✓' + acc + ' • ⏳' + pend + '</span>' +
                  '<button type="button" onclick="swJumpToRsvpTab(\'' + _escAttrJs(linkedEv.id) + '\')" class="font-black text-indigo-700 dark:text-indigo-300 hover:underline cursor-pointer shrink-0">צפה ◀</button>' +
                '</div>';
              }
            }
            var borderCls = isConflict
              ? 'border-r-4 border-r-rose-500 border-rose-200/80 dark:border-rose-900/60'
              : 'border-r-4 border-r-indigo-500 border-indigo-200/70 dark:border-indigo-900/60';

            return '<div class="rounded-2xl p-3.5 bg-white dark:bg-slate-900/90 border ' + borderCls + ' shadow-sm space-y-2.5">' +
              '<div class="flex items-center gap-1.5 flex-wrap">' +
                '<span class="px-2 py-0.5 rounded-full text-[10px] font-black border ' + _stageColorClasses(meta.color) + '">' + meta.icon + ' ' + _esc(meta.title) + '</span>' +
                (item.round > 1 ? '<span class="px-1.5 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">🔁 סבב ' + item.round + '</span>' : '') +
                (item.priority === 'urgent' ? '<span class="px-1.5 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300">🔴 דחוף</span>' : '') +
              '</div>' +
              '<h4 class="font-black text-sm text-slate-900 dark:text-white leading-snug">' + _esc(item.title) + '</h4>' +
              '<div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300">' +
                (item.targetOfficer ? '<span class="font-bold">🎖️ ' + _esc(item.targetOfficer) + '</span>' : '') +
                (item.proposedDate ? '<span>📅 ' + _esc(formatDateShort(item.proposedDate)) + (item.proposedStartTime ? (' ' + _esc(item.proposedStartTime)) : '') + '</span>' : '') +
                (item.location ? '<span>📍 ' + _esc(item.location) + '</span>' : '') +
              '</div>' +
              '<div class="pt-1">' + _renderStepperStrip({ stage: item.stage }) + '</div>' +
              '<div class="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">' +
                '<div class="h-full rounded-full ' + (isConflict ? 'bg-rose-500' : 'bg-indigo-500') + '" style="width:' + pct + '%"></div>' +
              '</div>' +
              rsvpLine +
            '</div>';
          }).join('') +
        '</div>'
      : '<div class="p-6 text-center rounded-2xl bg-white/70 dark:bg-slate-900/50 border border-dashed border-indigo-200 dark:border-indigo-900 text-xs text-slate-500 dark:text-slate-400">' +
          (list.length ? 'אין לו״זים פתוחים בסינון זה כרגע.' : '🎉 אין כרגע לו״זים פתוחים בטיפול — הכל מתואם!') +
        '</div>';

    existing.innerHTML =
      '<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">' +
        '<div class="space-y-0.5">' +
          '<div class="flex items-center gap-2 flex-wrap">' +
            '<h3 class="font-black text-base text-indigo-950 dark:text-indigo-100">📅 לו״זים פתוחים בטיפול (' + list.length + ')</h3>' +
            '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">👁️ מעקב סטטוס חי</span>' +
          '</div>' +
          '<p class="text-xs text-slate-500 dark:text-slate-400">תמונת מצב חיה של זימונים שנמצאים כעת בתיאום לשכת החטיבה ובאיזה שלב הם נמצאים</p>' +
        '</div>' +
        (list.length
          ? '<div class="flex items-center gap-1.5 overflow-x-auto pb-0.5">' +
              vPill('all', 'הכל (' + list.length + ')') +
              vPill('approval', '📤 בדיקת אישור') +
              vPill('conflict', '🔀 הזזה / בכיר') +
              vPill('calendar', '📅 יומן וזימונים') +
              vPill('rsvp', '👥 אישורי הגעה') +
            '</div>'
          : '') +
      '</div>' +
      cardsHtml;
  };

  /* --------------------------------------------------------------------------
   * F. SAFE HOOK INSTALLATION ON DESKTOP APP.JS FUNCTIONS
   * -------------------------------------------------------------------------- */
  function _installDesktopHooks() {
    if (!_isDesktopApp()) return;
    if (window.__swDesktopHooksInstalled) return;
    window.__swDesktopHooksInstalled = true;

    // 1. Hook setTaskViewMode to support 'schedule'
    if (typeof window.setTaskViewMode === 'function') {
      var origSetMode = window.setTaskViewMode;
      window.setTaskViewMode = function (mode) {
        _ensureDesktopTasksUiMounted();
        var swBtn = document.getElementById('btnTaskViewSchedule');
        var swView = document.getElementById('tasksScheduleView');
        if (mode === 'schedule') {
          window.taskViewMode = 'schedule';
          try { if (typeof safeStorageSet === 'function') safeStorageSet('relashon_task_view', 'schedule'); } catch (e) {}
          ['btnTaskViewCards', 'btnTaskViewKanban', 'btnTaskViewList'].forEach(function (id) {
            var b = document.getElementById(id);
            if (b) b.className = 'btn-press px-3 py-1.5 rounded-xl font-medium text-xs flex items-center gap-1.5 transition text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer';
          });
          if (swBtn) swBtn.className = 'btn-press px-3 py-1.5 rounded-xl font-black text-xs flex items-center gap-1.5 transition bg-indigo-600 text-white shadow-sm cursor-pointer';
          ['tasksCardsView', 'tasksKanbanView', 'tasksListView', 'tasksEmptyState'].forEach(function (id) {
            var el = document.getElementById(id);
            if (el) el.classList.add('hidden');
          });
          if (swView) swView.classList.remove('hidden');
          _renderSchedulePipelineView();
          return;
        }
        if (swBtn) swBtn.className = 'btn-press px-2.5 sm:px-3 py-1.5 rounded-xl font-bold text-xs flex items-center gap-1.5 transition text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer';
        if (swView) swView.classList.add('hidden');
        return origSetMode.apply(this, arguments);
      };
    }

    // 2. Hook renderTasks to render Kanban 4th column, Schedule view, and active badge count
    if (typeof window.renderTasks === 'function') {
      var origRenderTasks = window.renderTasks;
      window.renderTasks = function () {
        var res = origRenderTasks.apply(this, arguments);
        try {
          _ensureDesktopTasksUiMounted();
          var allTasks = _getTasksArr();
          var activeSwCount = allTasks.filter(function (t) { return isScheduleTask(t) && !t.completed; }).length;
          var badge = document.getElementById('swViewBadgeCount');
          if (badge) badge.textContent = String(activeSwCount);

          var mode = typeof taskViewMode !== 'undefined' ? taskViewMode : 'cards';
          var swView = document.getElementById('tasksScheduleView');
          var swBtn = document.getElementById('btnTaskViewSchedule');

          if (mode === 'schedule') {
            ['tasksCardsView', 'tasksKanbanView', 'tasksListView', 'tasksEmptyState'].forEach(function (id) {
              var el = document.getElementById(id);
              if (el) el.classList.add('hidden');
            });
            if (swBtn) swBtn.className = 'btn-press px-3 py-1.5 rounded-xl font-black text-xs flex items-center gap-1.5 transition bg-indigo-600 text-white shadow-sm cursor-pointer';
            if (swView) {
              swView.classList.remove('hidden');
              _renderSchedulePipelineView();
            }
          } else {
            if (swView) swView.classList.add('hidden');
          }

          // Enhance Kanban view with the dedicated "📅 לו״ז חדש (זימונים)" column
          if (mode === 'kanban') {
            var kanban = document.getElementById('tasksKanbanView');
            var emptyEl = document.getElementById('tasksEmptyState');
            if (kanban && activeSwCount > 0) {
              kanban.classList.remove('hidden');
              if (emptyEl) emptyEl.classList.add('hidden');
            }
            var q = (typeof taskSearchQuery === 'string' ? taskSearchQuery : '').trim().toLowerCase();
            var swActiveList = allTasks.filter(function (t) {
              if (!isScheduleTask(t) || t.completed) return false;
              if (!q) return true;
              var wf = ensureWorkflow(t);
              return ((t.title || '') + ' ' + wf.targetOfficer + ' ' + wf.assistantName + ' ' + (t.notes || '')).toLowerCase().indexOf(q) !== -1;
            });

            var colSw = document.getElementById('kanbanColSchedule');
            var cntSw = document.getElementById('kanbanCountSchedule');
            if (cntSw) cntSw.textContent = String(swActiveList.length);
            if (colSw) {
              colSw.innerHTML = swActiveList.length
                ? swActiveList.map(function (t) { return _renderScheduleCardHtml(t, true); }).join('')
                : '<div class="p-6 text-center text-slate-400 text-xs font-bold bg-white/50 dark:bg-slate-900/40 rounded-2xl border border-dashed border-indigo-300 dark:border-indigo-900 space-y-2">' +
                    '<div>אין משימות לו״ז חדש פתוחות</div>' +
                    '<button type="button" onclick="openNewScheduleTaskModal()" class="px-3 py-1.5 rounded-xl bg-indigo-600 text-white text-[11px] font-black cursor-pointer">➕ הכנס לו״ז חדש</button>' +
                  '</div>';
            }

            // Deduplicate: remove active schedule_invite cards from Urgent / Pending columns so they live cleanly in the Schedule column!
            ['kanbanColUrgent', 'kanbanColPending'].forEach(function (colId) {
              var colEl = document.getElementById(colId);
              if (!colEl) return;
              var removed = 0;
              var swIdSet = {};
              swActiveList.forEach(function (t) { swIdSet[allTasks.indexOf(t)] = true; });
              Array.prototype.slice.call(colEl.children).forEach(function (child) {
                var oc = child.getAttribute('onclick') || '';
                var m = oc.match(/openTaskDetailsModal\((\d+)\)/);
                if (m && swIdSet[Number(m[1])]) {
                  child.remove();
                  removed++;
                }
              });
              if (removed > 0) {
                var cntId = colId === 'kanbanColUrgent' ? 'kanbanCountUrgent' : 'kanbanCountPending';
                var cntEl = document.getElementById(cntId);
                var left = colEl.querySelectorAll('[onclick*="openTaskDetailsModal"]').length;
                if (cntEl) cntEl.textContent = String(left);
                if (left === 0) {
                  colEl.innerHTML = colId === 'kanbanColUrgent'
                    ? '<div class="p-6 text-center text-slate-400 text-xs font-bold bg-white/40 dark:bg-slate-900/40 rounded-2xl border border-dashed border-rose-300 dark:border-rose-900">אין משימות דחופות כעת</div>'
                    : '<div class="p-6 text-center text-slate-400 text-xs font-bold bg-white/40 dark:bg-slate-900/40 rounded-2xl border border-dashed border-amber-300 dark:border-amber-900">אין משימות בטיפול</div>';
                }
              }
            });
          }

          // Enhance Cards view: replace schedule_invite generic cards with rich workflow cards!
          if (mode === 'cards') {
            var cardsBox = document.getElementById('tasksListContainer');
            if (cardsBox) {
              Array.prototype.slice.call(cardsBox.children).forEach(function (child) {
                var oc = child.getAttribute('onclick') || '';
                var m = oc.match(/openTaskDetailsModal\((\d+)\)/);
                if (!m) return;
                var tk = allTasks[Number(m[1])];
                if (tk && isScheduleTask(tk)) {
                  var tmp = document.createElement('div');
                  tmp.innerHTML = _renderScheduleCardHtml(tk, false);
                  if (tmp.firstChild) cardsBox.replaceChild(tmp.firstChild, child);
                }
              });
            }
          }
        } catch (err) {
          console.warn('ScheduleWorkflow renderTasks hook warning:', err);
        }
        return res;
      };
    }

    // 3. Hook openTaskDetailsModal so clicking a schedule_invite task opens the Workflow Stepper Modal
    if (typeof window.openTaskDetailsModal === 'function') {
      var origOpenTask = window.openTaskDetailsModal;
      window.openTaskDetailsModal = function (idx) {
        var arr = _getTasksArr();
        var i = parseInt(idx, 10);
        if (!isNaN(i) && i >= 0 && i < arr.length && isScheduleTask(arr[i])) {
          window.openScheduleWorkflowModal(arr[i].id);
          return;
        }
        return origOpenTask.apply(this, arguments);
      };
    }

    // 4. Hook renderActiveRsvpMeetingCard for Bidirectional RSVP Banner
    if (typeof window.renderActiveRsvpMeetingCard === 'function') {
      var origRenderRsvpCard = window.renderActiveRsvpMeetingCard;
      window.renderActiveRsvpMeetingCard = function () {
        var r = origRenderRsvpCard.apply(this, arguments);
        try { _injectRsvpLinkedBanner(); } catch (e) {}
        return r;
      };
    }

    // 4b. Hook submitRsvpDeclineReason so declining from Step 6 refreshes the tracker modal immediately
    if (typeof window.submitRsvpDeclineReason === 'function') {
      var origSubmitDecline = window.submitRsvpDeclineReason;
      window.submitRsvpDeclineReason = function () {
        var r = origSubmitDecline.apply(this, arguments);
        if (_activeModalTaskId) {
          setTimeout(function () {
            if (_activeModalTaskId) window.openScheduleWorkflowModal(_activeModalTaskId);
            if (typeof window.renderTasks === 'function') window.renderTasks();
          }, 80);
        }
        return r;
      };
    }

    // 4c. Hook overview & role updates so Viewer Open Schedules Tracker always renders live
    if (typeof window.renderOverviewCalendarWidgets === 'function') {
      var origRenderOv = window.renderOverviewCalendarWidgets;
      window.renderOverviewCalendarWidgets = function () {
        var r = origRenderOv.apply(this, arguments);
        try { window.renderViewerOpenSchedules(); } catch (e) {}
        return r;
      };
    }
    if (typeof window.switchTab === 'function') {
      var origSwitchTab = window.switchTab;
      window.switchTab = function () {
        var r = origSwitchTab.apply(this, arguments);
        try { window.renderViewerOpenSchedules(); } catch (e) {}
        return r;
      };
    }
    setTimeout(function () { try { window.renderViewerOpenSchedules(); } catch (e) {} }, 900);

    // 5. Escape key closes workflow modals
    document.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Escape') return;
      if (document.getElementById('swCreateModal')) {
        window.closeNewScheduleTaskModal();
      } else if (document.getElementById('swTrackerModal')) {
        window.closeScheduleWorkflowModal();
      }
    });

    // 6. Optional Deep-Link (?new_schedule=1&title=...&officer=...&date=...&start=...&end=...&loc=...&source=...&ext=...&agenda=...)
    try {
      var sp = new URLSearchParams(window.location.search || '');
      if (sp.get('new_schedule')) {
        var waitAuth = setInterval(function () {
          if (window.currentUserRole !== 'admin') return;
          clearInterval(waitAuth);
          if (typeof switchTab === 'function') switchTab('tasks');
          if (typeof setTaskViewMode === 'function') setTaskViewMode('schedule');
          window.openNewScheduleTaskModal();
          setTimeout(function () {
            var setV = function (id, k) { var el = document.getElementById(id); var v = sp.get(k); if (el && v) el.value = v; };
            setV('swInTitle', 'title');
            setV('swInOfficerText', 'officer');
            setV('swInDate', 'date');
            setV('swInStartTime', 'start');
            setV('swInEndTime', 'end');
            setV('swInLocation', 'loc');
            setV('swInSource', 'source');
            setV('swInExternalParticipants', 'ext');
            setV('swInAgenda', 'agenda');
            var off = sp.get('officer');
            if (off) {
              var m = findContactMatch(_getContactsArr(), off);
              if (m) {
                var an = document.getElementById('swInAssistantName');
                var ap = document.getElementById('swInAssistantPhone');
                if (an && m.assistant) an.value = m.assistant;
                if (ap && (m.assistantPhone || m.phone)) ap.value = m.assistantPhone || m.phone;
              }
            }
            try { history.replaceState(null, '', window.location.pathname); } catch (e) {}
          }, 120);
        }, 500);
        setTimeout(function () { clearInterval(waitAuth); }, 25000);
      }
    } catch (e) {}
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { setTimeout(_installDesktopHooks, 0); });
  } else {
    setTimeout(_installDesktopHooks, 0);
  }
})();
