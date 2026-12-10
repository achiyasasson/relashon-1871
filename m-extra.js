/* ==========================================================================
   Relashon 187 — Mobile Extra Modules (v17.0.0)
   Drawer, Native-style Brigade Chat, 7 WA Templates, Global Search,
   Personal Area, Site Ideas, Access Control, Notifications, Print Brief,
   Cloud Sync, Backup/Restore, Change Password.
   ========================================================================== */

(function () {
  'use strict';
  const M = window.M;
  if (!M) return;
  const db = M.db;

  function safeAvUrl(u) {
    return typeof M.safeAvatarUrl === 'function' ? M.safeAvatarUrl(u) : '';
  }

  // ==================== 1. SLIDE-IN DRAWER ====================
  M.renderDrawerContent = function () {
    const body = document.getElementById('mDrawerBody');
    if (!body) return;
    const isAdmin = M.state.role === 'admin';
    const isSuper = M.state.isSuperAdmin === true;
    const chatUnread = M.state.chatUnreadCount || 0;
    const newIdeas = isAdmin ? M.state.siteIdeas.filter(i => i.status === 'new').length : 0;
    const pendAcc = isSuper ? M.state.accessRequests.filter(r => r.status === 'pending' || (r.status === 'approved' && r.adminRequestStatus === 'pending' && !r.adminGranted)).length : 0;

    body.innerHTML = `
      ${isSuper ? `
        <div class="m-drawer-sec">מצב תצוגה (מנהל ראשי)</div>
        <button type="button" class="m-drawer-item" data-dr="toggle-mode" style="background:${isAdmin ? 'var(--primary-soft)' : 'var(--emerald-soft)'}">
          <span class="m-drawer-item-left"><span>${isAdmin ? '👁️' : '👑'}</span><strong>${isAdmin ? 'עבור למצב צפייה' : 'חזור למצב ניהול מלא'}</strong></span>
          <span>‹</span>
        </button>` : ''}
      ${!isSuper && !isAdmin ? `
        <div class="m-drawer-sec">הרשאות</div>
        <button type="button" class="m-drawer-item" data-dr="req-admin">
          <span class="m-drawer-item-left"><span>👑</span><span>בקש כניסה למצב ניהול</span></span>
          ${M.state.myAdminRequestStatus === 'pending' ? '<span class="m-tag m-tag-amber">⏳ ממתין</span>' : '<span>‹</span>'}
        </button>` : ''}
      ${!isSuper && isAdmin ? `
        <div class="m-drawer-sec">הרשאות</div>
        <div class="m-card m-card-tight" style="margin-bottom:6px;background:var(--amber-soft);border-color:var(--amber);font-size:12.5px">
          👑 <strong>מצב ניהול זמני פעיל</strong> — ניתן על ידי המנהל הראשי
        </div>` : ''}

      <div class="m-drawer-sec">אישי ותקשורת</div>
      <button type="button" class="m-drawer-item" data-dr="personal"><span class="m-drawer-item-left"><span>👤</span><span>איזור אישי והעדפות</span></span><span>‹</span></button>
      <button type="button" class="m-drawer-item" data-dr="chat"><span class="m-drawer-item-left"><span>💬</span><span>צ׳אט חטיבתי</span></span>${chatUnread ? `<span class="m-tag m-tag-red">${chatUnread}</span>` : '<span>‹</span>'}</button>
      <button type="button" class="m-drawer-item" data-dr="ideas"><span class="m-drawer-item-left"><span>💡</span><span>רעיונות לשיפור האתר</span></span>${newIdeas ? `<span class="m-tag m-tag-amber">${newIdeas}</span>` : '<span>‹</span>'}</button>
      <button type="button" class="m-drawer-item" data-dr="pass"><span class="m-drawer-item-left"><span>🔑</span><span>החלפת סיסמת חשבון</span></span><span>‹</span></button>

      <div class="m-drawer-sec">כלים ולו״ז</div>
      <button type="button" class="m-drawer-item" data-dr="search"><span class="m-drawer-item-left"><span>🔍</span><span>חיפוש גלובלי מהיר</span></span><span>‹</span></button>
      <button type="button" class="m-drawer-item" data-dr="conflicts"><span class="m-drawer-item-left"><span>⚠️</span><span>בדיקת חפיפות בלו״ז</span></span><span>‹</span></button>
      <button type="button" class="m-drawer-item" data-dr="print"><span class="m-drawer-item-left"><span>🖨️</span><span>תדריך פיקודי להדפסה / PDF</span></span><span>‹</span></button>
      <button type="button" class="m-drawer-item" data-dr="notif"><span class="m-drawer-item-left"><span>🔔</span><span>התראות והוספה למסך הבית</span></span><span>‹</span></button>
      <button type="button" class="m-drawer-item" data-dr="update"><span class="m-drawer-item-left"><span>🚀</span><span>עדכון גרסה</span></span><span class="m-tag m-tag-blue">v${M.esc(M.version)}</span></button>
      <button type="button" class="m-drawer-item m-ops-hide" data-dr="stickies"><span class="m-drawer-item-left"><span>📌</span><span>פתקיות מהירות (Post-It)</span></span><span>‹</span></button>
      <button type="button" class="m-drawer-item m-ops-hide" data-dr="game"><span class="m-drawer-item-left"><span>🎮</span><span>משחקי חטיבה 187 (2.0)</span></span><span class="m-tag m-tag-purple">שחק</span></button>

      ${isAdmin ? `
        <div class="m-drawer-sec">ניהול לשכה (רל״ש)</div>
        <button type="button" class="m-drawer-item" data-dr="templates"><span class="m-drawer-item-left"><span>📝</span><span>תבניות WhatsApp (7)</span></span><span>‹</span></button>
        ${isSuper ? `<button type="button" class="m-drawer-item" data-dr="access"><span class="m-drawer-item-left"><span>🔐</span><span>ניהול גישות ומנהלים</span></span>${pendAcc ? `<span class="m-tag m-tag-red">${pendAcc}</span>` : '<span>‹</span>'}</button>` : ''}
        <button type="button" class="m-drawer-item" data-dr="ops"><span class="m-drawer-item-left"><span>🛡️</span><span>${M.state.operationalMode ? 'כבה מצב חמ״ל' : 'הפעל מצב חמ״ל'}</span></span><span>${M.state.operationalMode ? 'פעיל' : 'כבוי'}</span></button>
        ${isSuper ? `<button type="button" class="m-drawer-item" data-dr="cloud"><span class="m-drawer-item-left"><span>☁️</span><span>סנכרון ענן (Apps Script)</span></span><span>‹</span></button>` : ''}
        <button type="button" class="m-drawer-item" data-dr="backup"><span class="m-drawer-item-left"><span>💾</span><span>גיבוי ושחזור נתונים</span></span><span>‹</span></button>
      ` : ''}
    `;

    body.querySelectorAll('[data-dr]').forEach(btn => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.dr;
        M.closeDrawer();
        if (act === 'toggle-mode') M.toggleSuperAdminMode();
        else if (act === 'req-admin') M.openRequestAdminSheet();
        else if (act === 'personal') M.openPersonalAreaSheet();
        else if (act === 'chat') M.openChatOverlay();
        else if (act === 'ideas') M.openIdeasSheet();
        else if (act === 'search') M.openQuickSearch();
        else if (act === 'conflicts') M.openConflictsSheet();
        else if (act === 'print') M.openPrintCommandBrief('day');
        else if (act === 'notif') M.openNotifGuideSheet();
        else if (act === 'update') M.forceAppUpdate();
        else if (act === 'stickies') M.openStickyNotesSheet();
        else if (act === 'game') window.openYonatanGameModal('archery');
        else if (act === 'templates') M.switchTab('templates');
        else if (act === 'access') M.openAccessControlSheet();
        else if (act === 'ops') M.toggleOpsMode();
        else if (act === 'cloud') M.openCloudSyncSheet();
        else if (act === 'backup') M.openBackupSheet();
        else if (act === 'pass') M.openChangePasswordSheet();
      });
    });
  };

  // ==================== 2. NATIVE-STYLE BRIGADE CHAT ====================
  const chat = {
    open: false,
    rooms: [],
    activeRoomId: null,
    messages: [],
    reactions: {}, // msgId -> { email: { emoji, displayName } }
    msgLimit: 80,
    replyTo: null,
    searchQuery: '',
    roomSearch: '',
    unsubRooms: null,
    unsubGeneral: null,
    unsubMsgs: null,
    unsubReacts: [],
    wallpaper: localStorage.getItem('relashon_chat_wp') || 'classic'
  };

  function getLastReadMap() {
    try { return JSON.parse(localStorage.getItem('relashon_chat_read_v17') || '{}'); } catch (e) { return {}; }
  }
  function markRoomRead(roomId) {
    try {
      const m = getLastReadMap();
      m[roomId] = Date.now();
      localStorage.setItem('relashon_chat_read_v17', JSON.stringify(m));
    } catch (e) {}
    recomputeChatUnread();
  }
  function recomputeChatUnread() {
    const readMap = getLastReadMap();
    let count = 0;
    chat.rooms.forEach(r => {
      const upd = r.updatedAt && r.updatedAt.toMillis ? r.updatedAt.toMillis() : 0;
      const lastRead = readMap[r.id] || 0;
      if (upd > lastRead && M.normEmail(r.lastSenderEmail) !== M.state.email && (!chat.open || chat.activeRoomId !== r.id)) {
        count++;
      }
    });
    M.state.chatUnreadCount = count;
    M.updateBadges();
  }

  function roomDisplayTitle(r) {
    if (!r) return 'שיחה';
    if (r.id === 'room_general') return 'חטיבת יהונתן 187 — כללי';
    if (r.type === 'group') return r.name || 'קבוצה חטיבתית';
    const other = (r.members || []).find(em => M.normEmail(em) !== M.state.email) || '';
    const prof = M.state.profiles[other];
    if (prof && prof.displayName) return prof.displayName;
    const c = M.findContactForAttendee({ email: other });
    return c ? `${M.contactFullName(c)}${c.role ? ' (' + c.role + ')' : ''}` : (other || 'שיחה אישית');
  }

  M.initChatWatcher = function () {
    if (chat.unsubRooms) { try { chat.unsubRooms(); } catch (e) {} }
    if (chat.unsubGeneral) { try { chat.unsubGeneral(); } catch (e) {} }

    const map = new Map();
    const syncRooms = (alertNewRoom) => {
      chat.rooms = Array.from(map.values()).sort((a, b) => {
        if (a.id === 'room_general') return -1;
        if (b.id === 'room_general') return 1;
        const ta = a.updatedAt && a.updatedAt.toMillis ? a.updatedAt.toMillis() : 0;
        const tb = b.updatedAt && b.updatedAt.toMillis ? b.updatedAt.toMillis() : 0;
        return tb - ta;
      });
      recomputeChatUnread();
      if (chat.open && !chat.activeRoomId) renderChatUI();
      if (alertNewRoom && M.normEmail(alertNewRoom.lastSenderEmail) !== M.state.email && (!chat.open || chat.activeRoomId !== alertNewRoom.id)) {
        M.triggerNotification(
          `💬 ${alertNewRoom.lastSenderName || 'הודעה חדשה'} (${roomDisplayTitle(alertNewRoom)})`,
          alertNewRoom.lastMessage || '',
          () => M.openChatOverlay(alertNewRoom.id)
        );
      }
    };

    let firstGen = true;
    chat.unsubGeneral = db.collection('chat_rooms').doc('room_general').onSnapshot(doc => {
      const d = doc.exists ? Object.assign({ id: 'room_general' }, doc.data()) : { id: 'room_general', type: 'group', name: 'חטיבת יהונתן 187 — כללי' };
      const prev = map.get('room_general');
      map.set('room_general', d);
      const isNew = !firstGen && prev && d.lastMessageId && d.lastMessageId !== prev.lastMessageId;
      firstGen = false;
      syncRooms(isNew ? d : null);
    }, () => {
      map.set('room_general', { id: 'room_general', type: 'group', name: 'חטיבת יהונתן 187 — כללי' });
      syncRooms(null);
    });
    M.unsubs.push(chat.unsubGeneral);

    let firstPriv = true;
    const privQuery = db.collection('chat_rooms').where('members', 'array-contains', M.state.email);

    chat.unsubRooms = privQuery.onSnapshot(snap => {
      let newest = null;
      const liveIds = new Set(['room_general']);
      snap.forEach(doc => {
        if (doc.id === 'room_general') return;
        liveIds.add(doc.id);
        const d = Object.assign({ id: doc.id }, doc.data());
        const prev = map.get(doc.id);
        map.set(doc.id, d);
        if (!firstPriv && prev && d.lastMessageId && d.lastMessageId !== prev.lastMessageId) newest = d;
      });
      // Prune rooms that were deleted or left
      for (const existingId of Array.from(map.keys())) {
        if (!liveIds.has(existingId)) map.delete(existingId);
      }
      firstPriv = false;
      syncRooms(newest);
    }, () => {});
    M.unsubs.push(chat.unsubRooms);
  };

  function cleanupMsgListeners() {
    if (chat.unsubMsgs) { try { chat.unsubMsgs(); } catch (e) {} chat.unsubMsgs = null; }
    chat.unsubReacts.forEach(fn => { try { fn(); } catch (e) {} });
    chat.unsubReacts = [];
  }

  function enterChatRoom(roomId) {
    cleanupMsgListeners();
    chat.activeRoomId = roomId;
    chat.messages = [];
    chat.reactions = {};
    chat.replyTo = null;
    chat.searchQuery = '';
    chat.draft = '';
    chat.msgLimit = 80;
    markRoomRead(roomId);
    subscribeRoomMessages(roomId);
    renderChatUI();
  }

  M.handleChatBack = function () {
    if (chat.activeRoomId) {
      cleanupMsgListeners();
      chat.activeRoomId = null;
      chat.tray = null;
      chat.draft = '';
      renderChatUI();
      return true;
    }
    return false;
  };

  let _reactRaf = null;
  function scheduleReactionsRender() {
    if (_reactRaf) return;
    _reactRaf = requestAnimationFrame(() => {
      _reactRaf = null;
      if (chat.open && chat.activeRoomId) {
        const box = document.getElementById('mChatMsgsBox');
        const prevTop = box ? box.scrollTop : 0;
        renderChatMessagesList();
        if (box) box.scrollTop = prevTop;
      }
    });
  }

  function subscribeRoomMessages(roomId, preserveScrollForLoadMore) {
    cleanupMsgListeners();
    let initialLoad = true;
    chat.unsubMsgs = db.collection('chat_rooms').doc(roomId).collection('messages')
      .orderBy('createdAt', 'desc').limit(chat.msgLimit)
      .onSnapshot(snap => {
        const boxBefore = document.getElementById('mChatMsgsBox');
        const prevScrollH = boxBefore ? boxBefore.scrollHeight : 0;
        const prevScrollTop = boxBefore ? boxBefore.scrollTop : 0;
        const wasNearBottom = !boxBefore || (boxBefore.scrollHeight - boxBefore.scrollTop - boxBefore.clientHeight) < 120;

        const prevLastId = chat.messages.length ? chat.messages[chat.messages.length - 1].id : '';
        const list = [];
        snap.forEach(doc => list.push(Object.assign({ id: doc.id }, doc.data())));
        list.reverse();
        chat.messages = list;
        markRoomRead(roomId);
        if (!initialLoad && list.length) {
          const newestMsg = list[list.length - 1];
          if (newestMsg && newestMsg.id !== prevLastId && M.normEmail(newestMsg.senderEmail) !== M.state.email) {
            if (window.RelashonFX && typeof window.RelashonFX.triggerChatMagic === 'function') {
              window.RelashonFX.triggerChatMagic(newestMsg.text);
            }
          }
        }

        // Listen to reactions on last 25 messages (batched via RAF to avoid 25x DOM thrash!)
        chat.unsubReacts.forEach(fn => { try { fn(); } catch (e) {} });
        chat.unsubReacts = [];
        list.slice(-25).forEach(m => {
          const u = db.collection('chat_rooms').doc(roomId).collection('messages').doc(m.id).collection('reactions')
            .onSnapshot(rs => {
              const map = {};
              rs.forEach(rd => { map[rd.id] = rd.data(); });
              chat.reactions[m.id] = map;
              scheduleReactionsRender();
            }, () => {});
          chat.unsubReacts.push(u);
        });

        // Update ONLY the messages container (never destroys #mChatInput / draft!)
        if (chat.open && chat.activeRoomId === roomId) {
          const box = document.getElementById('mChatMsgsBox');
          if (!box) {
            renderChatUI();
          } else {
            renderChatMessagesList();
            if (preserveScrollForLoadMore && initialLoad && prevScrollH > 0) {
              box.scrollTop = Math.max(0, box.scrollHeight - prevScrollH + prevScrollTop);
            } else if (initialLoad || wasNearBottom) {
              box.scrollTop = box.scrollHeight;
            }
          }
        }
        initialLoad = false;
      }, err => {
        console.warn('Chat messages error:', err);
      });
  }

  function formatChatText(raw) {
    let html = M.esc(String(raw || '').trim());
    // Quote prefix "> sender: snippet\n"
    html = html.replace(/^&gt; ([^\n]+)\n/, '<div class="m-msg-quote">$1</div>');
    // Inline formatting
    html = html.replace(/\*([^*]+)\*/g, '<strong>$1</strong>');
    html = html.replace(/_([^_]+)_/g, '<em>$1</em>');
    html = html.replace(/~([^~]+)~/g, '<del>$1</del>');
    html = html.replace(/`([^`]+)`/g, '<code style="background:rgba(0,0,0,0.14);padding:1px 4px;border-radius:4px">$1</code>');
    // @mentions
    html = html.replace(/(^|\s)(@[\u0590-\u05FFa-zA-Z0-9_״"׳'-]+)/g, '$1<span style="font-weight:800;text-decoration:underline">$2</span>');
    // URLs
    html = html.replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener noreferrer" style="text-decoration:underline;color:inherit">$1</a>');
    return html;
  }

  const WA_SENDER_COLORS = ['#059669', '#2563eb', '#9333ea', '#d97706', '#dc2626', '#0891b2', '#db2777', '#4f46e5'];
  function senderColor(email) {
    let h = 0;
    const s = String(email || '');
    for (let i = 0; i < s.length; i++) h = ((h << 5) - h) + s.charCodeAt(i);
    return WA_SENDER_COLORS[Math.abs(h) % WA_SENDER_COLORS.length];
  }

  function msgDateLabel(m) {
    if (!m || !m.createdAt || !m.createdAt.toDate) return '';
    try {
      const iso = M.getEventDateIso({ start: m.createdAt.toDate().toISOString() });
      const today = M.getTodayIsoIl();
      if (iso === today) return 'היום';
      if (iso === M.addDaysIso(today, -1)) return 'אתמול';
      return M.formatHeDate(iso);
    } catch (e) { return ''; }
  }

  function renderChatMessagesList() {
    const box = document.getElementById('mChatMsgsBox');
    if (!box) return;
    const q = chat.searchQuery.trim().toLowerCase();
    const msgs = q ? chat.messages.filter(m => String(m.text || '').toLowerCase().includes(q)) : chat.messages;
    const isAdmin = M.state.role === 'admin';

    let lastDate = '';
    let lastSender = '';
    const itemsHtml = msgs.map(m => {
      const em = M.normEmail(m.senderEmail);
      const mine = em === M.state.email;
      const dLbl = msgDateLabel(m);
      let dateHtml = '';
      if (dLbl && dLbl !== lastDate) {
        dateHtml = `<div class="m-chat-date-pill">${M.esc(dLbl)}</div>`;
        lastDate = dLbl;
        lastSender = '';
      }
      const grouped = lastSender === em;
      lastSender = em;

      const ts = m.createdAt && m.createdAt.toDate ? M.formatIsoClockIl(m.createdAt.toDate().toISOString()) : '';
      const prof = M.state.profiles[em] || {};
      const avUrl = prof.avatarData || '';
      const avInit = String(m.senderName || em || '?').trim().charAt(0).toUpperCase();
      const reacts = chat.reactions[m.id] || {};
      const byEmoji = {};
      Object.entries(reacts).forEach(([rem, rd]) => {
        if (!rd || !rd.emoji) return;
        if (!byEmoji[rd.emoji]) byEmoji[rd.emoji] = { count: 0, mine: false };
        byEmoji[rd.emoji].count++;
        if (M.normEmail(rem) === M.state.email) byEmoji[rd.emoji].mine = true;
      });
      const reactHtml = Object.keys(byEmoji).length ? `
        <div class="m-msg-reactions" style="justify-content:${mine ? 'flex-start' : 'flex-end'}">
          ${Object.entries(byEmoji).map(([emj, info]) => `<button type="button" class="m-react-pill ${info.mine ? 'mine' : ''}" data-react-msg="${M.esc(m.id)}" data-react-emj="${M.esc(emj)}">${M.esc(emj)} ${info.count}</button>`).join('')}
        </div>` : '';

      const safeMsgAv = safeAvUrl(avUrl);
      const avHtml = !mine
        ? (!grouped
          ? `<div class="m-msg-mini-av" style="background:${senderColor(em)}">${safeMsgAv ? `<img src="${M.esc(safeMsgAv)}" alt="" />` : M.esc(avInit)}</div>`
          : `<div style="width:28px;flex-shrink:0"></div>`)
        : '';

      return `${dateHtml}
        <div class="m-msg-row ${mine ? 'mine' : 'other'} ${grouped ? 'grouped' : ''}">
          <div class="m-msg-wrap">
            <div class="m-msg-bubble" data-msg-tap="${M.esc(m.id)}">${!mine && !grouped ? `<div class="m-msg-sender" style="color:${senderColor(em)}">${M.esc(m.senderName || m.senderEmail)}</div>` : ''}<span class="m-msg-body-line">${formatChatText(m.text)}</span><span class="m-msg-meta"><span>${M.esc(ts)}</span>${mine ? '<span class="m-wa-ticks">✓✓</span>' : ''}</span></div>
            ${reactHtml}
          </div>
          ${avHtml}
        </div>`;
    }).join('');

    box.innerHTML = `
      ${chat.messages.length >= chat.msgLimit && chat.msgLimit < 500 ? `<button type="button" class="m-btn m-btn-soft m-btn-xs" style="align-self:center;margin-bottom:6px" id="mChatLoadMore">⬆️ טען הודעות קודמות</button>` : ''}
      ${msgs.length ? itemsHtml : `<div class="m-empty"><div class="m-empty-ico">💬</div><strong>אין הודעות עדיין</strong>שלח את ההודעה הראשונה!</div>`}
    `;

    const lm = box.querySelector('#mChatLoadMore');
    if (lm) lm.addEventListener('click', () => { chat.msgLimit = Math.min(500, chat.msgLimit + 100); subscribeRoomMessages(chat.activeRoomId, true); });

    box.querySelectorAll('[data-react-msg]').forEach(b => b.addEventListener('click', () => toggleReaction(b.dataset.reactMsg, b.dataset.reactEmj)));
    box.querySelectorAll('[data-msg-tap]').forEach(el => el.addEventListener('click', (e) => {
      if (e.target.tagName === 'A') return;
      const m = chat.messages.find(x => x.id === el.dataset.msgTap);
      if (!m) return;
      M.openSheet({
        title: 'פעולות על הודעה',
        sub: m.senderName || '',
        html: `
          <div class="m-stack">
            <div class="m-row-between" style="justify-content:space-around">
              ${['👍', '❤️', '😂', '🫡', '🔥', '🙏'].map(emj => `<button type="button" class="m-btn m-btn-soft" style="font-size:21px;min-width:44px" data-pick-emj="${emj}">${emj}</button>`).join('')}
            </div>
            <div class="m-btn-stack">
              <button type="button" class="m-btn m-btn-soft m-btn-full" id="mMsgReplyAct">↩️ השב להודעה</button>
              <button type="button" class="m-btn m-btn-soft m-btn-full" id="mMsgPinAct">📌 נעץ הודעה בשיחה</button>
              <button type="button" class="m-btn m-btn-soft m-btn-full" id="mMsgCopyAct">📋 העתק טקסט</button>
              ${isAdmin ? `<button type="button" class="m-btn m-btn-danger-soft m-btn-full" id="mMsgDelAct">🗑️ מחק לכולם (מנהל)</button>` : ''}
            </div>
          </div>`,
        onMount(body) {
          body.querySelectorAll('[data-pick-emj]').forEach(b => b.addEventListener('click', async () => { await toggleReaction(m.id, b.dataset.pickEmj); M.closeSheet(); }));
          body.querySelector('#mMsgReplyAct').addEventListener('click', () => {
            const cur = document.getElementById('mChatInput');
            if (cur) chat.draft = cur.value;
            chat.replyTo = m;
            M.closeSheet();
            renderChatUI();
          });
          body.querySelector('#mMsgCopyAct').addEventListener('click', () => { M.copyText(m.text); M.closeSheet(); });
          body.querySelector('#mMsgPinAct').addEventListener('click', async () => {
            await db.collection('chat_rooms').doc(chat.activeRoomId).set({
              pinnedMessageId: m.id,
              pinnedText: String(m.text || '').slice(0, 140),
              pinnedSender: String(m.senderName || '').slice(0, 80),
              pinnedBy: M.state.email,
              updatedAt: firebase.firestore.FieldValue.serverTimestamp()
            }, { merge: true });
            M.closeSheet();
            M.toast('ההודעה ננעצה ✓');
          });
          const del = body.querySelector('#mMsgDelAct');
          if (del) del.addEventListener('click', async () => {
            if (!(await M.confirmSheet('מחיקת הודעה', 'למחוק הודעה זו לכולם?', 'מחק לכולם', true))) return;
            await db.collection('chat_rooms').doc(chat.activeRoomId).collection('messages').doc(m.id).delete();
            M.toast('ההודעה נמחקה');
          });
        }
      });
    }));
  }

  async function toggleReaction(msgId, emoji) {
    const ref = db.collection('chat_rooms').doc(chat.activeRoomId).collection('messages').doc(msgId).collection('reactions').doc(M.state.email);
    const cur = chat.reactions[msgId] && chat.reactions[msgId][M.state.email];
    try {
      if (cur && cur.emoji === emoji) await ref.delete();
      else await ref.set({ emoji, email: M.state.email, displayName: String(M.state.displayName || '').slice(0, 100), updatedAt: firebase.firestore.FieldValue.serverTimestamp() });
    } catch (e) {}
  }

  async function sendChatMessage(rawText) {
    const clean = String(rawText || '').trim();
    if (!clean || !chat.activeRoomId) return;
    let finalText = clean;
    if (chat.replyTo) {
      const snip = String(chat.replyTo.text || '').replace(/\n/g, ' ').slice(0, 60);
      finalText = `> ${chat.replyTo.senderName || ''}: ${snip}\n${clean}`;
    }
    finalText = finalText.slice(0, 2000);
    chat.replyTo = null;

    const roomRef = db.collection('chat_rooms').doc(chat.activeRoomId);
    const msgRef = roomRef.collection('messages').doc();
    const batch = db.batch();
    batch.set(msgRef, {
      text: finalText,
      senderEmail: M.state.email,
      senderName: String(M.state.displayName || M.state.email.split('@')[0]).slice(0, 100),
      senderAvatar: '',
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    });
    batch.set(roomRef, {
      lastMessage: clean.slice(0, 160),
      lastSenderEmail: M.state.email,
      lastSenderName: String(M.state.displayName || M.state.email.split('@')[0]).slice(0, 100),
      lastMessageId: msgRef.id,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true });
    await batch.commit();
    if (window.RelashonFX && typeof window.RelashonFX.triggerChatMagic === 'function') {
      window.RelashonFX.triggerChatMagic(clean);
    }
    // Send real background FCM Web Push to other room members (server verifies messageId & derives text)
    M.sendCloudPush({
      target: 'chat',
      roomId: chat.activeRoomId,
      messageId: msgRef.id,
      tag: 'chat-' + chat.activeRoomId
    });
  }

  function renderChatUI() {
    const root = document.getElementById('mChatRoot');
    if (!root) return;
    const readMap = getLastReadMap();
    const nowMs = Date.now();

    if (!chat.activeRoomId) {
      // Authentic WhatsApp Chats List Screen
      if (!chat.roomFilter) chat.roomFilter = 'all';
      const q = chat.roomSearch.trim().toLowerCase();
      const rooms = chat.rooms.filter(r => {
        const upd = r.updatedAt && r.updatedAt.toMillis ? r.updatedAt.toMillis() : 0;
        const unread = upd > (readMap[r.id] || 0) && M.normEmail(r.lastSenderEmail) !== M.state.email;
        if (chat.roomFilter === 'unread' && !unread) return false;
        if (chat.roomFilter === 'groups' && r.id !== 'room_general' && r.type !== 'group') return false;
        if (chat.roomFilter === 'dm' && r.type !== 'dm') return false;
        if (q && !roomDisplayTitle(r).toLowerCase().includes(q) && !String(r.lastMessage || '').toLowerCase().includes(q)) return false;
        return true;
      });
      root.innerHTML = `
        <div class="m-wa-list-header">
          <span class="m-wa-brand-title">צ׳אט 187</span>
          <div class="m-row">
            <button type="button" class="m-icon-btn" id="mChatPrefsBtn" title="הגדרות וזמינות">
              <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
            </button>
            <button type="button" class="m-icon-btn" id="mChatCloseBtn" aria-label="חזור לאתר" title="חזור לאתר">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </div>
        </div>
        <div class="m-wa-search-wrap">
          <div class="m-wa-search-pill">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            <input id="mChatRoomSrch" type="search" placeholder="חפש..." value="${M.esc(chat.roomSearch)}" />
          </div>
        </div>
        <div class="m-wa-filter-chips">
          ${[['all', 'הכל'], ['unread', 'לא נקראו'], ['groups', 'קבוצות'], ['dm', 'אישי']].map(([k, l]) =>
            `<button type="button" class="m-wa-chip ${chat.roomFilter === k ? 'active' : ''}" data-wa-rf="${k}">${l}</button>`
          ).join('')}
        </div>
        <div class="m-chat-list">
          ${rooms.length ? rooms.map(r => {
            const title = roomDisplayTitle(r);
            const upd = r.updatedAt && r.updatedAt.toMillis ? r.updatedAt.toMillis() : 0;
            const lastMine = M.normEmail(r.lastSenderEmail) === M.state.email;
            const unread = upd > (readMap[r.id] || 0) && !lastMine;
            const tStr = r.updatedAt && r.updatedAt.toDate ? M.formatIsoClockIl(r.updatedAt.toDate().toISOString()) : '';
            const otherEm = r.type === 'dm' ? (r.members || []).find(e => M.normEmail(e) !== M.state.email) : '';
            const otherProf = otherEm ? M.state.profiles[otherEm] : null;
            const otherOnline = otherProf && otherProf.lastSeen && otherProf.lastSeen.toMillis && (nowMs - otherProf.lastSeen.toMillis()) < 300000;
            const safeOtherAv = otherProf ? safeAvUrl(otherProf.avatarData) : '';
            const avContent = r.id === 'room_general'
              ? '<img src="./icon-192.png" alt="" />'
              : (safeOtherAv ? `<img src="${M.esc(safeOtherAv)}" alt="" />` : (r.type === 'group' ? '👥' : M.esc(title.charAt(0))));
            return `
              <button type="button" class="m-room-item" data-open-room="${M.esc(r.id)}">
                <div class="m-rel" style="flex-shrink:0">
                  <div class="m-avatar" style="width:52px;height:52px;font-size:19px;background:${r.type === 'dm' ? senderColor(otherEm) : '#1dab61'};color:#fff">${avContent}</div>
                  ${otherOnline ? '<span style="position:absolute;bottom:1px;right:1px;width:13px;height:13px;border-radius:50%;background:#25d366;border:2px solid var(--surface)"></span>' : ''}
                </div>
                <div class="m-room-main">
                  <div class="m-row-between">
                    <strong class="m-truncate" style="font-size:16px;font-weight:700">${M.esc(title)}</strong>
                    <span class="m-subtle" style="font-size:12px;color:${unread ? '#1dab61' : ''};font-weight:${unread ? '700' : '400'}">${M.esc(tStr)}</span>
                  </div>
                  <div class="m-row-between" style="margin-top:3px">
                    <span class="m-subtle m-truncate" style="font-size:13.5px">${lastMine && r.lastMessage ? '<span class="m-wa-ticks">✓✓</span> ' : ''}${!lastMine && r.lastSenderName && r.type !== 'dm' ? M.esc(r.lastSenderName) + ': ' : ''}${M.esc(r.lastMessage || 'לחץ לפתיחת השיחה')}</span>
                    ${unread ? '<span class="m-room-unread-dot">1</span>' : ''}
                  </div>
                </div>
              </button>`;
          }).join('') : `<div class="m-empty"><div class="m-empty-ico">💬</div><strong>אין שיחות תואמות</strong></div>`}
        </div>
        <button type="button" class="m-wa-fab" id="mChatNewBtn" aria-label="שיחה חדשה" title="שיחה חדשה">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/><line x1="12" y1="8.5" x2="12" y2="14.5"/><line x1="9" y1="11.5" x2="15" y2="11.5"/></svg>
        </button>`;

      root.querySelector('#mChatCloseBtn').addEventListener('click', () => M.closeChatOverlay());
      root.querySelector('#mChatNewBtn').addEventListener('click', openNewChatSheet);
      root.querySelector('#mChatPrefsBtn').addEventListener('click', openChatSettingsSheet);
      root.querySelectorAll('[data-wa-rf]').forEach(b => b.addEventListener('click', () => { chat.roomFilter = b.dataset.waRf; renderChatUI(); }));
      const rs = root.querySelector('#mChatRoomSrch');
      if (rs) {
        let _rsT = null;
        rs.addEventListener('input', () => {
          chat.roomSearch = rs.value;
          const sPos = rs.selectionStart, ePos = rs.selectionEnd;
          clearTimeout(_rsT);
          _rsT = setTimeout(() => {
            renderChatUI();
            const el = document.getElementById('mChatRoomSrch');
            if (el) { el.focus(); try { el.setSelectionRange(sPos != null ? sPos : el.value.length, ePos != null ? ePos : el.value.length); } catch (e) {} }
          }, 110);
        });
      }
      root.querySelectorAll('[data-open-room]').forEach(b => b.addEventListener('click', () => enterChatRoom(b.dataset.openRoom)));
    } else {
      // Authentic WhatsApp Active Conversation Screen
      const room = chat.rooms.find(r => r.id === chat.activeRoomId) || { id: chat.activeRoomId };
      const title = roomDisplayTitle(room);
      const wpCls = chat.wallpaper !== 'classic' ? 'wp-' + chat.wallpaper : '';
      const onlineCount = Object.values(M.state.profiles).filter(p => p && p.lastSeen && p.lastSeen.toMillis && (nowMs - p.lastSeen.toMillis()) < 300000).length;
      const otherEm = room.type === 'dm' ? (room.members || []).find(e => M.normEmail(e) !== M.state.email) : '';
      const otherProf = otherEm ? M.state.profiles[otherEm] : null;
      const subTxt = room.id === 'room_general'
        ? `ערוץ חטיבתי • ${onlineCount} מחוברים כעת`
        : (room.type === 'dm'
          ? (otherProf && otherProf.lastSeen && otherProf.lastSeen.toMillis && (nowMs - otherProf.lastSeen.toMillis()) < 300000 ? 'מחובר/ת' : (otherProf && otherProf.statusText ? otherProf.statusText : 'לחץ לפרטי איש הקשר'))
          : `${(room.members || []).length} משתתפים • לחץ לפרטים`);

      const emojis = ['🫡', '👍', '❤️', '🔥', '✅', '😂', '🙏', '👏', '🎯', '📍', '⏰', '📞', '📋', '💪', '🎉', '⚠️'];
      const snips = ['🫡 קיבלתי, בטיפול מיידי', '✅ מאשר הגעה לדיון', '📍 בדרך לחמ״ל 187', '⏰ מתעכב בכ-10 דקות', '📞 אשמח לשיחה קצרה כשפנוי'];

      root.innerHTML = `
        <div class="m-chat-header">
          <div class="m-row" style="min-width:0;flex:1" id="mChatHeadInfoTap">
            <button type="button" class="m-icon-btn" id="mChatBackBtn" aria-label="חזרה">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
            </button>
            <div class="m-avatar" style="width:40px;height:40px;font-size:15px;background:${room.type === 'dm' ? senderColor(otherEm) : '#1dab61'};color:#fff">
              ${room.id === 'room_general' ? '<img src="./icon-192.png" alt="" />' : (otherProf && safeAvUrl(otherProf.avatarData) ? `<img src="${M.esc(safeAvUrl(otherProf.avatarData))}" alt="" />` : M.esc(title.charAt(0)))}
            </div>
            <div style="min-width:0;flex:1">
              <strong class="m-truncate" style="display:block;font-size:15.5px;font-weight:700">${M.esc(title)}</strong>
              <span class="m-subtle m-truncate" style="display:block;font-size:12px">${M.esc(subTxt)}</span>
            </div>
          </div>
          <div class="m-row">
            <button type="button" class="m-icon-btn" id="mChatToggleSrch" title="חיפוש">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            </button>
            <button type="button" class="m-icon-btn" id="mChatInfoBtn" title="פרטי שיחה">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>
            </button>
          </div>
        </div>

        ${chat.showSearch ? `
          <div style="padding:6px 10px;background:var(--surface);border-bottom:1px solid var(--border)">
            <div class="m-wa-search-pill">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
              <input id="mChatInSrch" type="search" placeholder="חפש בשיחה..." value="${M.esc(chat.searchQuery)}" />
            </div>
          </div>` : ''}

        ${room.pinnedText ? `
          <div class="m-chat-pin-bar">
            <span class="m-truncate">📌 <strong>${M.esc(room.pinnedSender || '')}:</strong> ${M.esc(room.pinnedText)}</span>
            <button type="button" class="m-icon-btn-sm" id="mChatUnpinBtn">✕</button>
          </div>` : ''}

        <div id="mChatMsgsBox" class="m-chat-messages ${wpCls}"></div>
        <button type="button" id="mChatScrollBtn" class="m-chat-scroll-btn hidden" aria-label="גלול למטה">↓</button>

        <div class="m-chat-composer">
          ${chat.replyTo ? `
            <div class="m-row-between" style="padding:7px 11px;background:var(--surface);border-radius:14px;border-right:4px solid #1dab61;font-size:12.5px;box-shadow:0 1px 3px rgba(0,0,0,0.1)">
              <span class="m-truncate">↩️ <strong>${M.esc(chat.replyTo.senderName || '')}:</strong> ${M.esc(String(chat.replyTo.text || '').slice(0, 65))}</span>
              <button type="button" class="m-icon-btn-sm" id="mChatCancelReply">✕</button>
            </div>` : ''}

          ${chat.tray === 'emoji' ? `
            <div class="m-chat-tray">
              ${emojis.map(e => `<button type="button" class="m-btn m-btn-soft m-btn-xs" style="font-size:21px;min-width:40px" data-ins-emj="${e}">${e}</button>`).join('')}
            </div>` : ''}

          ${chat.tray === 'snips' ? `
            <div class="m-chat-tray">
              ${snips.map(sn => `<button type="button" class="m-pill" data-snip="${M.esc(sn)}">${sn}</button>`).join('')}
            </div>` : ''}

          <div class="m-chat-composer-row">
            <div class="m-chat-input-box">
              <button type="button" class="m-icon-btn-sm" id="mChatEmojiToggle" title="אימוג׳ים" style="color:#667781">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/></svg>
              </button>
              <textarea id="mChatInput" class="m-chat-input" rows="1" placeholder="הודעה"></textarea>
              <button type="button" class="m-icon-btn-sm" id="mChatSnipsToggle" title="קיצורי לשכה" style="color:#667781">
                <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
              </button>
            </div>
            <button type="button" id="mChatSendBtn" class="m-wa-send-btn" aria-label="שלח">
              <svg width="21" height="21" viewBox="0 0 24 24" fill="currentColor" style="transform:scaleX(-1)"><path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/></svg>
            </button>
          </div>
        </div>
      `;

      renderChatMessagesList();
      const box = root.querySelector('#mChatMsgsBox');
      const scrollBtn = root.querySelector('#mChatScrollBtn');
      if (box && scrollBtn) {
        box.addEventListener('scroll', () => {
          const farUp = (box.scrollHeight - box.scrollTop - box.clientHeight) > 140;
          scrollBtn.classList.toggle('hidden', !farUp);
        });
        scrollBtn.addEventListener('click', () => { box.scrollTop = box.scrollHeight; });
      }

      root.querySelector('#mChatBackBtn').addEventListener('click', e => { e.stopPropagation(); M.handleChatBack(); });
      const inp = root.querySelector('#mChatInput');
      const autoResize = () => { inp.style.height = 'auto'; inp.style.height = Math.min(112, inp.scrollHeight) + 'px'; };
      if (chat.draft) { inp.value = chat.draft; autoResize(); }
      inp.addEventListener('input', () => { chat.draft = inp.value; autoResize(); });

      root.querySelector('#mChatToggleSrch').addEventListener('click', () => { chat.draft = inp.value; chat.showSearch = !chat.showSearch; if (!chat.showSearch) chat.searchQuery = ''; renderChatUI(); });
      root.querySelector('#mChatInfoBtn').addEventListener('click', () => openChatInfoSheet(room));
      root.querySelector('#mChatHeadInfoTap').addEventListener('click', () => openChatInfoSheet(room));
      const inSrch = root.querySelector('#mChatInSrch');
      if (inSrch) inSrch.addEventListener('input', () => { chat.searchQuery = inSrch.value; renderChatMessagesList(); });
      const unpin = root.querySelector('#mChatUnpinBtn');
      if (unpin) unpin.addEventListener('click', async () => {
        await db.collection('chat_rooms').doc(chat.activeRoomId).set({ pinnedMessageId: '', pinnedText: '', pinnedSender: '', pinnedBy: '', updatedAt: firebase.firestore.FieldValue.serverTimestamp() }, { merge: true });
      });
      const cr = root.querySelector('#mChatCancelReply');
      if (cr) cr.addEventListener('click', () => { chat.draft = inp.value; chat.replyTo = null; renderChatUI(); });

      root.querySelector('#mChatEmojiToggle').addEventListener('click', () => {
        chat.draft = inp.value;
        chat.tray = chat.tray === 'emoji' ? null : 'emoji';
        renderChatUI();
        const ni = document.getElementById('mChatInput'); if (ni) ni.focus();
      });
      root.querySelector('#mChatSnipsToggle').addEventListener('click', () => {
        chat.draft = inp.value;
        chat.tray = chat.tray === 'snips' ? null : 'snips';
        renderChatUI();
        const ni = document.getElementById('mChatInput'); if (ni) ni.focus();
      });

      const doSend = async () => {
        const val = inp.value;
        if (!val.trim()) return;
        inp.value = '';
        chat.draft = '';
        autoResize();
        chat.tray = null;
        try { await sendChatMessage(val); } catch (e) { M.toast('שגיאה בשליחת ההודעה'); }
      };
      root.querySelector('#mChatSendBtn').addEventListener('click', doSend);
      root.querySelectorAll('[data-ins-emj]').forEach(b => b.addEventListener('click', () => { inp.value += b.dataset.insEmj; chat.draft = inp.value; autoResize(); inp.focus(); }));
      root.querySelectorAll('[data-snip]').forEach(b => b.addEventListener('click', () => { inp.value = (inp.value ? inp.value + ' ' : '') + b.dataset.snip; chat.draft = inp.value; autoResize(); inp.focus(); }));
    }
  }

  function openNewChatSheet() {
    const users = Object.entries(M.state.profiles)
      .filter(([em]) => M.normEmail(em) !== M.state.email)
      .map(([em, p]) => ({ email: M.normEmail(em), name: p.displayName || em, statusText: p.statusText || '' }));
    M.openSheet({
      title: '➕ שיחה אישית / קבוצה חדשה',
      html: `
        <div class="m-stack">
          <div class="m-field"><label>שם קבוצה (מלא רק אם יוצרים קבוצה)</label><input id="mNewGrpName" placeholder="לדוגמה: תיאום תרגיל חטיבתי" /></div>
          <div class="m-subtle">בחר משתתף אחד לשיחה אישית, או מספר משתתפים לקבוצה:</div>
          <div class="m-stack-sm">
            ${users.length ? users.map(u => `
              <label class="m-check-row">
                <input type="checkbox" class="m-new-chat-u" value="${M.esc(u.email)}" />
                <span><strong>${M.esc(u.name)}</strong> ${u.statusText ? `<span class="m-subtle">• ${M.esc(u.statusText)}</span>` : ''}</span>
              </label>`).join('') : '<div class="m-empty">אין עדיין משתמשים נוספים מחוברים</div>'}
          </div>
        </div>`,
      footerHtml: `<button type="button" class="m-btn m-btn-primary m-btn-lg" id="mStartChatBtn">פתח שיחה</button>`,
      onMount(body, foot) {
        foot.querySelector('#mStartChatBtn').addEventListener('click', async () => {
          const picked = Array.from(body.querySelectorAll('.m-new-chat-u:checked')).map(c => c.value);
          if (!picked.length) { M.toast('בחר לפחות משתתף אחד'); return; }
          const members = Array.from(new Set([M.state.email, ...picked])).sort();
          const grpName = body.querySelector('#mNewGrpName').value.trim();
          const isGroup = members.length > 2 || !!grpName;
          const roomId = isGroup
            ? 'grp_' + Date.now()
            : 'dm_' + members.map(e => e.replace(/[^a-z0-9_@.-]/g, '_')).join('__');
          if (isGroup && !grpName) { M.toast('נא לתת שם לקבוצה'); return; }
          try {
            const ref = db.collection('chat_rooms').doc(roomId);
            const snap = await ref.get();
            if (!snap.exists) {
              await ref.set({
                members,
                type: isGroup ? 'group' : 'dm',
                name: isGroup ? grpName.slice(0, 100) : '',
                createdBy: M.state.email,
                updatedAt: firebase.firestore.FieldValue.serverTimestamp()
              });
            }
            M.closeSheet();
            enterChatRoom(roomId);
          } catch (e) { M.toast('לא ניתן ליצור שיחה: ' + (e.message || '')); }
        });
      }
    });
  }

  function openChatInfoSheet(room) {
    const now = Date.now();
    const memberEmails = room.id === 'room_general' ? Object.keys(M.state.profiles) : (room.members || []);
    const links = [];
    chat.messages.forEach(m => {
      const ms = String(m.text || '').match(/https?:\/\/[^\s]+/g);
      if (ms) ms.forEach(u => links.push(u));
    });
    M.openSheet({
      title: roomDisplayTitle(room),
      sub: `${memberEmails.length} חברים בשיחה`,
      html: `
        <div class="m-stack">
          <button type="button" class="m-btn m-btn-soft m-btn-full" id="mChatExportBtn">📥 ייצוא היסטוריית שיחה (.txt)</button>
          <div>
            <strong style="font-size:13.5px">👥 חברים וסטטוס זמינות</strong>
            <div class="m-stack-sm" style="margin-top:8px">
              ${memberEmails.map(em => {
                const p = M.state.profiles[em] || {};
                const seen = p.lastSeen && p.lastSeen.toMillis ? p.lastSeen.toMillis() : 0;
                const online = seen && (now - seen) < 300000;
                return `<div class="m-row-between" style="padding:6px 0;border-bottom:1px solid var(--border)">
                  <div><strong>${online ? '🟢 ' : '⚪ '}${M.esc(p.displayName || em)}</strong>${p.statusText ? `<div class="m-subtle">${M.esc(p.statusText)}</div>` : ''}</div>
                  <span class="m-subtle">${p.role === 'admin' ? 'רל״ש' : 'מפקד'}</span>
                </div>`;
              }).join('')}
            </div>
          </div>
          ${links.length ? `<div><strong style="font-size:13.5px">🔗 קישורים משותפים (${links.length})</strong><div class="m-stack-sm" style="margin-top:6px">${links.slice(-10).map(u => { const safe = M.safeUrl(u); return safe ? `<a class="m-truncate" href="${M.esc(safe)}" target="_blank" rel="noopener noreferrer">${M.esc(u)}</a>` : ''; }).join('')}</div></div>` : ''}
        </div>`,
      onMount(body) {
        body.querySelector('#mChatExportBtn').addEventListener('click', () => {
          const txt = chat.messages.map(m => `[${m.createdAt && m.createdAt.toDate ? m.createdAt.toDate().toLocaleString('he-IL') : ''}] ${m.senderName}: ${m.text}`).join('\n');
          const blob = new Blob([txt], { type: 'text/plain;charset=utf-8' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a'); a.href = url; a.download = 'chat-187.txt'; a.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          M.toast('השיחה יוצאה ✓');
        });
      }
    });
  }

  function openChatSettingsSheet() {
    const curStatus = (M.state.myProfile && M.state.myProfile.statusText) || '';
    M.openSheet({
      title: '⚙️ הגדרות צ׳אט וזמינות',
      html: `
        <div class="m-stack">
          <div class="m-field">
            <label>סטטוס זמינות (יופיע לחברי החטיבה)</label>
            <input id="mChatStatusInp" maxlength="60" value="${M.esc(curStatus)}" placeholder="לדוגמה: בחמ״ל / בדיון / זמין" />
            <div class="m-pills" style="margin-top:4px">
              ${['זמין', 'בדיון', 'בחמ״ל', 'בשטח'].map(st => `<button type="button" class="m-pill" data-st-chip="${st}">${st}</button>`).join('')}
            </div>
          </div>
          <div class="m-field">
            <label>רקע שיחה</label>
            <div class="m-pills">
              ${[['classic', 'קלאסי'], ['olive', 'זית 187'], ['night', 'לילה'], ['desert', 'מדברי'], ['blue', 'כחול']].map(([k, l]) =>
                `<button type="button" class="m-pill ${chat.wallpaper === k ? 'active' : ''}" data-wp="${k}">${l}</button>`
              ).join('')}
            </div>
          </div>
        </div>`,
      footerHtml: `<button type="button" class="m-btn m-btn-primary m-btn-lg" id="mChatSettingsSave">שמור הגדרות</button>`,
      onMount(body, foot) {
        const stInp = body.querySelector('#mChatStatusInp');
        body.querySelectorAll('[data-st-chip]').forEach(b => b.addEventListener('click', () => { stInp.value = b.dataset.stChip; }));
        body.querySelectorAll('[data-wp]').forEach(b => b.addEventListener('click', () => {
          chat.wallpaper = b.dataset.wp;
          try { localStorage.setItem('relashon_chat_wp', chat.wallpaper); } catch (e) {}
          body.querySelectorAll('[data-wp]').forEach(x => x.classList.toggle('active', x === b));
        }));
        foot.querySelector('#mChatSettingsSave').addEventListener('click', async () => {
          await M.upsertMyPresence({ statusText: stInp.value.trim().slice(0, 60) });
          M.closeSheet();
          M.toast('הגדרות הצ׳אט נשמרו ✓');
        });
      }
    });
  }

  M.openChatOverlay = function (roomId) {
    chat.open = true;
    document.getElementById('mChatOverlay').classList.remove('hidden');
    M.registerOverlay('chat');
    if (roomId) enterChatRoom(roomId);
    else { chat.activeRoomId = null; renderChatUI(); }
  };

  M.closeChatOverlay = function () {
    chat.open = false;
    cleanupMsgListeners();
    chat.activeRoomId = null;
    document.getElementById('mChatOverlay').classList.add('hidden');
    M.unregisterOverlay('chat');
    recomputeChatUnread();
  };

  // ==================== 3. WHATSAPP TEMPLATES TAB (ADMIN, ALL 7) ====================
  const WA_TEMPLATES = [
    { id: 't1', cat: 'invite', title: 'עדכון לו״ז ממוקד לבכיר / פ״ע', body: 'שלום {שם},\nמעדכן לגבי לו״ז {תאריך}:\n• {שעה} — {נושא} ({מיקום})\nנשמח לאישורך, לשכת 187 🫡' },
    { id: 't2', cat: 'invite', title: 'זימון למפגש הכנה / דיון רחב (מפח״ט + גדוד)', body: 'שלום לכולם,\nמוזמנים ל*{נושא}* בראשות המח״ט.\n📅 תאריך: {תאריך}\n⏰ שעה: {שעה}\n📍 מיקום: {מיקום}\nנא לאשר הגעה מול הלשכה 🫡' },
    { id: 't3', cat: 'invite', title: 'זימון הערכת מצב שבועית (הערכ״מ)', body: '📊 *זימון להערכת מצב חטיבתית שבועית*\n📅 {תאריך} | ⏰ {שעה}\n📍 {מיקום}\nנא להגיע עם כלל הנתונים המעודכנים והשקפים מוכנים. לשכת יהונתן 187 🫡' },
    { id: 't4', cat: 'remind', title: 'תזכורת לפגישה קרובה היום (שעה לפני)', body: '⏰ תזכורת קצרה: בעוד כשעה ({שעה}) מתקיים *{נושא}* ב{מיקום}.\nנשמח לראותך בזמן! לשכת 187' },
    { id: 't5', cat: 'remind', title: 'הודעת דחיית / ביטול פגישה ושינוי לו״ז', body: '🔄 *עדכון שינוי לו״ז*\nהדיון *{נושא}* שתוכנן ל-{תאריך} ({שעה}) נדחה/שונה.\nמועד מעודכן: {מיקום}.\nתודה על ההבנה — לשכת 187' },
    { id: 't6', cat: 'files', title: 'בקשת חומרים ומצגות לקראת דיון', body: '📁 שלום {שם},\nלקראת *{נושא}* ({תאריך} {שעה}), נשמח לקבל את המצגת/חומרי הרקע עד הערב.\nתודה רבה — לשכת 187 🫡' },
    { id: 't7', cat: 'files', title: 'תיאום שיחה דחופה עם המח״ט / מפקד', body: '📞 שלום {שם},\nהמח״ט מבקש לשוחח איתך בהקדם בנושא *{נושא}*.\nנא לחזור אלינו או לעדכן מתי זמין ({שעה}). לשכת 187' }
  ];

  M.renderers.templates = function (main) {
    const s = M.state;
    if (s.role !== 'admin') { M.switchTab('overview'); return; }
    const q = s.tplSearch.trim().toLowerCase();
    const list = WA_TEMPLATES.filter(t => (s.tplCategory === 'all' || t.cat === s.tplCategory) && (!q || `${t.title} ${t.body}`.toLowerCase().includes(q)));

    main.innerHTML = `
      <div class="m-stack">
        <div class="m-search-bar"><span class="m-search-ico">🔍</span><input id="mTplSrch" type="search" placeholder="חפש תבנית..." value="${M.esc(s.tplSearch)}" /></div>
        <div class="m-pills">
          ${[['all', 'הכל (7)'], ['invite', '🎯 זימונים ופ״ע'], ['remind', '⏰ תזכורות ושינויים'], ['files', '📁 חומרים ושיחות']].map(([k, l]) =>
            `<button type="button" class="m-pill ${s.tplCategory === k ? 'active' : ''}" data-tpl-cat="${k}">${l}</button>`
          ).join('')}
        </div>
        <div class="m-stack-sm">
          ${list.map(t => `
            <button type="button" class="m-card" style="text-align:right" data-open-tpl="${t.id}">
              <strong style="font-size:15px">${M.esc(t.title)}</strong>
              <p class="m-subtle" style="margin:6px 0 0;white-space:pre-line">${M.esc(t.body.slice(0, 110))}...</p>
            </button>`).join('')}
        </div>
      </div>`;

    const sr = main.querySelector('#mTplSrch');
    if (sr) {
      let _tplT = null;
      sr.addEventListener('input', () => {
        s.tplSearch = sr.value;
        const sPos = sr.selectionStart, ePos = sr.selectionEnd;
        clearTimeout(_tplT);
        _tplT = setTimeout(() => {
          M.renderCurrentView();
          const el = document.getElementById('mTplSrch');
          if (el) { el.focus(); try { el.setSelectionRange(sPos != null ? sPos : el.value.length, ePos != null ? ePos : el.value.length); } catch (e) {} }
        }, 110);
      });
    }
    main.querySelectorAll('[data-tpl-cat]').forEach(b => b.addEventListener('click', () => { s.tplCategory = b.dataset.tplCat; M.renderCurrentView(); }));
    main.querySelectorAll('[data-open-tpl]').forEach(b => b.addEventListener('click', () => {
      const tpl = WA_TEMPLATES.find(x => x.id === b.dataset.openTpl);
      if (!tpl) return;
      const today = M.formatHeShort(M.getTodayIsoIl());
      M.openSheet({
        title: tpl.title,
        html: `
          <div class="m-form-stack">
            <div class="m-field">
              <label>בחר נמען מהאלפון (אופציונלי)</label>
              <select id="mTplContact">
                <option value="">— שליחה כללית —</option>
                ${s.contacts.map((c, i) => `<option value="${i}">${M.esc(c.role ? c.role + ' — ' : '')}${M.esc(M.contactFullName(c))}</option>`).join('')}
              </select>
            </div>
            <div class="m-form-grid-2">
              <div class="m-field"><label>נושא</label><input id="mTplTopic" value="דיון חטיבתי" /></div>
              <div class="m-field"><label>תאריך</label><input id="mTplDate" value="${M.esc(today)}" /></div>
            </div>
            <div class="m-form-grid-2">
              <div class="m-field"><label>שעה</label><input id="mTplTime" value="10:00" /></div>
              <div class="m-field"><label>מיקום / מועד חלופי</label><input id="mTplLoc" value="חדר דיונים 187" /></div>
            </div>
            <div class="m-field"><label>תצוגה מקדימה (ניתנת לעריכה)</label><textarea id="mTplPreview" rows="6"></textarea></div>
          </div>`,
        footerHtml: `<button type="button" class="m-btn m-btn-soft" id="mTplCopy">📋 העתק</button><button type="button" class="m-btn m-btn-emerald" id="mTplSend">💬 שלח</button><button type="button" class="m-btn m-btn-amber-soft hidden" id="mTplSendAst">👤 לעוזרת</button>`,
        onMount(body, foot) {
          const sel = body.querySelector('#mTplContact');
          const top = body.querySelector('#mTplTopic');
          const dt = body.querySelector('#mTplDate');
          const tm = body.querySelector('#mTplTime');
          const lc = body.querySelector('#mTplLoc');
          const prev = body.querySelector('#mTplPreview');
          const astBtn = foot.querySelector('#mTplSendAst');
          const rebuild = () => {
            const c = sel.value !== '' ? s.contacts[Number(sel.value)] : null;
            const name = c ? M.contactFullName(c) : 'מפקד';
            prev.value = tpl.body
              .replace(/\{שם\}/g, name)
              .replace(/\{נושא\}/g, top.value)
              .replace(/\{תאריך\}/g, dt.value)
              .replace(/\{שעה\}/g, tm.value)
              .replace(/\{מיקום\}/g, lc.value);
            astBtn.classList.toggle('hidden', !(c && c.assistantPhone));
          };
          [top, dt, tm, lc].forEach(el => el.addEventListener('input', rebuild));
          sel.addEventListener('change', rebuild);
          rebuild();
          foot.querySelector('#mTplCopy').addEventListener('click', () => M.copyText(prev.value));
          foot.querySelector('#mTplSend').addEventListener('click', () => {
            const c = sel.value !== '' ? s.contacts[Number(sel.value)] : null;
            window.open(M.waUrl(c ? c.phone : '', prev.value), '_blank', 'noopener,noreferrer');
          });
          astBtn.addEventListener('click', () => {
            const c = sel.value !== '' ? s.contacts[Number(sel.value)] : null;
            if (c && c.assistantPhone) window.open(M.waUrl(c.assistantPhone, prev.value), '_blank', 'noopener,noreferrer');
          });
        }
      });
    }));
  };

  // ==================== 4. GLOBAL QUICK SEARCH ====================
  M.openQuickSearch = function () {
    const isAdmin = M.state.role === 'admin';
    M.openSheet({
      title: '🔍 חיפוש מהיר בכל המערכת',
      html: `
        <div class="m-stack">
          <div class="m-search-bar"><span class="m-search-ico">🔍</span><input id="mQsInput" type="search" placeholder="חפש מפקד, אירוע${isAdmin ? ', משימה' : ''}..." autofocus /></div>
          <div id="mQsResults" class="m-stack-sm"></div>
        </div>`,
      onMount(body) {
        const inp = body.querySelector('#mQsInput');
        const res = body.querySelector('#mQsResults');
        const render = () => {
          const q = inp.value.trim().toLowerCase();
          const contacts = M.state.contacts.filter(c => !q || `${c.role} ${c.firstName} ${c.lastName} ${c.phone}`.toLowerCase().includes(q)).slice(0, 5);
          const today = M.getTodayIsoIl();
          const events = M.state.events.filter(ev => {
            if (!q) return M.getEventDateIso(ev) >= today;
            return `${ev.summary || ''} ${ev.location || ''} ${ev.description || ''}`.toLowerCase().includes(q);
          }).sort((a, b) => String(a.start).localeCompare(String(b.start))).slice(0, 5);
          const tasks = isAdmin ? M.state.tasks.filter(t => !t.completed && (!q || `${t.title} ${t.assignee}`.toLowerCase().includes(q))).slice(0, 5) : [];

          res.innerHTML = `
            ${contacts.length ? `<div class="m-subtle" style="font-weight:800">📒 אלפון</div>` + contacts.map(c => {
              const red = !isAdmin && (c.redacted || M.isSeniorContact(c));
              return `<div class="m-card m-card-tight m-row-between">
                <div><strong>${M.esc(M.contactFullName(c))}</strong><div class="m-subtle">${M.esc(c.role)}</div></div>
                ${!red && c.phone ? `<div class="m-row"><a class="m-btn m-btn-primary-soft m-btn-xs" href="tel:${M.esc(M.normPhone(c.phone))}" aria-label="התקשר">📞</a><a class="m-btn m-btn-emerald-soft m-btn-xs" href="${M.esc(M.waUrl(c.phone))}" target="_blank" rel="noopener noreferrer" aria-label="וואטסאפ">💬</a></div>` : ''}
              </div>`;
            }).join('') : ''}

            ${events.length ? `<div class="m-subtle" style="font-weight:800;margin-top:6px">📅 אירועים</div>` + events.map(ev => `
              <button type="button" class="m-card m-card-tight" style="text-align:right" data-qs-ev="${M.esc(ev.id)}">
                <strong>${M.esc(ev.summary)}</strong>
                <div class="m-subtle">${M.esc(M.formatHeShort(M.getEventDateIso(ev)))} • ${M.esc(M.formatIsoClockIl(ev.start))}</div>
              </button>`).join('') : ''}

            ${tasks.length ? `<div class="m-subtle" style="font-weight:800;margin-top:6px">✅ משימות</div>` + tasks.map(t => `
              <button type="button" class="m-card m-card-tight" style="text-align:right" data-qs-tk="${M.esc(t.id)}">
                <strong>${M.esc(t.title)}</strong>
                <div class="m-subtle">${M.esc(t.assignee || '')}</div>
              </button>`).join('') : ''}

            <div class="m-subtle" style="font-weight:800;margin-top:6px">⚡ פעולות מהירות</div>
            ${q === '187' ? `<button type="button" class="m-btn m-btn-emerald m-btn-full" id="mQsSecret187">🟢 קוד סודי 187 — הפעל/כבה מצב רדאר טקטי 🛡️</button>` : ''}
            <button type="button" class="m-btn m-btn-soft m-btn-full" id="mQsPrint">🖨️ הפקת תדריך יומי להדפסה / PDF</button>
            <button type="button" class="m-btn m-btn-soft m-btn-full" id="mQsConf">⚠️ בדיקת חפיפות בלו״ז הקרוב</button>
          `;

          res.querySelectorAll('[data-qs-ev]').forEach(b => b.addEventListener('click', () => M.openEventSheet(b.dataset.qsEv)));
          res.querySelectorAll('[data-qs-tk]').forEach(b => b.addEventListener('click', () => {
            const tk = M.state.tasks.find(x => String(x.id) === String(b.dataset.qsTk));
            const WF = window.RelashonScheduleWF;
            if (tk && WF && WF.isScheduleTask(tk) && M.openScheduleWorkflowSheet) {
              M.openScheduleWorkflowSheet(tk.id);
            } else {
              M.openTaskEditSheet(b.dataset.qsTk);
            }
          }));
          const s187 = res.querySelector('#mQsSecret187');
          if (s187) s187.addEventListener('click', () => { M.closeSheet(); window.RelashonFX && window.RelashonFX.toggleRadarMode(); });
          res.querySelector('#mQsPrint').addEventListener('click', () => { M.closeSheet(); M.openPrintCommandBrief('day'); });
          res.querySelector('#mQsConf').addEventListener('click', () => M.openConflictsSheet());
        };
        inp.addEventListener('input', render);
        render();
        setTimeout(() => inp.focus(), 80);
      }
    });
  };

  // ==================== 5. PERSONAL AREA SHEET ====================
  M.openPersonalAreaSheet = function () {
    let tab = 'profile';
    const render = () => {
      const myC = M.findMyContact();
      const prof = M.state.myProfile || {};
      const today = M.getTodayIsoIl();
      const myEvs = M.state.events.filter(ev => {
        if (M.getEventDateIso(ev) < today) return false;
        return M.unifyAttendees(ev).some(a => a.emails.includes(M.state.email) || (myC && a.contact === myC));
      }).sort((a, b) => String(a.start).localeCompare(String(b.start))).slice(0, 15);

      let pane = '';
      if (tab === 'profile') {
        const hsArch = localStorage.getItem('relashon_hs_archery') || '0';
        const hsDef = localStorage.getItem('relashon_hs_defense') || '0';
        const muted = localStorage.getItem('relashon_sound_muted') === 'true';
        const notifOn = localStorage.getItem('relashon_notif_enabled') !== 'false';
        pane = `
          <div class="m-form-stack">
            <div class="m-row" style="justify-content:center;gap:14px">
              <div class="m-avatar" style="width:68px;height:68px;font-size:26px" id="mPaAvPreview">
                ${safeAvUrl(prof.avatarData) ? `<img src="${M.esc(safeAvUrl(prof.avatarData))}" alt="" />` : M.esc((M.state.displayName || 'U').charAt(0))}
              </div>
              <div class="m-btn-stack">
                <label class="m-btn m-btn-primary-soft m-btn-sm">📷 העלה תמונה<input type="file" id="mPaAvFile" accept="image/*" hidden /></label>
                ${prof.avatarData ? `<button type="button" class="m-btn m-btn-ghost m-btn-xs" id="mPaAvRemove">הסר תמונה</button>` : ''}
              </div>
            </div>
            <div class="m-field"><label>שם תצוגה</label><input id="mPaName" maxlength="100" value="${M.esc(M.state.displayName)}" /></div>
            <div class="m-field"><label>סטטוס זמינות</label><input id="mPaStatus" maxlength="60" value="${M.esc(prof.statusText || '')}" placeholder="זמין / בחמ״ל / בדיון" /></div>
            <button type="button" class="m-btn m-btn-primary m-btn-full" id="mPaSaveProf">💾 שמור פרופיל</button>

            <label class="m-check-row"><input type="checkbox" id="mPaDark" ${document.documentElement.classList.contains('dark') ? 'checked' : ''} /><span>🌙 מצב כהה</span></label>
            <label class="m-check-row"><input type="checkbox" id="mPaWarm" ${window.RelashonFX && window.RelashonFX.isWarmNightOn() ? 'checked' : ''} /><span>🕯️ תאורה חמה לעיניים (מצב לילה)</span></label>
            <label class="m-check-row"><input type="checkbox" id="mPaNotif" ${notifOn ? 'checked' : ''} /><span>🔔 התראות חיות</span></label>
            <label class="m-check-row"><input type="checkbox" id="mPaMute" ${muted ? 'checked' : ''} /><span>🔇 השתק צלילים</span></label>
            <label class="m-check-row"><input type="checkbox" id="mPaTicker" ${localStorage.getItem('relashon_show_ticker') !== 'false' ? 'checked' : ''} /><span>📰 הצג פס עדכונים רץ במסך הבית</span></label>

            <div class="m-card m-card-tight m-ops-hide">
              <div class="m-row-between">
                <strong>🎮 שיאי משחקי חטיבה 187</strong>
                <button type="button" class="m-btn m-btn-amber-soft m-btn-xs" id="mPaOpenLb">🏆 טבלת אלופים</button>
              </div>
              <div class="m-row-between m-subtle" style="margin-top:6px">
                <span>🎯 קשת יהונתן: <strong>${M.esc(hsArch)}</strong></span>
                <span>🛡️ הגן על המגן: <strong>${M.esc(hsDef)}</strong></span>
              </div>
            </div>
          </div>`;
      } else if (tab === 'schedule') {
        pane = myEvs.length ? `<div class="m-stack-sm">${myEvs.map(ev => {
          const hit = M.unifyAttendees(ev).find(a => a.emails.includes(M.state.email) || (myC && a.contact === myC));
          const st = hit ? hit.status : 'needsAction';
          return `<div class="m-card m-card-tight m-row-between">
            <div>
              <strong>${M.esc(ev.summary)}</strong>
              <div class="m-subtle">${M.esc(M.formatHeShort(M.getEventDateIso(ev)))} • ${M.esc(M.formatIsoClockIl(ev.start))}</div>
            </div>
            <div class="m-row">
              <span class="m-tag ${st === 'accepted' ? 'm-tag-emerald' : st === 'needsAction' ? 'm-tag-gray' : 'm-tag-red'}">${st === 'accepted' ? '✓' : st === 'needsAction' ? '⏳' : '✗'}</span>
              ${M.state.role !== 'admin' ? `<button type="button" class="m-btn m-btn-primary-soft m-btn-xs" data-pa-req="${M.esc(ev.id)}">בקש שינוי</button>` : ''}
            </div>
          </div>`;
        }).join('')}</div>` : `<div class="m-empty">אין דיונים קרובים המשויכים למייל שלך</div>`;
      } else {
        pane = `
          <div class="m-stack">
            ${myC ? `<div class="m-card m-stack-sm">
              <strong>${M.esc(M.contactFullName(myC))}</strong>
              <div class="m-subtle">${M.esc(myC.role)}</div>
              ${myC.phone ? `<div>📞 ${M.esc(myC.phone)}</div>` : ''}
              ${myC.email ? `<div class="m-subtle">✉️ ${M.esc(myC.email)}</div>` : ''}
            </div>` : `<div class="m-card m-subtle">לא נמצאה התאמה אוטומטית באלפון למייל ${M.esc(M.state.email)}</div>`}
            <div class="m-card m-form-stack">
              <strong>✏️ בקשת עדכון פרטי אלפון מהרל״ש</strong>
              <div class="m-field"><label>מה צריך לעדכן? (טלפון, תפקיד, מייל, עוזרת...)</label><textarea id="mPaUpdTxt" rows="3" placeholder="פרט את העדכון המבוקש..."></textarea></div>
              <button type="button" class="m-btn m-btn-primary m-btn-full" id="mPaUpdSend">שלח בקשה לרל״ש</button>
            </div>
          </div>`;
      }

      M.openSheet({
        title: '👤 איזור אישי',
        sub: M.state.email,
        html: `
          <div class="m-stack">
            <div class="m-segment">
              <button type="button" class="m-segment-btn ${tab === 'profile' ? 'active' : ''}" data-pa-t="profile">פרופיל</button>
              <button type="button" class="m-segment-btn ${tab === 'schedule' ? 'active' : ''}" data-pa-t="schedule">📅 הלו״ז שלי</button>
              <button type="button" class="m-segment-btn ${tab === 'card' ? 'active' : ''}" data-pa-t="card">🪪 הכרטיס שלי</button>
            </div>
            ${pane}
          </div>`,
        onMount(body) {
          body.querySelectorAll('[data-pa-t]').forEach(b => b.addEventListener('click', () => { tab = b.dataset.paT; render(); }));
          if (tab === 'profile') {
            body.querySelector('#mPaSaveProf').addEventListener('click', async () => {
              const nm = body.querySelector('#mPaName').value.trim();
              const st = body.querySelector('#mPaStatus').value.trim();
              if (nm) M.state.displayName = nm;
              await M.upsertMyPresence({ displayName: nm.slice(0, 100), statusText: st.slice(0, 60) });
              M.refreshUserHeader();
              M.toast('הפרופיל עודכן ✓');
            });
            body.querySelector('#mPaDark').addEventListener('change', () => M.toggleDarkMode());
            const paWarm = body.querySelector('#mPaWarm');
            if (paWarm) paWarm.addEventListener('change', e => { if (window.RelashonFX) { window.RelashonFX.toggleWarmNight(e.target.checked); M.renderCurrentView(); } });
            body.querySelector('#mPaNotif').addEventListener('change', e => localStorage.setItem('relashon_notif_enabled', e.target.checked ? 'true' : 'false'));
            body.querySelector('#mPaMute').addEventListener('change', e => localStorage.setItem('relashon_sound_muted', e.target.checked ? 'true' : 'false'));
            body.querySelector('#mPaTicker').addEventListener('change', e => { localStorage.setItem('relashon_show_ticker', e.target.checked ? 'true' : 'false'); M.renderCurrentView(); });
            const paLb = body.querySelector('#mPaOpenLb');
            if (paLb) paLb.addEventListener('click', () => { M.closeSheet(); window.RelashonFX && window.RelashonFX.openLeaderboardModal(); });
            const avFile = body.querySelector('#mPaAvFile');
            avFile.addEventListener('change', () => {
              const f = avFile.files && avFile.files[0];
              avFile.value = '';
              if (!f) return;
              if (f.type && !f.type.startsWith('image/')) { M.toast('יש לבחור קובץ תמונה בלבד'); return; }
              if (f.size > 8 * 1024 * 1024) { M.toast('התמונה גדולה מדי (מקסימום 8MB)'); return; }
              const img = new Image();
              const url = URL.createObjectURL(f);
              img.onerror = () => {
                URL.revokeObjectURL(url);
                M.toast('לא ניתן לטעון קובץ תמונה זה');
              };
              img.onload = async () => {
                const c = document.createElement('canvas'); c.width = 160; c.height = 160;
                const ctx = c.getContext('2d');
                const side = Math.min(img.width, img.height);
                ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 160, 160);
                URL.revokeObjectURL(url);
                const dataUrl = c.toDataURL('image/jpeg', 0.8);
                await M.upsertMyPresence({ avatarData: dataUrl });
                M.toast('תמונת הפרופיל עודכנה ✓');
                render();
              };
              img.src = url;
            });
            const avRm = body.querySelector('#mPaAvRemove');
            if (avRm) avRm.addEventListener('click', async () => { await M.upsertMyPresence({ avatarData: '' }); M.toast('התמונה הוסרה'); render(); });
          } else if (tab === 'schedule') {
            body.querySelectorAll('[data-pa-req]').forEach(b => b.addEventListener('click', () => {
              const ev = M.state.events.find(e => e.id === b.dataset.paReq);
              if (ev) M.openViewerRsvpRequestSheet(ev);
            }));
          } else {
            body.querySelector('#mPaUpdSend').addEventListener('click', async () => {
              const det = body.querySelector('#mPaUpdTxt').value.trim();
              if (!det) { M.toast('נא לכתוב מה לעדכן'); return; }
              await db.collection('site_ideas').add({
                category: '🪪 בקשת עדכון אלפון',
                title: `עדכון פרטים — ${M.state.displayName || M.state.email}`,
                details: det.slice(0, 4000),
                authorName: String(M.state.displayName || M.state.email).slice(0, 100),
                email: M.state.email,
                status: 'new',
                createdAt: firebase.firestore.FieldValue.serverTimestamp()
              });
              M.toast('בקשת העדכון נשלחה לרל״ש ✓');
              M.sendCloudPush({ target: 'admin', title: '🪪 בקשת עדכון אלפון', body: `${M.state.displayName || M.state.email}: ${det.slice(0, 140)}`, tag: 'pb-upd' });
              M.closeSheet();
            });
          }
        }
      });
    };
    render();
  };

  // ==================== 6. SITE IDEAS SHEET ====================
  M.openIdeasSheet = function () {
    const isAdmin = M.state.role === 'admin';
    let tab = isAdmin ? 'inbox' : 'submit';
    const render = () => {
      const formHtml = `
        <form id="mIdeaForm" class="m-form-stack">
          <div class="m-field">
            <label>קטגוריה</label>
            <select name="category">
              <option value="✨ פיצ׳ר חדש">✨ פיצ׳ר חדש</option>
              <option value="🎨 עיצוב">🎨 עיצוב</option>
              <option value="🐛 תיקון באג">🐛 תיקון באג</option>
              <option value="💡 כללי">💡 כללי</option>
            </select>
          </div>
          <div class="m-field"><label>כותרת *</label><input name="title" maxlength="200" required placeholder="בקצרה, מה הרעיון?" /></div>
          <div class="m-field"><label>פירוט *</label><textarea name="details" maxlength="4000" required rows="4" placeholder="תאר איך זה יעזור..."></textarea></div>
          <button type="submit" class="m-btn m-btn-primary m-btn-lg m-btn-full">שלח רעיון</button>
        </form>`;

      const inboxHtml = M.state.siteIdeas.length ? `<div class="m-stack-sm">${M.state.siteIdeas.map(i => `
        <div class="m-card m-card-tight m-stack-sm">
          <div class="m-row-between">
            <span class="m-tag ${i.status === 'new' ? 'm-tag-amber' : 'm-tag-emerald'}">${M.esc(i.category || 'רעיון')}</span>
            <span class="m-subtle">${M.esc(i.authorName || i.email)}</span>
          </div>
          <strong>${M.esc(i.title)}</strong>
          <div class="m-subtle" style="white-space:pre-wrap">${M.esc(i.details)}</div>
          <div class="m-row">
            ${i.status === 'new' ? `<button type="button" class="m-btn m-btn-emerald-soft m-btn-xs" style="flex:1" data-idea-done="${M.esc(i.id)}">✓ סמן טופל</button>` : '<span class="m-tag m-tag-emerald">✓ טופל</span>'}
            <button type="button" class="m-btn m-btn-danger-soft m-btn-xs" data-idea-del="${M.esc(i.id)}">🗑️</button>
          </div>
        </div>`).join('')}</div>` : `<div class="m-empty">אין רעיונות שהתקבלו עדיין</div>`;

      M.openSheet({
        title: '💡 רעיונות לשיפור האתר',
        html: `
          <div class="m-stack">
            ${isAdmin ? `<div class="m-segment">
              <button type="button" class="m-segment-btn ${tab === 'inbox' ? 'active' : ''}" data-id-t="inbox">📥 התקבלו (${M.state.siteIdeas.length})</button>
              <button type="button" class="m-segment-btn ${tab === 'submit' ? 'active' : ''}" data-id-t="submit">➕ שלח רעיון</button>
            </div>` : ''}
            ${tab === 'inbox' && isAdmin ? inboxHtml : formHtml}
          </div>`,
        onMount(body) {
          body.querySelectorAll('[data-id-t]').forEach(b => b.addEventListener('click', () => { tab = b.dataset.idT; render(); }));
          const f = body.querySelector('#mIdeaForm');
          if (f) f.addEventListener('submit', async e => {
            e.preventDefault();
            const fd = new FormData(f);
            await db.collection('site_ideas').add({
              category: String(fd.get('category') || '💡 כללי').slice(0, 100),
              title: String(fd.get('title') || '').trim().slice(0, 200),
              details: String(fd.get('details') || '').trim().slice(0, 4000),
              authorName: String(M.state.displayName || M.state.email).slice(0, 100),
              email: M.state.email,
              status: 'new',
              createdAt: firebase.firestore.FieldValue.serverTimestamp()
            });
            M.toast('תודה! הרעיון נשלח לרל״ש ✓');
            M.sendCloudPush({ target: 'admin', title: '💡 רעיון חדש באתר', body: `${M.state.displayName || M.state.email}: ${String(fd.get('title') || '').slice(0, 120)}`, tag: 'idea' });
            M.closeSheet();
          });
          body.querySelectorAll('[data-idea-done]').forEach(b => b.addEventListener('click', async () => {
            await db.collection('site_ideas').doc(b.dataset.ideaDone).update({ status: 'done' });
            M.toast('סומן כטופל ✓');
            render();
          }));
          body.querySelectorAll('[data-idea-del]').forEach(b => b.addEventListener('click', async () => {
            if (!(await M.confirmSheet('מחיקת פנייה', 'למחוק פנייה זו?', 'מחק', true))) return;
            await db.collection('site_ideas').doc(b.dataset.ideaDel).delete();
            render();
          }));
        }
      });
    };
    render();
  };

  // ==================== 7. ACCESS CONTROL & DELEGATED ADMIN (SUPER-ADMIN ONLY) ====================
  M.openRequestAdminSheet = function () {
    if (M.state.isSuperAdmin || M.state.role === 'admin') return;
    M.openSheet({
      title: '👑 בקשה לכניסה למצב ניהול',
      sub: 'הבקשה תישלח בהתראה למנהל הראשי לאישור',
      html: `
        <div class="m-form-stack">
          ${M.state.myAdminRequestStatus === 'pending' ? `<div class="m-card m-card-tight" style="background:var(--amber-soft);border-color:var(--amber);font-size:13px">⏳ בקשתך כבר ממתינה לאישור המנהל הראשי. תוכל לשלוח שוב עם הערה מעודכנת במידת הצורך.</div>` : ''}
          <div class="m-field">
            <label>סיבה / הערה למנהל הראשי (אופציונלי)</label>
            <textarea id="mReqAdmReason" rows="3" maxlength="300" placeholder="לדוגמה: מחליף רל״ש לעדכון לו״ז ואישורי הגעה להיום..."></textarea>
          </div>
        </div>`,
      footerHtml: `<button type="button" class="m-btn m-btn-primary m-btn-lg m-btn-full" id="mReqAdmSend">👑 שלח בקשה למצב ניהול</button>`,
      onMount(body, foot) {
        foot.querySelector('#mReqAdmSend').addEventListener('click', async () => {
          const btn = foot.querySelector('#mReqAdmSend');
          btn.disabled = true;
          try {
            await M.requestAdminMode(body.querySelector('#mReqAdmReason').value);
            M.closeSheet();
          } catch (e) {
            btn.disabled = false;
            M.toast('שגיאה בשליחת הבקשה — נסה שוב');
          }
        });
      }
    });
  };

  M.openAccessControlSheet = function () {
    if (!M.state.isSuperAdmin) return;
    const render = () => {
      const adminReqs = M.state.accessRequests.filter(r => r.status === 'approved' && r.adminRequestStatus === 'pending' && !r.adminGranted);
      const activeDelegated = M.state.accessRequests.filter(r => r.status === 'approved' && r.adminGranted === true);
      const pend = M.state.accessRequests.filter(r => r.status === 'pending');
      const appr = M.state.accessRequests.filter(r => r.status === 'approved');
      M.openSheet({
        title: '🔐 ניהול גישות ומנהלים',
        html: `
          <div class="m-stack">
            <button type="button" class="m-btn m-btn-primary-soft m-btn-full" id="mAccSyncMirror">🔄 עדכן נתונים לצופים עכשיו</button>

            ${adminReqs.length ? `
              <div class="m-stack-sm">
                <strong>👑 בקשות למצב ניהול (${adminReqs.length})</strong>
                ${adminReqs.map(r => `
                  <div class="m-card m-card-tight m-stack-sm" style="border-color:var(--amber);background:var(--amber-soft)">
                    <div>
                      <strong>${M.esc(r.displayName || r.email)}</strong>
                      <div class="m-subtle m-dir-ltr" style="text-align:right">${M.esc(r.email)}</div>
                      ${r.adminRequestReason ? `<div style="margin-top:4px;font-size:12.5px">💬 ${M.esc(r.adminRequestReason)}</div>` : ''}
                    </div>
                    <div class="m-row">
                      <button type="button" class="m-btn m-btn-emerald m-btn-sm" style="flex:1" data-adm-grant="1" data-adm-id="${M.esc(r.id)}">👑 אשר מצב ניהול</button>
                      <button type="button" class="m-btn m-btn-danger-soft m-btn-sm" data-adm-grant="0" data-adm-id="${M.esc(r.id)}">✕ דחה</button>
                    </div>
                  </div>`).join('')}
              </div>` : ''}

            ${activeDelegated.length ? `
              <div class="m-stack-sm">
                <strong>👑 מנהלים זמניים פעילים כרגע (${activeDelegated.length})</strong>
                ${activeDelegated.map(r => `
                  <div class="m-card m-card-tight m-row-between" style="border-color:var(--primary)">
                    <div style="min-width:0">
                      <strong>👑 ${M.esc(r.displayName || r.email)}</strong>
                      <div class="m-subtle m-truncate">${M.esc(r.email)}</div>
                    </div>
                    <button type="button" class="m-btn m-btn-danger m-btn-xs" data-adm-grant="0" data-adm-id="${M.esc(r.id)}">⬇️ הוצא מניהול</button>
                  </div>`).join('')}
              </div>` : ''}

            <form id="mAccPreForm" class="m-card m-card-tight m-form-stack">
              <strong>➕ אשר מייל צופה מראש</strong>
              <input id="mAccEmail" type="email" dir="ltr" placeholder="officer@gmail.com" required class="m-input" />
              <input id="mAccName" type="text" placeholder="שם המפקד (אופציונלי)" class="m-input" />
              <button type="submit" class="m-btn m-btn-emerald m-btn-full">אשר גישה</button>
            </form>

            ${pend.length ? `<div class="m-stack-sm"><strong>⏳ ממתינים לאישור גישה (${pend.length})</strong>${pend.map(r => `
              <div class="m-card m-card-tight m-stack-sm">
                <div><strong>${M.esc(r.displayName || r.email)}</strong><div class="m-subtle m-dir-ltr" style="text-align:right">${M.esc(r.email)}</div></div>
                <div class="m-row">
                  <button type="button" class="m-btn m-btn-emerald m-btn-sm" style="flex:1" data-acc-st="approved" data-acc-id="${M.esc(r.id)}">✓ אשר</button>
                  <button type="button" class="m-btn m-btn-danger-soft m-btn-sm" data-acc-st="rejected" data-acc-id="${M.esc(r.id)}">✕ דחה</button>
                </div>
              </div>`).join('')}</div>` : ''}

            <div class="m-stack-sm">
              <strong>✅ צופים מאושרים (${appr.length})</strong>
              ${appr.map(r => `
                <div class="m-card m-card-tight m-row-between">
                  <div style="min-width:0">
                    <strong>${r.adminGranted ? '👑 ' : ''}${M.esc(r.displayName || r.email)}</strong>
                    <div class="m-subtle m-truncate">${M.esc(r.email)}</div>
                  </div>
                  <div class="m-row" style="gap:6px;flex-shrink:0">
                    ${r.adminGranted
                      ? `<button type="button" class="m-btn m-btn-amber-soft m-btn-xs" data-adm-grant="0" data-adm-id="${M.esc(r.id)}">⬇️ הוצא</button>`
                      : `<button type="button" class="m-btn m-btn-primary-soft m-btn-xs" data-adm-grant="1" data-adm-id="${M.esc(r.id)}">👑 תן ניהול</button>`}
                    <button type="button" class="m-btn m-btn-danger-soft m-btn-xs" data-acc-del="${M.esc(r.id)}">הסר</button>
                  </div>
                </div>`).join('')}
            </div>
          </div>`,
        onMount(body) {
          body.querySelector('#mAccSyncMirror').addEventListener('click', async () => {
            await db.collection('public_view').doc('state_187').set(M.buildPublicViewerMirror(), { merge: true });
            M.toast('נתוני הצופים עודכנו ✓');
          });
          body.querySelectorAll('[data-adm-grant]').forEach(b => b.addEventListener('click', async () => {
            await M.setDelegatedAdmin(b.dataset.admId, b.dataset.admGrant === '1');
            render();
          }));
          body.querySelector('#mAccPreForm').addEventListener('submit', async e => {
            e.preventDefault();
            const em = M.normEmail(body.querySelector('#mAccEmail').value);
            const nm = body.querySelector('#mAccName').value.trim();
            if (!em) return;
            await db.collection('access_requests').doc(em).set({
              email: em, displayName: nm || em.split('@')[0], status: 'approved',
              requestedAt: new Date().toISOString(), updatedAt: new Date().toISOString()
            }, { merge: true });
            M.toast('המייל אושר ✓');
            render();
          });
          const cleanupRevokedPushTokens = async (targetEmail) => {
            const em = M.normEmail(targetEmail);
            if (!em) return;
            try {
              const snap = await db.collection('push_tokens').where('email', '==', em).get();
              await Promise.all(snap.docs.map(doc => doc.ref.delete().catch(() => {})));
            } catch (e) {}
          };
          body.querySelectorAll('[data-acc-st]').forEach(b => b.addEventListener('click', async () => {
            await db.collection('access_requests').doc(b.dataset.accId).update({ status: b.dataset.accSt, updatedAt: new Date().toISOString() });
            if (b.dataset.accSt !== 'approved') await cleanupRevokedPushTokens(b.dataset.accId);
            M.toast(b.dataset.accSt === 'approved' ? 'אושר ✓' : 'נדחה והתראות המשתמש נמחקו');
            render();
          }));
          body.querySelectorAll('[data-acc-del]').forEach(b => b.addEventListener('click', async () => {
            if (!(await M.confirmSheet('הסרת גישה', 'להסיר גישה למשתמש זה?', 'הסר גישה', true))) return;
            await db.collection('access_requests').doc(b.dataset.accDel).delete();
            await cleanupRevokedPushTokens(b.dataset.accDel);
            M.toast('הגישה והתראות המשתמש הוסרו');
            render();
          }));
        }
      });
    };
    render();
  };

  // ==================== 8. NOTIFICATIONS & BACKGROUND PUSH (FCM) ====================
  M.openNotifGuideSheet = function () {
    const isIos = /iPhone|iPad|iPod/i.test(navigator.userAgent);
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    const hasNotifApi = 'Notification' in window;
    const perm = hasNotifApi ? Notification.permission : 'unsupported';
    const hasSw = 'serviceWorker' in navigator && !!navigator.serviceWorker.controller;
    const hasFcm = !!M.state.fcmToken;
    const osOpen = localStorage.getItem('relashon_notif_os_open') !== 'false';
    const isAdmin = M.state.role === 'admin';

    M.openSheet({
      title: '🔔 התראות Push בטלפון',
      html: `
        <div class="m-stack">
          <div class="m-card m-card-tight m-stack-sm">
            <strong>סטטוס התראות במכשיר:</strong>
            <div class="m-tag ${perm === 'granted' && hasFcm ? 'm-tag-emerald' : perm === 'denied' ? 'm-tag-red' : 'm-tag-amber'}" style="align-self:flex-start">
              ${perm === 'granted' && hasFcm ? '✅ מחובר להתראות Push גם כשהאתר סגור!' : perm === 'granted' ? '⏳ הרשאה מאושרת — לוחץ חיבור לענן...' : perm === 'denied' ? '⛔ נחסם בהגדרות הטלפון/דפדפן' : isIos && !isStandalone ? '📲 באייפון חובה לפתוח מהאייקון במסך הבית' : '⏳ טרם הופעלו התראות'}
            </div>

            <div class="m-subtle" style="font-size:12px;display:flex;flex-wrap:wrap;gap:6px">
              <span>הרשאה: ${perm === 'granted' ? '✓' : '✕'}</span> •
              <span>SW: ${hasSw ? '✓' : '⏳'}</span> •
              <span>טוקן ענן: <strong id="mNgFcmLbl">${hasFcm ? '✓ רשום' : 'לא רשום'}</strong></span> •
              <span>שרת Push: <strong id="mNgSrvLbl">בודק...</strong></span>
            </div>

            <div id="mNgDiagMsg" class="m-subtle hidden" style="padding:8px 10px;border-radius:10px;background:var(--surface-2);border:1px solid var(--border)"></div>

            <div class="m-btn-stack">
              <button type="button" class="m-btn m-btn-primary m-btn-full" id="mNgEnable">🔔 ${perm === 'granted' ? 'חבר / רענן רישום Push במכשיר' : 'הפעל ואשר התראות Push בטלפון'}</button>
              <button type="button" class="m-btn m-btn-emerald m-btn-full" id="mNgCloudTest">☁️ בדיקת Push כשהאתר סגור (בעוד 7 שניות)</button>
              <button type="button" class="m-btn m-btn-soft m-btn-full" id="mNgTestNow">🧪 בדיקה מקומית מיידית</button>
            </div>

            <label class="m-check-row" style="margin-top:4px">
              <input type="checkbox" id="mNgOsOpenChk" ${osOpen ? 'checked' : ''} />
              <span>הקפץ התראת טלפון גם כשהאפליקציה פתוחה</span>
            </label>
          </div>

          ${M.state.isSuperAdmin ? `
            <div class="m-card m-card-tight m-stack-sm" id="mNgAdminSetupCard">
              <strong>🔐 הגדרת שרת Push בענן (מנהל ראשי)</strong>
              <p class="m-subtle" style="margin:0">מטעמי אבטחת מידע, מפתחות Service Account אינם מועלים דרך הדפדפן. הגדר את <code>FCM_CLIENT_EMAIL</code> ו-<code>FCM_PRIVATE_KEY</code> ישירות ב-Apps Script → Project Settings → Script Properties.</p>
            </div>` : ''}

          <div class="m-card m-card-tight m-stack-sm">
            <strong>📲 התקנה כאפליקציה על מסך הבית</strong>
            ${isIos ? `<p class="m-subtle" style="margin:0">באייפון (iOS 16.4+): ב-Safari לחץ על כפתור השיתוף ⬆️ ← בחר <strong>"הוסף למסך הבית"</strong> ← פתח <strong>רק</strong> מהאייקון החדש ולחץ למעלה "הפעל התראות".</p>`
              : `<p class="m-subtle" style="margin:0">באנדרואיד (Chrome): לחץ על ⋮ למעלה ← <strong>"התקן אפליקציה" / "הוסף למסך הבית"</strong>.</p>`}
          </div>

          <div class="m-card m-card-tight m-stack-sm">
            <strong>📅 סנכרון ליומן הטלפון</strong>
            <button type="button" class="m-btn m-btn-soft m-btn-full" id="mNgIcs">📥 הורד קובץ יומן (.ICS)</button>
          </div>
        </div>`,
      onMount(body) {
        const diag = body.querySelector('#mNgDiagMsg');
        const fcmLbl = body.querySelector('#mNgFcmLbl');
        const srvLbl = body.querySelector('#mNgSrvLbl');
        const showDiag = (txt, isErr) => {
          diag.textContent = txt;
          diag.style.color = isErr ? 'var(--red)' : 'var(--emerald)';
          diag.classList.remove('hidden');
        };

        // Check cloud FCM server status live
        M.checkFcmServerStatus().then(st => {
          if (srvLbl) {
            srvLbl.textContent = st && st.configured ? '✓ פעיל' : '⚠️ לא הוגדר עדיין';
            srvLbl.style.color = st && st.configured ? 'var(--emerald)' : 'var(--amber)';
          }
        });

        const ensurePermAndFcm = async () => {
          if (!('Notification' in window)) {
            showDiag(isIos ? 'באייפון התראות פועלות רק לאחר הוספה למסך הבית (דרך Safari) ופתיחה מהאייקון.' : 'הדפדפן לא תומך בהתראות.', true);
            return false;
          }
          if (Notification.permission === 'default') {
            const res = await Notification.requestPermission();
            if (res !== 'granted') {
              showDiag('ההרשאה לא אושרה (' + res + '). אשר התראות בהגדרות המכשיר.', true);
              return false;
            }
          }
          if (Notification.permission === 'denied') {
            showDiag('ההתראות חסומות בהגדרות הטלפון/דפדפן — היכנס להגדרות → התראות → רל״שון 187 ואפשר.', true);
            return false;
          }
          const regRes = await M.registerFcmToken(true);
          if (regRes.ok) {
            if (fcmLbl) fcmLbl.textContent = '✓ רשום';
            return true;
          }
          showDiag('שגיאה ברישום טוקן Push: ' + regRes.error, true);
          return false;
        };

        body.querySelector('#mNgEnable').addEventListener('click', async () => {
          showDiag('⏳ מחבר את המכשיר לשרת ההתראות...', false);
          if (await ensurePermAndFcm()) {
            showDiag('✅ המכשיר מחובר להתראות Push אמיתיות גם כשהאתר סגור!', false);
          }
        });

        body.querySelector('#mNgCloudTest').addEventListener('click', async () => {
          if (!(await ensurePermAndFcm())) return;
          showDiag('☁️ שולח Push מהענן... סגור עכשיו את האתר או נעל את הטלפון (יגיע תוך 7 שניות)!', false);
          const r = await M.sendCloudPush({
            target: 'self',
            delaySec: 7,
            title: '🔔 Push מהענן — רל״שון 187',
            body: 'ההתראות עובדות גם כשהאתר סגור לגמרי! 🫡🔥',
            tag: 'cloud-test-' + Date.now()
          });
          if (r && r.status === 'success' && r.sent > 0) {
            showDiag(`✅ נשלח בהצלחה ל-${r.sent} מכשיר/ים מהענן!`, false);
          } else {
            showDiag('✕ ' + ((r && r.error) || 'לא נמצאו מכשירים רשומים או שרת Push טרם הוגדר'), true);
          }
        });

        body.querySelector('#mNgTestNow').addEventListener('click', async () => {
          if (!(await ensurePermAndFcm())) return;
          if (navigator.vibrate) try { navigator.vibrate([120, 60, 120]); } catch (e) {}
          const r = await M.sendOsNotification('🔔 בדיקת התראה — רל״שון 187', 'התראת הטלפון עובדת תקין! 🫡', { tag: 'test-now-' + Date.now() });
          if (r.ok) showDiag('✅ התראה מקומית נשלחה (' + r.via + ')!', false);
          else showDiag('✕ שגיאה בשליחה: ' + r.error, true);
        });

        body.querySelector('#mNgOsOpenChk').addEventListener('change', e => {
          localStorage.setItem('relashon_notif_os_open', e.target.checked ? 'true' : 'false');
        });
        body.querySelector('#mNgIcs').addEventListener('click', () => M.exportIcs(M.state.events, 'relashon-187.ics'));
      }
    });
  };

  // ==================== 9. PRINTABLE / PDF COMMAND BRIEF ====================
  M.openPrintCommandBrief = function (scope) {
    const root = document.getElementById('relashonPrintBriefRoot');
    if (!root) return;
    const base = M.state.calDate || M.getTodayIsoIl();
    const startIso = scope === 'week' ? M.getWeekStartIso(base) : base;
    const endIso = scope === 'week' ? M.addDaysIso(startIso, 6) : base;
    const evs = M.state.events.filter(ev => {
      const d = M.getEventDateIso(ev);
      return d >= startIso && d <= endIso;
    }).sort((a, b) => String(a.start).localeCompare(String(b.start)));

    root.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #0f172a;padding-bottom:8px">
        <div>
          <h1 style="margin:0;font-size:20px">תדריך פיקודי — חטיבת יהונתן 187</h1>
          <div style="font-size:13px;color:#475569">${M.esc(M.formatHeDate(startIso))}${scope === 'week' ? ' עד ' + M.esc(M.formatHeDate(endIso)) : ''} • ${M.esc(M.getHebrewCalendarDate(startIso))}</div>
        </div>
        <img src="./icon-192.png" alt="" style="width:48px;height:48px;border-radius:8px" />
      </div>
      <table>
        <thead><tr><th>תאריך ושעה</th><th>נושא ומיקום</th><th>סטטוס אישורי הגעה</th></tr></thead>
        <tbody>
          ${evs.length ? evs.map(ev => {
            const atts = M.unifyAttendees(ev);
            const acc = atts.filter(a => a.status === 'accepted').length;
            const dec = atts.filter(a => a.status === 'declined' || a.status === 'tentative');
            const rsvpTxt = atts.length ? `אישרו ${acc}/${atts.length}` + (dec.length ? `<br/>נבצרו: ${dec.map(a => M.esc(a.role || a.name) + (a.comment ? ' (' + M.esc(a.comment) + ')' : '')).join(', ')}` : '') : '—';
            return `<tr>
              <td>${M.esc(M.formatHeShort(M.getEventDateIso(ev)))}<br/>${M.esc(ev.allDay ? 'כל היום' : M.formatIsoClockIl(ev.start) + '–' + M.formatIsoClockIl(ev.end))}</td>
              <td><strong>${M.esc(ev.summary)}</strong>${ev.location ? '<br/>📍 ' + M.esc(ev.location) : ''}</td>
              <td>${rsvpTxt}</td>
            </tr>`;
          }).join('') : '<tr><td colspan="3" style="text-align:center">אין אירועים בטווח זה</td></tr>'}
        </tbody>
      </table>`;
    window.print();
  };

  // ==================== 10. ADMIN SYSTEM TOOLS ====================
  M.openCloudSyncSheet = function () {
    if (!M.state.isSuperAdmin) {
      M.toast('הגדרת כתובת סנכרון הענן זמינה למנהל הראשי בלבד');
      return;
    }
    M.openSheet({
      title: '☁️ הגדרות סנכרון ענן (Apps Script)',
      html: `
        <div class="m-form-stack">
          <div class="m-field">
            <label>כתובת Web App URL מאומתת</label>
            <input id="mCloudUrlInp" type="url" dir="ltr" value="${M.esc(M.state.cloudUrl || '')}" placeholder="https://script.google.com/macros/s/.../exec" />
          </div>
          <button type="button" class="m-btn m-btn-primary m-btn-full" id="mCloudSaveBtn">💾 שמור וסנכרן עכשיו</button>
        </div>`,
      onMount(body) {
        body.querySelector('#mCloudSaveBtn').addEventListener('click', async () => {
          const url = body.querySelector('#mCloudUrlInp').value.trim();
          if (url && !M.isTrustedAppsScriptUrl(url)) {
            M.toast('כתובת לא תקינה — חובה כתובת Google Apps Script מאובטחת (/exec)');
            return;
          }
          M.state.cloudUrl = url;
          try {
            if (url) localStorage.setItem('relashon_cloud_url', url);
            else localStorage.removeItem('relashon_cloud_url');
          } catch (e) {}
          await M.saveBureauData({ cloudUrl: url });
          M.closeSheet();
          if (url) M.syncLiveFromAppsScript(true);
        });
      }
    });
  };

  M.openBackupSheet = function () {
    if (M.state.role !== 'admin') return;
    M.openSheet({
      title: '💾 גיבוי ושחזור נתונים',
      html: `
        <div class="m-btn-stack">
          <button type="button" class="m-btn m-btn-primary m-btn-full" id="mBkExport">📥 הורד גיבוי מלא (.json)</button>
          <label class="m-btn m-btn-soft m-btn-full">📤 שחזר מקובץ גיבוי (.json)<input type="file" id="mBkImport" accept="application/json" hidden /></label>
        </div>`,
      onMount(body) {
        body.querySelector('#mBkExport').addEventListener('click', () => {
          const data = { exportedAt: new Date().toISOString(), contacts: M.state.contacts, events: M.state.events, tasks: M.state.tasks, rsvpOverrides: M.state.rsvpOverrides };
          const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a'); a.href = url; a.download = `relashon-187-backup-${M.getTodayIsoIl()}.json`; a.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          M.toast('קובץ גיבוי הורד ✓');
        });
        body.querySelector('#mBkImport').addEventListener('change', async e => {
          const f = e.target.files && e.target.files[0];
          e.target.value = '';
          if (!f) return;
          if (!(await M.confirmSheet('שחזור מגיבוי', 'לשחזר נתונים מהגיבוי? פעולה זו תעדכן את הענן.', 'שחזר גיבוי', true))) return;
          try {
            const parsed = JSON.parse(await f.text());
            const upd = {};
            if (Array.isArray(parsed.contacts)) { M.state.contacts = parsed.contacts.map(M.normalizeContact).filter(Boolean); upd.contacts = M.state.contacts; }
            if (Array.isArray(parsed.events)) { M.state.events = parsed.events; upd.events = M.state.events; }
            if (Array.isArray(parsed.tasks)) { M.state.tasks = parsed.tasks; upd.tasks = M.state.tasks; }
            if (parsed.rsvpOverrides) { M.state.rsvpOverrides = parsed.rsvpOverrides; upd.rsvpOverrides = M.state.rsvpOverrides; }
            await M.saveBureauData(upd);
            M.closeSheet();
            M.toast('הגיבוי שוחזר בהצלחה ✓');
            M.renderCurrentView();
          } catch (err) { M.toast('קובץ גיבוי לא תקין'); }
        });
      }
    });
  };

  M.openChangePasswordSheet = function () {
    M.openSheet({
      title: '🔑 החלפת סיסמה',
      html: `
        <form id="mChPassForm" class="m-form-stack">
          <div class="m-field"><label>סיסמה חדשה (מינימום 6 תווים)</label><input id="mNewPass1" type="password" dir="ltr" minlength="6" required /></div>
          <div class="m-field"><label>אימות סיסמה</label><input id="mNewPass2" type="password" dir="ltr" minlength="6" required /></div>
          <button type="submit" class="m-btn m-btn-primary m-btn-lg m-btn-full">עדכן סיסמה</button>
        </form>`,
      onMount(body) {
        body.querySelector('#mChPassForm').addEventListener('submit', async e => {
          e.preventDefault();
          const p1 = body.querySelector('#mNewPass1').value;
          const p2 = body.querySelector('#mNewPass2').value;
          if (p1 !== p2) { M.toast('הסיסמאות אינן תואמות'); return; }
          try {
            await M.auth.currentUser.updatePassword(p1);
            M.closeSheet();
            M.toast('הסיסמה עודכנה בהצלחה ✓');
          } catch (err) {
            M.toast('נדרשת התחברות מחדש לפני שינוי סיסמה');
          }
        });
      }
    });
  };

  // ==================== 11. BIRTHDAY BALLOONS & FIREWORKS MODAL ====================
  let _bdayRaf = null;
  let _bdayResize = null;
  M.closeBirthdayModal = function () {
    if (_bdayRaf) { cancelAnimationFrame(_bdayRaf); _bdayRaf = null; }
    if (_bdayResize) { window.removeEventListener('resize', _bdayResize); _bdayResize = null; }
    const el = document.getElementById('mBirthdayModal');
    if (el) el.remove();
    M.unregisterOverlay('bday');
  };

  M.openBirthdayModal = function (ev) {
    if (!ev) return;
    M.closeBirthdayModal();
    const dIso = M.getEventDateIso(ev);
    const today = M.getTodayIsoIl();
    const diffDays = Math.round((new Date(dIso + 'T12:00:00Z') - new Date(today + 'T12:00:00Z')) / 86400000);
    const badgeTxt = diffDays === 0 ? '🎉 היום חוגגים יום הולדת!!' : diffDays === 1 ? '🎈 מחר יום הולדת!' : diffDays > 1 ? `🎈 בעוד ${diffDays} ימים` : '🎂 יום הולדת';

    // Clean person name (strip parentheses, phone numbers & personal IDs)
    const cleanName = M.cleanBirthdayName(ev.summary) || 'חבר יקר';
    const shareUrl = M.buildBirthdayShareUrl(cleanName);

    // Match phonebook first; for Admin, also allow extracting 05x phone from event text for wa.me target only
    const matched = M.state.contacts.find(c => {
      const fn = M.contactFullName(c).toLowerCase();
      return fn && (cleanName.toLowerCase().includes(fn) || fn.includes(cleanName.toLowerCase()));
    });
    let canPhone = matched && (M.state.role === 'admin' || (!matched.redacted && !M.isSeniorContact(matched))) ? matched.phone : '';
    if (!canPhone && M.state.role === 'admin') {
      const mPhone = `${ev.summary || ''} ${ev.description || ''}`.match(/05\d[\-\s]?\d{3}[\-\s]?\d{4}/);
      if (mPhone) canPhone = mPhone[0];
    }

    const balloonColors = ['#ec4899', '#f59e0b', '#3b82f6', '#10b981', '#a855f7', '#ef4444', '#06b6d4', '#eab308'];
    let balloonsHtml = '';
    for (let i = 0; i < 12; i++) {
      const left = 5 + ((i * 8.2) % 88);
      const col = balloonColors[i % balloonColors.length];
      const dur = (5.4 + (i % 4) * 1.1).toFixed(1);
      const delay = ((i * 0.55) % 4.5).toFixed(2);
      balloonsHtml += `<div class="m-balloon" style="left:${left}%;background:${col};--dur:${dur}s;--delay:-${delay}s"></div>`;
    }

    const wrap = document.createElement('section');
    wrap.id = 'mBirthdayModal';
    wrap.className = 'm-bday-modal';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.innerHTML = `
      <canvas class="m-bday-canvas" id="mBdayCanvas"></canvas>
      <div class="m-bday-balloons">${balloonsHtml}</div>
      <div class="m-bday-card">
        <button type="button" class="m-bday-close" id="mBdayCloseBtn" aria-label="סגור">✕</button>
        <div class="m-bday-emoji">🎂🎈</div>
        <h2 class="m-bday-title">מזל טוב בחטיבת יהונתן 187!</h2>
        <div class="m-bday-name">${M.esc(cleanName)}</div>
        <div class="m-bday-badge">${M.esc(badgeTxt)}</div>
        <div style="font-size:13px;color:#cbd5e1">${M.esc(M.formatHeDate(dIso))} • ${M.esc(M.getHebrewCalendarDate(dIso))}</div>
        <div class="m-btn-stack" style="margin-top:6px">
          <button type="button" class="m-btn m-btn-emerald m-btn-lg m-btn-full" id="mBdayWaBtn">💬 שלח ברכת יום הולדת בוואטסאפ</button>
          <button type="button" class="m-btn m-btn-soft m-btn-full" id="mBdayCopyLinkBtn" style="background:rgba(255,255,255,0.14);color:#fff;border-color:rgba(255,255,255,0.24)">🔗 העתק קישור חגיגה לשליחה</button>
          <button type="button" class="m-btn m-btn-soft m-btn-full" id="mBdayAllBtn" style="background:rgba(255,255,255,0.08);color:#e2e8f0;border-color:rgba(255,255,255,0.16)">📅 לכל ימי ההולדת ביומן</button>
        </div>
      </div>`;
    document.body.appendChild(wrap);
    M.registerOverlay('bday');
    M.playChime();

    wrap.querySelector('#mBdayCloseBtn').addEventListener('click', M.closeBirthdayModal);
    wrap.addEventListener('click', e => { if (e.target === wrap) M.closeBirthdayModal(); });
    wrap.querySelector('#mBdayWaBtn').addEventListener('click', () => {
      const msg = `🎂🎈 מזל טוב ענק ${cleanName}!\nמאחלים לך בריאות, אושר והצלחה רבה — חטיבת יהונתן 187 🫡🎉\n\nפתחנו לך ברכה חגיגית באתר החטיבה 👇\n${shareUrl}`;
      window.open(M.waUrl(canPhone, msg), '_blank', 'noopener,noreferrer');
    });
    wrap.querySelector('#mBdayCopyLinkBtn').addEventListener('click', () => {
      M.copyText(shareUrl, 'קישור החגיגה הועתק ללוח ✓');
    });
    wrap.querySelector('#mBdayAllBtn').addEventListener('click', () => {
      M.closeBirthdayModal();
      M.state.calCat = 'birthday';
      M.state.calView = 'agenda';
      M.switchTab('calendar');
    });

    // Fireworks + confetti canvas loop (respects reduced motion & tab visibility)
    const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) return;
    const canvas = wrap.querySelector('#mBdayCanvas');
    const ctx = canvas.getContext('2d');
    const resize = () => { canvas.width = window.innerWidth; canvas.height = window.innerHeight; };
    resize();
    _bdayResize = resize;
    window.addEventListener('resize', resize);
    const parts = [];
    const spawnBurst = () => {
      const cx = Math.random() * canvas.width * 0.8 + canvas.width * 0.1;
      const cy = Math.random() * canvas.height * 0.45 + canvas.height * 0.08;
      const col = balloonColors[Math.floor(Math.random() * balloonColors.length)];
      for (let i = 0; i < 28; i++) {
        const ang = (Math.PI * 2 * i) / 28 + Math.random() * 0.2;
        const spd = 1.6 + Math.random() * 3.4;
        parts.push({ x: cx, y: cy, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, life: 1, col, r: 2 + Math.random() * 2.5 });
      }
    };
    spawnBurst();
    let tick = 0;
    const loop = () => {
      if (!document.getElementById('mBirthdayModal')) return;
      if (document.hidden) {
        _bdayRaf = requestAnimationFrame(loop);
        return;
      }
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (++tick % 48 === 0) spawnBurst();
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.05;
        p.life -= 0.018;
        if (p.life <= 0) { parts.splice(i, 1); continue; }
        ctx.globalAlpha = p.life;
        ctx.fillStyle = p.col;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      _bdayRaf = requestAnimationFrame(loop);
    };
    _bdayRaf = requestAnimationFrame(loop);
  };

  // ==================== 12. BRIGADE EMBLEM SHEET ====================
  M.openEmblemSheet = function () {
    M.openSheet({
      title: '🛡️ חטיבת יהונתן 187',
      sub: `רל״שון 187 • גרסת מובייל ${M.version}`,
      html: `
        <div class="m-stack" style="align-items:center;text-align:center">
          <img src="./icon-192.png" alt="סמל חטיבת יהונתן 187" style="width:120px;height:120px;border-radius:26px;border:3px solid var(--primary);box-shadow:var(--shadow-md)" />
          <div>
            <strong style="font-size:17px">מערכת השליטה והלשכה — חטיבת יהונתן 187</strong>
            <div class="m-subtle" style="margin-top:4px">${M.esc(M.formatHeDate(M.getTodayIsoIl()))} • ${M.esc(M.getHebrewCalendarDate(M.getTodayIsoIl()))}</div>
          </div>
          <div class="m-row-wrap" style="justify-content:center">
            <span class="m-tag m-tag-blue">📅 ${M.state.events.length} אירועים</span>
            <span class="m-tag m-tag-emerald">📒 ${M.state.contacts.length} אנשי סגל</span>
            ${M.state.role === 'admin' ? `<span class="m-tag m-tag-amber">✅ ${M.state.tasks.filter(t => !t.completed).length} משימות פתוחות</span>` : ''}
          </div>
          <button type="button" class="m-btn m-btn-primary m-btn-full" id="mEmblemUpdateBtn">🚀 עדכון גרסה עכשיו</button>
        </div>`,
      onMount(body) {
        const b = body.querySelector('#mEmblemUpdateBtn');
        if (b) b.addEventListener('click', () => M.forceAppUpdate());
      }
    });
  };

  // ==================== 13. QUICK STICKY NOTES (POST-IT) ====================
  function loadStickies() {
    try { return JSON.parse(localStorage.getItem('relashon_m_stickies') || '[]'); } catch (e) { return []; }
  }
  function saveStickies(arr) {
    try { localStorage.setItem('relashon_m_stickies', JSON.stringify(arr)); } catch (e) {}
  }

  M.openStickyNotesSheet = function () {
    let pickColor = 'yellow';
    let draftTxt = '';
    const render = () => {
      const notes = loadStickies();
      M.openSheet({
        title: '📌 פתקיות מהירות (לשכה)',
        sub: 'נשמרות מקומית במכשיר שלך לגישה מיידית',
        html: `
          <div class="m-stack">
            <div class="m-card m-card-tight m-form-stack">
              <textarea id="mStickyInp" rows="2" placeholder="כתוב תזכורת מהירה, מספר טלפון או פתק..." class="m-input">${M.esc(draftTxt)}</textarea>
              <div class="m-row-between">
                <div class="m-row">
                  ${[['yellow', '#fef08a'], ['blue', '#bae6fd'], ['green', '#bbf7d0'], ['pink', '#fbcfe8']].map(([c, bg]) =>
                    `<button type="button" data-st-col="${c}" style="width:28px;height:28px;border-radius:999px;background:${bg};border:2px solid ${pickColor === c ? '#0f172a' : 'transparent'}"></button>`
                  ).join('')}
                </div>
                <button type="button" class="m-btn m-btn-primary m-btn-sm" id="mStickyAddBtn">➕ הוסף פתקית</button>
              </div>
            </div>
            ${notes.length ? `<div class="m-sticky-grid">${notes.map(n => `
              <div class="m-sticky-card m-sticky-${M.esc(n.color || 'yellow')}">
                <div class="m-sticky-text">${M.esc(n.text)}</div>
                <div class="m-row-between" style="font-size:11px;opacity:0.75">
                  <span>${M.esc(n.date || '')}</span>
                  <button type="button" data-st-del="${M.esc(n.id)}" style="color:#b91c1c;font-weight:800">✕ מחק</button>
                </div>
              </div>`).join('')}</div>`
            : `<div class="m-empty"><div class="m-empty-ico">📌</div><strong>אין פתקיות עדיין</strong>הוסף פתקית מהירה למעלה</div>`}
          </div>`,
        onMount(body) {
          const inp = body.querySelector('#mStickyInp');
          inp.addEventListener('input', () => { draftTxt = inp.value; });
          body.querySelectorAll('[data-st-col]').forEach(b => b.addEventListener('click', () => { draftTxt = inp.value; pickColor = b.dataset.stCol; render(); }));
          body.querySelector('#mStickyAddBtn').addEventListener('click', () => {
            const txt = inp.value.trim();
            if (!txt) return;
            const cur = loadStickies();
            cur.unshift({ id: String(Date.now()), text: txt, color: pickColor, date: M.getNowClockIl() });
            saveStickies(cur.slice(0, 30));
            draftTxt = '';
            render();
          });
          body.querySelectorAll('[data-st-del]').forEach(b => b.addEventListener('click', () => {
            draftTxt = inp.value;
            saveStickies(loadStickies().filter(x => x.id !== b.dataset.stDel));
            render();
          }));
        }
      });
    };
    render();
  };
})();
