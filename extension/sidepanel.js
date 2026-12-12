// MCR side panel widget: a compact control room that lives beside any tab.
import * as store from './lib/store.js';
import * as engine from './lib/engine.js';
import { draftReply, dailyBrief, TONES } from './lib/ai.js';
import { STATUS, annotate, waitingOnOthers, doNext, pressure, ruleBrief, actionTitle, ageDays, readMinutes, dueHint, firstName, startOfToday } from './lib/status.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (s = '') => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const P = {
  refresh: '<path d="M20 11a8 8 0 10-2.3 5.7"/><path d="M20 4v7h-7"/>', expand: '<path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', spark: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/>',
  reply: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 016 6v3"/>', check: '<path d="M5 12l5 5L20 7"/>', flag: '<path d="M5 21V4h11l-1.5 4L16 12H5"/>',
  open: '<path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5"/>', shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
  ban: '<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/>', cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
};
const ic = (n, s = 15) => `<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${P[n] || ''}</svg>`;
const AV = ['#7c5cff', '#22c55e', '#ec4899', '#06b6d4', '#f97316', '#3b82f6', '#ef4444', '#14b8a6', '#a855f7', '#eab308'];
const hash = (s) => [...(s || '')].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const initials = (n = '?') => n.replace(/[^\p{L}\s]/gu, '').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';
const avatar = (n, e) => `<span class="av" style="background:${AV[hash(e || n) % AV.length]}">${esc(initials(n))}</span>`;
const ago = (ts) => { const d = (Date.now() - ts) / 1000; return d < 60 ? 'now' : d < 3600 ? Math.floor(d / 60) + 'm' : d < 86400 ? Math.floor(d / 3600) + 'h' : Math.floor(d / 86400) + 'd'; };
const fmtTime = (ts) => new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });

const S = { accounts: [], raw: [], sent: [], events: [], settings: {}, brief: null, view: 'next', open: null, reply: null, draft: {}, instr: {}, tone: 'professional', hidden: new Set(), busy: {} };

function toast(msg, err = false) {
  const t = $('#toast'); t.textContent = msg; t.className = 'toast show' + (err ? ' err' : '');
  clearTimeout(t._h); t._h = setTimeout(() => (t.className = 'toast'), err ? 5000 : 2400);
}
async function withBusy(k, fn) {
  if (S.busy[k]) return; S.busy[k] = true; render();
  try { return await fn(); } catch (e) { console.error(e); toast(e.message || String(e), true); } finally { S.busy[k] = false; render(); }
}
async function reload() {
  [S.accounts, S.raw, S.sent, S.events, S.settings, S.brief] = await Promise.all([store.getAccounts(), store.getMessages(), store.getSent(), store.getEvents(), store.getSettings(), store.get('brief', null)]);
  document.body.dataset.theme = S.settings.theme || 'dark';
}
const acc = (id) => S.accounts.find((a) => a.id === id) || { color: '#666', email: '?' };
const vips = () => (S.settings.vipSenders || '').split(/[\n,;]+/).map((x) => x.trim().toLowerCase()).filter(Boolean);
const isVip = (m) => vips().some((v) => m.from.email === v || (m.from.email.split('@')[1] || '') === v);
const isHigh = (m) => m.category === 'Priority' || isVip(m) || (m.aiPriority || 0) >= 4 || (m.status === 'reply' && ageDays(m.date) >= 7);

// Opens (or focuses) the full dashboard, optionally at a deep link.
async function openFull(h = '') {
  const url = 'dashboard.html' + (h ? '#' + h : '');
  if (typeof chrome === 'undefined' || !chrome.tabs) return window.open(url, '_blank');
  const full = chrome.runtime.getURL(url);
  const [tab] = await chrome.tabs.query({ url: chrome.runtime.getURL('dashboard.html') + '*' });
  if (tab) { await chrome.tabs.update(tab.id, { active: true, url: full }); await chrome.windows.update(tab.windowId, { focused: true }); }
  else await chrome.tabs.create({ url: full });
}

function derive() {
  const all = annotate(S.raw);
  const ms = all.filter((m) => !S.hidden.has(m.accountId));
  const sent = S.sent.filter((s) => !S.hidden.has(s.accountId));
  const events = S.events.filter((e) => !S.hidden.has(e.accountId)).sort((a, b) => a.start - b.start);
  const waiting = waitingOnOthers(sent, all);
  const by = (st) => ms.filter((m) => m.status === st);
  return {
    ms, waiting, events,
    lists: {
      next: doNext(ms, isVip).slice(0, 8), reply: by('reply').sort((a, b) => a.date - b.date), approve: by('approve'), flag: by('flag'), toread: by('toread'),
      new: ms.filter((m) => m.isNew), done: by('done'), risk: ms.filter((m) => m.risk.level !== 'low').sort((a, b) => b.risk.score - a.risk.score), feed: ms.slice(0, 20),
    },
    press: pressure(ms, waiting, events),
  };
}

function gauge(p) {
  const r = 46, cx = 56, cy = 56, len = Math.PI * r, a = Math.PI * (1 - p.score / 100);
  return `<svg viewBox="0 0 112 82" width="112"><defs><linearGradient id="spg" x1="0" x2="1"><stop offset="0" stop-color="#4ade80"/><stop offset=".5" stop-color="#facc15"/><stop offset="1" stop-color="#ff4d5e"/></linearGradient></defs>
    <path d="M${cx - r} ${cy} A${r} ${r} 0 0 1 ${cx + r} ${cy}" fill="none" stroke="rgba(60,110,190,.35)" stroke-width="10" stroke-linecap="round"/>
    <path d="M${cx - r} ${cy} A${r} ${r} 0 0 1 ${cx + r} ${cy}" fill="none" stroke="url(#spg)" stroke-width="10" stroke-linecap="round" stroke-dasharray="${len * p.score / 100} ${len}"/>
    <line x1="${cx}" y1="${cy}" x2="${cx + (r - 10) * Math.cos(a)}" y2="${cy - (r - 10) * Math.sin(a)}" stroke="var(--text)" stroke-width="3" stroke-linecap="round"/><circle cx="${cx}" cy="${cy}" r="5" fill="var(--text)"/>
    <text x="${cx}" y="${cy + 22}" text-anchor="middle" style="fill:var(--text);font-size:19px;font-weight:700">${p.score}</text></svg>`;
}

const TILES = [['reply', 'Reply'], ['approve', 'Approve'], ['flag', 'Flags'], ['toread', 'To read'], ['waiting', 'Waiting'], ['new', 'New today'], ['done', 'Done'], ['risk', 'Risk']];
const VIEWS = { next: 'Do next', reply: 'Reply needed', approve: 'Approve & act', flag: 'Follow-up flags', toread: 'To read', waiting: 'Waiting on others', new: 'New today', done: 'Done today', risk: 'Risk alerts', feed: 'Live feed' };
const colorOf = (v) => (v === 'risk' ? '#ff4d5e' : v === 'next' || v === 'feed' ? 'var(--accent)' : STATUS[v]?.color);

function itemHtml(m, i) {
  const st = STATUS[m.status];
  const c = m.risk.level === 'high' ? '#ff4d5e' : st?.color || 'var(--line2)';
  const open = S.open === m.uid;
  const a = acc(m.accountId);
  const quick = a.mode === 'session' && !a.demo;
  const tags = [];
  if (st && S.view !== m.status) tags.push(`<span class="tg" style="color:${st.color}">${st.label}</span>`);
  if (isHigh(m) && ['reply', 'approve', 'flag'].includes(m.status)) tags.push('<span class="tg hi">High</span>');
  if (m.status === 'approve' && dueHint(m)) tags.push(`<span class="tg" style="color:var(--amber)">due ${esc(dueHint(m))}</span>`);
  if (m.risk.level !== 'low') tags.push(`<span class="tg risk-${m.risk.level}">${ic('shield', 10)} ${m.risk.score}</span>`);
  if (m.status === 'toread') tags.push(`<span class="tg">${readMinutes(m)} min</span>`);
  tags.push(`<span class="tg"><i style="width:7px;height:7px;border-radius:50%;background:${a.color};display:inline-block"></i>${esc(m.category)}</span>`);
  const more = open ? `<div class="more">
      ${m.risk.level !== 'low' ? `<div class="why"><b>${m.risk.level === 'high' ? '⛔ Likely phishing or fraud' : '⚠ Be careful'}</b><ul>${m.risk.reasons.slice(0, 3).map((r) => `<li>${esc(r)}</li>`).join('')}</ul></div>` : ''}
      <div class="snip pii">${esc(m.snippet)}</div>
      <div class="acts">
        ${m.risk.level !== 'high' && m.status !== 'done' ? `<button class="btn sm primary" data-qr="${m.uid}">${ic('reply', 12)} Reply</button>` : ''}
        <button class="btn sm" data-done="${m.uid}">${ic('check', 12)} ${m.status === 'done' ? 'Undo' : 'Done'}</button>
        <button class="btn sm" data-flag="${m.uid}">${ic('flag', 12)} ${m.flagged || m.localFlag ? 'Unflag' : 'Flag'}</button>
        ${m.webLink ? `<button class="btn sm" data-web="${m.uid}">${ic('open', 12)} Mail</button>` : ''}
        <button class="btn sm" data-full="open:${encodeURIComponent(m.uid)}">${ic('expand', 12)} Full</button>
      </div>
      ${S.reply === m.uid ? `<div class="qr">
        <div class="line"><select id="qrTone">${Object.keys(TONES).map((t) => `<option value="${t}" ${t === S.tone ? 'selected' : ''}>${t[0].toUpperCase() + t.slice(1)}</option>`).join('')}</select>
          <input id="qrInstr" placeholder="What should Claude say?" value="${esc(S.instr[m.uid] || '')}"></div>
        <button class="btn sm" data-draft="${m.uid}"><span class="${S.busy.draft ? 'spin' : ''}">${ic('spark', 12)}</span> ${S.busy.draft ? 'Drafting…' : 'Draft with AI'}</button>
        <textarea id="qrBox" placeholder="Write a reply, or let Claude draft one.">${esc(S.draft[m.uid] || '')}</textarea>
        <button class="btn sm primary" data-send="${m.uid}">${S.busy.send ? 'Sending…' : quick ? `${ic('open', 12)} Open in ${m.provider === 'gmail' ? 'Gmail' : 'Outlook'} with draft` : `${ic('reply', 12)} Send to ${esc(firstName(m.from.name))}`}</button>
      </div>` : ''}
    </div>` : '';
  return `<div class="it" style="--c:${c}"><div class="top" data-toggle="${m.uid}">${S.view === 'next' ? `<span class="num">${i + 1}</span>` : ''}${avatar(m.from.name, m.from.email)}<span class="nm pii">${esc(m.from.name)}</span><span class="ag">${ago(m.date)}</span></div>
    <div class="tt pii" data-toggle="${m.uid}">${esc(['reply', 'approve', 'flag'].includes(m.status) ? actionTitle(m) : m.subject)}</div><div class="tags">${tags.join('')}</div>${more}</div>`;
}

function render() {
  const D = derive();
  const last = Math.max(0, ...S.accounts.map((a) => a.lastSync || 0));
  $('#spSync').textContent = S.settings.demoMode ? 'Demo · sample data' : last ? `Synced ${ago(last)} ago · ${S.accounts.length} mailbox${S.accounts.length === 1 ? '' : 'es'}` : 'Mail Control Room';
  $('#spTools').innerHTML =
    `<button class="tb" data-tool="sync" title="Sync now"><span class="${S.busy.sync ? 'spin' : ''}">${ic('refresh', 16)}</span></button>` +
    `<button class="tb ${document.body.classList.contains('privacy') ? 'on' : ''}" data-tool="privacy" title="Privacy blur">${ic('eye', 16)}</button>` +
    `<button class="tb" data-tool="theme" title="Light / dark">${ic('sun', 16)}</button>` +
    `<button class="tb" data-full="" title="Open full control room">${ic('expand', 16)}</button>`;
  $('#spAccts').innerHTML = S.accounts.map((a) => `<button class="adot ${S.hidden.has(a.id) ? 'off' : ''}" data-chip="${a.id}" title="${esc(a.error || a.email)}"><i style="background:${a.color}"></i><span class="pii">${esc(a.email)}</span>${a.status !== 'ok' ? '<em class="bad">!</em>' : ''}</button>`).join('');

  if (!S.accounts.length) {
    $('#spMain').innerHTML = `<div class="card empty-sp"><b>Welcome to MCR</b>Every inbox in one control room, right here beside your tabs.<div class="acts" style="justify-content:center;margin-top:14px"><button class="btn primary" data-full="connect">Connect mailboxes</button><button class="btn" data-tool="demo">Try demo data</button></div></div>`;
    return;
  }

  const L = D.lists;
  const counts = { ...Object.fromEntries(Object.entries(L).map(([k, v]) => [k, v.length])), waiting: D.waiting.length };
  const list = S.view === 'waiting' ? D.waiting : L[S.view] || [];
  const nxt = D.events.find((e) => e.end > Date.now());
  const brief = S.brief?.items?.length ? S.brief : { items: ruleBrief(D.ms, D.waiting, D.events), at: Date.now(), source: 'Rules' };

  $('#spMain').innerHTML = `
    <div class="card sp-press">${gauge(D.press)}<div class="lbl"><b style="color:${D.press.score >= 75 ? 'var(--red)' : D.press.score >= 50 ? 'var(--amber)' : 'var(--green)'}">${D.press.label}</b><span>${esc(D.press.driver)}</span>
      <div class="mini-stats"><div><b>${D.ms.filter((m) => m.unread).length}</b>unread</div><div><b>${L.reply.length}</b>owed</div><div><b style="color:${L.risk.some((m) => m.risk.level === 'high') ? 'var(--red)' : 'inherit'}">${L.risk.length}</b>risky</div></div></div></div>
    <div class="tiles">${TILES.map(([id, l]) => `<button class="tile ${S.view === id ? 'on' : ''}" style="--c:${colorOf(id)}" data-view="${id}"><div class="v">${counts[id]}</div><div class="l">${l}</div></button>`).join('')}</div>
    ${nxt ? `<div class="card next-meet">${ic('cal', 18)}<div style="min-width:0;flex:1"><b class="pii">${esc(nxt.title)}</b><span class="muted small">${new Date(nxt.start) < new Date(startOfToday() + 864e5) ? 'Today' : new Date(nxt.start).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' })} · <span class="tm">${fmtTime(nxt.start)}</span></span></div>${nxt.joinUrl ? `<a class="btn sm" href="${esc(nxt.joinUrl)}" target="_blank" rel="noopener">Join</a>` : ''}</div>` : ''}
    <div class="seg-row">${['next', 'reply', 'approve', 'risk', 'feed'].map((v) => `<button class="${S.view === v ? 'on' : ''}" data-view="${v}">${VIEWS[v]}</button>`).join('')}</div>
    <div class="list-h" style="--c:${colorOf(S.view)}"><b>${VIEWS[S.view]}</b><span>${list.length} ${S.view === 'next' ? 'ranked by urgency' : 'items'}</span></div>
    ${list.length ? (S.view === 'waiting'
      ? list.map((s) => `<div class="it" style="--c:var(--gray)"><div class="top"><span class="av" style="background:#475569">${initials(s.to)}</span><span class="nm pii">To ${esc(s.to)}</span><span class="ag">${ago(s.date)}</span></div><div class="tt pii">${esc(s.subject)}</div>
          <div class="acts" style="margin:0"><a class="btn sm" href="mailto:${esc(s.to.split(',')[0])}?subject=${encodeURIComponent('Re: ' + s.subject)}&body=${encodeURIComponent('Hi,\n\nJust following up on this. Any update?\n\nThanks')}">${ic('reply', 12)} Nudge</a></div></div>`).join('')
      : list.slice(0, 25).map(itemHtml).join(''))
      : `<div class="empty-sp"><b>All clear</b>${S.view === 'waiting' ? 'Needs a full-access connection to see sent mail.' : 'Nothing here right now.'}</div>`}
    <details class="card brief" ${S.briefOpen ? 'open' : ''}><summary>AI daily brief <span class="r">${brief.source === 'Rules' ? 'rules' : 'Claude'} · ${fmtTime(brief.at)}</span></summary>
      <ul>${brief.items.map((b) => `<li class="pii">${esc(b)}</li>`).join('')}</ul>
      <button class="btn sm" data-tool="brief" style="margin-top:8px">${S.busy.brief ? '<span class="spin">⟳</span> Writing…' : `${ic('spark', 12)} Refresh brief`}</button></details>
    ${counts.risk || L.feed.some((m) => m.unsubscribe && !m.unsubscribed) ? `<div class="acts" style="margin:0"><button class="btn sm" data-full="status:risk">${ic('shield', 12)} Review risks</button><button class="btn sm" data-full="status:unsub">${ic('ban', 12)} Clean up subscriptions</button></div>` : ''}`;
}

// ---------- demo AI (no key) ----------
function demoDraft(m, tone, instr) {
  const core = instr ? instr.charAt(0).toUpperCase() + instr.slice(1).replace(/\.?$/, '.') : tone === 'decline' ? "Thanks for thinking of me, but I can't take this on right now." : tone === 'accept' ? "Happy to go ahead. I'll share next steps by tomorrow." : `Thanks for your note on "${m.subject.replace(/^(re|fw):\s*/i, '')}". I'll come back to you with a clear answer by Thursday.`;
  return `Hi ${firstName(m.from.name)},\n\n${core}\n\n${S.settings.signature || 'Best regards,\n' + (S.settings.yourName || 'Kiran')}`;
}

// ---------- events ----------
document.addEventListener('click', async (e) => {
  const t = e.target.closest('[data-full],[data-tool],[data-view],[data-toggle],[data-chip],[data-done],[data-flag],[data-web],[data-qr],[data-draft],[data-send]');
  if (!t) return;
  const d = t.dataset;
  if (d.full !== undefined) return openFull(d.full);
  if (d.view) { S.view = d.view; S.open = null; S.reply = null; render(); $('#spMain').scrollTop = 0; return; }
  if (d.toggle) { S.open = S.open === d.toggle ? null : d.toggle; S.reply = null; return render(); }
  if (d.chip) { S.hidden.has(d.chip) ? S.hidden.delete(d.chip) : S.hidden.add(d.chip); return render(); }
  const m = () => annotate(S.raw).find((x) => x.uid === (d.done || d.flag || d.web || d.qr || d.draft || d.send));
  if (d.done) { const x = m(); S.raw = x.status === 'done' ? await engine.undoDone(x) : await engine.markDone(x); S.open = null; toast(x.status === 'done' ? 'Back in the queue' : 'Done ✓'); return render(); }
  if (d.flag) return withBusy('act', async () => { S.raw = await engine.toggleFlag(m()); });
  if (d.web) return window.open(m().webLink, '_blank', 'noopener');
  if (d.qr) { S.reply = S.reply === d.qr ? null : d.qr; render(); return $('#qrInstr')?.focus(); }
  if (d.draft) return withBusy('draft', async () => {
    const x = m(); S.tone = $('#qrTone').value; S.instr[x.uid] = $('#qrInstr').value;
    if (S.settings.demoMode && !S.settings.anthropicKey) { await new Promise((r) => setTimeout(r, 800)); S.draft[x.uid] = demoDraft(x, S.tone, S.instr[x.uid]); return; }
    S.draft[x.uid] = await draftReply(S.settings, x, x.snippet, { tone: S.tone, instructions: S.instr[x.uid] });
  });
  if (d.send) return withBusy('send', async () => {
    const x = m(); const body = $('#qrBox').value.trim();
    if (!body) throw new Error('Write a reply first.');
    const r = await engine.sendReply(x, body);
    S.raw = r.msgs; delete S.draft[x.uid]; S.reply = null; S.open = null;
    toast(S.settings.demoMode ? 'Demo: marked as sent (nothing sent).' : r.opened ? 'Draft opened. Press Send there.' : 'Reply sent ✓');
  });
  if (d.tool === 'sync') return withBusy('sync', async () => { if (S.accounts.some((a) => a.provider === 'gmail' && a.mode === 'session') || S.settings.demoMode || S.accounts.length) await engine.syncAll({ interactive: false }); await reload(); });
  if (d.tool === 'privacy') { document.body.classList.toggle('privacy'); return render(); }
  if (d.tool === 'theme') { S.settings = await store.saveSettings({ theme: S.settings.theme === 'light' ? 'dark' : 'light' }); document.body.dataset.theme = S.settings.theme; return; }
  if (d.tool === 'demo') { await engine.loadDemo(); await reload(); return render(); }
  if (d.tool === 'brief') { S.briefOpen = true; return withBusy('brief', async () => {
    const D = derive();
    const items = !S.settings.anthropicKey ? ruleBrief(D.ms, D.waiting, D.events)
      : await dailyBrief(S.settings, { items: D.ms.filter((x) => ['reply', 'approve', 'flag'].includes(x.status) || x.risk.level !== 'low'), waiting: D.waiting, events: D.events.filter((ev) => ev.end > Date.now()) });
    S.brief = { items, at: Date.now(), source: S.settings.anthropicKey ? 'Claude' : 'Rules' }; await store.set({ brief: S.brief });
  }); }
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'qrBox' && S.reply) S.draft[S.reply] = e.target.value;
  if (e.target.id === 'qrInstr' && S.reply) S.instr[S.reply] = e.target.value;
});
document.addEventListener('toggle', (e) => { if (e.target.matches?.('details.brief')) S.briefOpen = e.target.open; }, true);

store.onChange(async (ch) => {
  if ((ch.messages || ch.accounts || ch.events || ch.settings || ch.brief) && !Object.values(S.busy).some(Boolean) && !['TEXTAREA', 'INPUT'].includes(document.activeElement.tagName)) { await reload(); render(); }
});
setInterval(() => { if (!['TEXTAREA', 'INPUT'].includes(document.activeElement.tagName) && !Object.values(S.busy).some(Boolean)) render(); }, 60000);

(async () => { await reload(); render(); })();
