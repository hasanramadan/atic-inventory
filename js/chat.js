/* ATIC team chat: a Messages button on every page with three rooms.
   Factory: everyone with Production access. Lab: everyone with Lab access. Administration: everyone with Reports access.
   The owner can add or remove people per room (saved in app_docs "chat_rooms").
   Messages are planner_docs coll "team", ch "room:factory" | "room:lab" | "room:admin" (the Team page shows them too). 14 Dec 2026 */
(function () {
  'use strict';
  var A = window.ATIC; if (!A || !A.profile || window.ATIC_CHAT) return;
  var me = A.profile, esc = A.esc;
  var ROOMS = [
    { key: 'factory', label: 'Factory', area: 'production', hint: 'Production, line, loadings, stock' },
    { key: 'lab', label: 'Lab', area: 'lab', hint: 'Lab team: samples, results, lab stock' },
    { key: 'admin', label: 'Administration', area: 'reports', hint: 'Management: sales, finance, decisions' }
  ];
  var S = { open: false, room: null, msgs: [], people: [], cfg: {}, members: false, chan: null, loading: false };
  try { S.room = localStorage.getItem('aticChatRoom_' + me.id); } catch (e) {}

  function memberOf(p, r) {
    var o = (S.cfg[r.key] || {}), add = o.add || [], rem = o.remove || [];
    if (rem.indexOf(p.id) >= 0) return false;
    if (add.indexOf(p.id) >= 0 || p.is_owner) return true;
    return A.areasOf(p).indexOf(r.area) >= 0;
  }
  function myRooms() { return ROOMS.filter(function (r) { return memberOf(me, r); }); }
  function ch(r) { return 'room:' + r; }
  function seenKey(c) { return 'aticTeamSeen_' + me.id + '_' + c; }
  function getSeen(c) { try { return localStorage.getItem(seenKey(c)) || ''; } catch (e) { return ''; } }
  function setSeen(c, at) { try { if (at > getSeen(c)) localStorage.setItem(seenKey(c), at); } catch (e) {} }
  function unread(r) { var s = getSeen(ch(r)); return S.msgs.filter(function (m) { return m.ch === ch(r) && m.by !== me.id && m.at > s; }).length; }
  function nameOf(id) { var p = S.people.filter(function (x) { return x.id === id; })[0]; return p ? (p.full_name || p.username || '').trim() : 'Someone'; }
  function initials(n) { return String(n || '?').trim().split(/\s+/).map(function (w) { return w[0]; }).join('').slice(0, 2).toUpperCase(); }
  function when(at) {
    var d = new Date(at), now = new Date(), t = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    if (d.toDateString() === now.toDateString()) return t;
    var y = new Date(now - 864e5); if (d.toDateString() === y.toDateString()) return 'Yesterday ' + t;
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + ' ' + t;
  }

  var css = '.chat-btn{position:fixed;right:18px;bottom:18px;z-index:60;border:0;border-radius:999px;padding:12px 18px;font:600 15px var(--f-body);color:#fff;background:#18374B;box-shadow:0 10px 24px rgba(20,38,58,.3);display:inline-flex;align-items:center;gap:8px;cursor:pointer}' +
    '.chat-btn .n{background:#e5484d;color:#fff;border-radius:999px;font-size:12px;min-width:20px;height:20px;padding:0 6px;display:inline-flex;align-items:center;justify-content:center}' +
    '.tchat{position:fixed;right:18px;bottom:76px;z-index:61;width:min(420px,calc(100vw - 36px));height:min(600px,calc(100vh - 110px));background:var(--surface,#fff);color:var(--ink,#13201a);border:1px solid var(--line,#dde3ea);border-radius:18px;box-shadow:0 24px 60px rgba(0,0,0,.25);display:flex;flex-direction:column;overflow:hidden;font-family:var(--f-body)}' +
    '.tchat[hidden]{display:none}.tchat header{display:flex;align-items:center;gap:8px;padding:12px 14px;background:#18374B;color:#fff}.tchat header b{font:600 16px var(--f-head,Montserrat)}.tchat header button{margin-left:auto;background:transparent;border:0;color:#fff;font-size:18px;cursor:pointer;padding:2px 6px}' +
    '.tchat .tabs{display:flex;gap:4px;padding:8px 10px;border-bottom:1px solid var(--line,#dde3ea);background:var(--surface-2,#f4f7fa)}.tchat .tabs button{flex:1;border:1px solid transparent;background:transparent;border-radius:10px;padding:7px 6px;font:600 13px var(--f-body);color:var(--muted,#5b6b7b);cursor:pointer;display:inline-flex;gap:6px;align-items:center;justify-content:center}' +
    '.tchat .tabs button[aria-current="true"]{background:#fff;border-color:var(--line,#dde3ea);color:#18374B}.tchat .tabs .n{background:#e5484d;color:#fff;border-radius:999px;font-size:11px;min-width:18px;height:18px;padding:0 5px;display:inline-flex;align-items:center;justify-content:center}' +
    '.tchat .sub{padding:6px 14px;font-size:12px;color:var(--muted,#5b6b7b);display:flex;gap:8px;align-items:center;border-bottom:1px solid var(--line,#dde3ea)}.tchat .sub a{margin-left:auto;color:#2B79A8;cursor:pointer;text-decoration:none;white-space:nowrap}' +
    '.tchat .list{flex:1;overflow:auto;padding:12px 12px 6px;display:flex;flex-direction:column;gap:8px}.tchat .day{align-self:center;font-size:11px;color:var(--muted,#5b6b7b);background:var(--surface-2,#f4f7fa);border-radius:999px;padding:2px 10px;margin:4px 0}' +
    '.tchat .m{display:flex;gap:8px;align-items:flex-end;max-width:88%}.tchat .m.me{align-self:flex-end;flex-direction:row-reverse}.tchat .av{width:28px;height:28px;border-radius:999px;background:#2B79A8;color:#fff;font:600 11px var(--f-body);display:flex;align-items:center;justify-content:center;flex:none}' +
    '.tchat .bub{background:var(--surface-2,#eef2f6);border-radius:14px 14px 14px 4px;padding:7px 11px;font-size:14px;line-height:1.4;white-space:pre-wrap;word-break:break-word}.tchat .m.me .bub{background:#18374B;color:#fff;border-radius:14px 14px 4px 14px}' +
    '.tchat .who{font-size:11px;color:var(--muted,#5b6b7b);margin-bottom:2px}.tchat .m.me .who{text-align:right}.tchat .del{background:none;border:0;color:inherit;opacity:.5;cursor:pointer;font-size:11px;padding:0 0 0 6px}.tchat .del:hover{opacity:1}' +
    '.tchat form{display:flex;gap:8px;padding:10px;border-top:1px solid var(--line,#dde3ea)}.tchat textarea{flex:1;resize:none;border:1px solid var(--line,#cfd8e2);border-radius:12px;padding:9px 11px;font:14px var(--f-body);max-height:110px;min-height:40px;background:var(--bg,#fff);color:inherit}' +
    '.tchat form button{border:0;border-radius:12px;background:#2B79A8;color:#fff;font:600 14px var(--f-body);padding:0 16px;cursor:pointer}.tchat form button:disabled{opacity:.5}' +
    '.tchat .mem{padding:12px 14px;overflow:auto;flex:1}.tchat .mem label{display:flex;gap:8px;align-items:center;padding:6px 0;border-bottom:1px dashed var(--line,#dde3ea);font-size:14px}.tchat .mem small{color:var(--muted,#5b6b7b);margin-left:auto}' +
    '.tchat .empty{margin:auto;text-align:center;color:var(--muted,#5b6b7b);font-size:14px;padding:20px}' +
    '@media print{.chat-btn,.tchat{display:none!important}}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  var ICON = '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4 3h16a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H9l-5 4v-4H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm3 6v2h2V9H7zm4 0v2h2V9h-2zm4 0v2h2V9h-2z"/></svg>';
  var btn = document.createElement('button'); btn.type = 'button'; btn.className = 'chat-btn'; btn.setAttribute('aria-label', 'Messages');
  var box = document.createElement('div'); box.className = 'tchat'; box.hidden = true; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Team messages');
  document.body.appendChild(btn); document.body.appendChild(box);

  function drawBtn() {
    var rs = myRooms(), n = rs.reduce(function (t, r) { return t + unread(r.key); }, 0);
    btn.hidden = !rs.length;
    btn.innerHTML = ICON + 'Messages' + (n ? '<span class="n">' + (n > 99 ? '99+' : n) + '</span>' : '');
  }
  function draw() {
    drawBtn(); if (!S.open) return;
    var rs = myRooms(); if (!rs.length) { box.innerHTML = '<header><b>Messages</b><button data-x="close" aria-label="Close">✕</button></header><div class="empty">You are not in any room yet.</div>'; bind(); return; }
    if (!rs.some(function (r) { return r.key === S.room; })) S.room = rs[0].key;
    var room = rs.filter(function (r) { return r.key === S.room; })[0], members = S.people.filter(function (p) { return memberOf(p, room); });
    var h = '<header>' + ICON + '<b>Messages</b><button data-x="close" aria-label="Close">✕</button></header>';
    h += '<div class="tabs" role="tablist">' + rs.map(function (r) { var u = unread(r.key); return '<button role="tab" data-room="' + r.key + '" aria-current="' + (r.key === S.room) + '">' + esc(r.label) + (u && r.key !== S.room ? '<span class="n">' + u + '</span>' : '') + '</button>'; }).join('') + '</div>';
    h += '<div class="sub"><span>' + esc(room.hint) + '</span></div>';
    if (false) {
      h += '<div class="mem">' + S.people.map(function (p) { var on = memberOf(p, room), byAccess = A.areasOf(p).indexOf(room.area) >= 0 || p.is_owner;
        return '<label><input type="checkbox" data-mem="' + esc(p.id) + '"' + (on ? ' checked' : '') + (me.is_owner && !p.is_owner ? '' : ' disabled') + '>' + esc((p.full_name || p.username || '').trim()) + '<small>' + (p.is_owner ? 'owner' : byAccess ? 'by access' : 'added') + '</small></label>'; }).join('') +
        '<p class="small" style="color:var(--muted,#5b6b7b);margin:10px 0 0">' + (me.is_owner ? 'Tick or untick to add or remove someone from this room.' : 'Only the owner can change who is in a room.') + '</p></div>';
    } else {
      var list = S.msgs.filter(function (m) { return m.ch === ch(room.key); }).sort(function (a, b) { return a.at < b.at ? -1 : 1; }), lastDay = '';
      h += '<div class="list" id="chatList">' + (list.length ? list.map(function (m) {
        var day = new Date(m.at).toDateString(), d = day !== lastDay ? '<div class="day">' + (day === new Date().toDateString() ? 'Today' : new Date(m.at).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })) + '</div>' : ''; lastDay = day;
        var mine = m.by === me.id, nm = m.byName || nameOf(m.by);
        return d + '<div class="m' + (mine ? ' me' : '') + '"><span class="av" title="' + esc(nm) + '">' + esc(initials(nm)) + '</span><div><div class="who">' + (mine ? '' : esc(nm) + ' · ') + when(m.at) + (mine || me.is_owner ? '<button class="del" data-del="' + esc(m.id) + '" aria-label="Delete message">delete</button>' : '') + '</div><div class="bub" dir="auto">' + esc(m.text) + '</div></div></div>';
      }).join('') : '<div class="empty">No messages in ' + esc(room.label) + ' yet.<br>Write the first one below.</div>') + '</div>';
      h += '<form id="chatForm"><textarea id="chatText" rows="1" dir="auto" placeholder="Message ' + esc(room.label) + '…" aria-label="Message"></textarea><button type="submit"' + (A.canWrite ? '' : ' disabled title="View-only accounts cannot send"') + '>Send</button></form>';
      var last = list.length ? list[list.length - 1].at : ''; if (last) setSeen(ch(room.key), last);
    }
    var keep = document.getElementById('chatText'), draft = keep ? keep.value : '';
    box.innerHTML = h; bind();
    var ta = document.getElementById('chatText'); if (ta) { ta.value = draft; if (S.focus) { ta.focus(); S.focus = false; } }
    var l = document.getElementById('chatList'); if (l) l.scrollTop = l.scrollHeight;
    drawBtn(); if (A.teamBadge) A.teamBadge();
  }
  function bind() {
    box.querySelectorAll('[data-x="close"]').forEach(function (b) { b.onclick = function () { S.open = false; box.hidden = true; }; });
    box.querySelectorAll('[data-room]').forEach(function (b) { b.onclick = function () { S.room = b.getAttribute('data-room'); S.members = false; try { localStorage.setItem('aticChatRoom_' + me.id, S.room); } catch (e) {} S.focus = true; draw(); }; });
    var mb = box.querySelector('[data-x="members"]'); if (mb) mb.onclick = function () { S.members = !S.members; draw(); };
    box.querySelectorAll('[data-mem]').forEach(function (c) { c.onchange = function () { setMember(c.getAttribute('data-mem'), c.checked); }; });
    box.querySelectorAll('[data-del]').forEach(function (b) { b.onclick = function () { var id = b.getAttribute('data-del'); A.planner.del('team', id).then(load).catch(function (e) { A.toast && A.toast('Could not delete: ' + e.message); }); }; });
    var f = document.getElementById('chatForm'); if (f) {
      var ta = document.getElementById('chatText');
      ta.onkeydown = function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } };
      ta.oninput = function () { ta.style.height = 'auto'; ta.style.height = Math.min(110, ta.scrollHeight) + 'px'; };
      f.onsubmit = function (e) { e.preventDefault(); send(); };
    }
  }
  async function send() {
    var ta = document.getElementById('chatText'), text = (ta.value || '').trim(); if (!text || !A.canWrite) return;
    var room = S.room, at = new Date().toISOString(), id = 'r' + room + '_' + at.replace(/\D/g, '') + '_' + Math.random().toString(36).slice(2, 6);
    var doc = { kind: 'msg', ch: ch(room), text: text.slice(0, 4000), by: me.id, byName: (me.full_name || me.username || '').trim(), at: at };
    ta.value = ''; S.msgs.push(Object.assign({ id: id }, doc)); S.focus = true; draw();
    try { await A.planner.set('team', id, doc); } catch (e) { S.msgs = S.msgs.filter(function (m) { return m.id !== id; }); document.getElementById('chatText').value = text; draw(); A.toast && A.toast('Not sent: ' + (e.message || e)); }
  }
  async function setMember(id, on) {
    var r = S.room, base = ROOMS.filter(function (x) { return x.key === r; })[0], p = S.people.filter(function (x) { return x.id === id; })[0]; if (!p || !me.is_owner) return;
    var o = S.cfg[r] = S.cfg[r] || { add: [], remove: [] }, byAccess = A.areasOf(p).indexOf(base.area) >= 0;
    o.add = (o.add || []).filter(function (x) { return x !== id; }); o.remove = (o.remove || []).filter(function (x) { return x !== id; });
    if (on && !byAccess) o.add.push(id); if (!on && byAccess) o.remove.push(id);
    try { await A.docs.save('chat_rooms', S.cfg); } catch (e) { A.toast && A.toast('Not saved: ' + (e.message || e)); }
    draw();
  }
  async function load() {
    if (S.loading) { S.again = true; return; } S.loading = true;
    try {
      var r = await A.sb.from('planner_docs').select('id,data').eq('coll', 'team');
      if (!r.error) S.msgs = r.data.map(function (x) { return Object.assign({ id: x.id }, x.data); }).filter(function (m) { return /^room:/.test(m.ch || ''); });
    } catch (e) {}
    S.loading = false; draw(); try { document.dispatchEvent(new Event('atic-chat-ready')); } catch (e) {} if (S.again) { S.again = false; load(); }
  }
  async function boot() {
    try { var p = await A.sb.from('profiles').select('id,full_name,username,role,areas,is_owner'); if (!p.error && p.data) S.people = p.data; } catch (e) {}
    try { var c = await A.sb.from('app_docs').select('data').eq('name', 'chat_rooms').maybeSingle(); S.cfg = (c.data && c.data.data) || {}; } catch (e) {}
    await load();
    S.chan = A.planner.subscribe(function (p) { var c = p && ((p.new && p.new.coll) || (p.old && p.old.coll)); if (!c || c === 'team') load(); });
  }
  /* 15 Dec 2026: Messages opens the full Team page again (no small window). The rooms live there. */
  btn.onclick = function () { var rs = myRooms(), r = rs.filter(function (x) { return x.key === S.room; })[0] || rs[0]; location.href = 'team.html' + (r ? '#room:' + r.key : ''); };
  if (A.page === 'team') btn.style.display = 'none';
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && S.open) { S.open = false; box.hidden = true; } });
  window.ATIC_CHAT = { open: function (room) { if (room) S.room = room; S.open = true; box.hidden = false; draw(); }, rooms: myRooms, reload: load };
  drawBtn(); boot();
})();
