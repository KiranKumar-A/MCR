import * as store from './lib/store.js';
import * as engine from './lib/engine.js';
import { CATEGORIES, parseRules } from './lib/classify.js';
import { draftReply, summarize, triage, htmlToText, dailyBrief, TONES } from './lib/ai.js';
import { redirectUrl } from './lib/auth.js';
import { STATUSES, STATUS, annotate, waitingOnOthers, doNext, pressure, clashes, ruleBrief, actionTitle, ageDays, readMinutes, dueHint, startOfToday, firstName } from './lib/status.js';
import { signInUrl as GMAIL_SIGNIN } from './lib/providers/gmail-session.js';
import { signInUrls as OUTLOOK_SIGNIN } from './lib/providers/outlook-session.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (s = '') => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- icons ----------
const PATHS = {
  reply: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 016 6v3"/>', bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  flag: '<path d="M5 21V4h11l-1.5 4L16 12H5"/>', book: '<rect x="5" y="4" width="14" height="16" rx="2"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
  check: '<path d="M5 12l5 5L20 7"/>', refresh: '<path d="M20 11a8 8 0 10-2.3 5.7"/><path d="M20 4v7h-7"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 00-1-1H5a1 1 0 00-1 1v10a1 1 0 001 1h3"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 015 .5c0 1.5-2.5 2-2.5 3.5"/><path d="M12 17h.01"/>',
  gear: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  open: '<path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>', ban: '<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/>',
  spark: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/>', archive: '<rect x="3" y="4" width="18" height="4" rx="1"/><path d="M5 8v11a1 1 0 001 1h12a1 1 0 001-1V8M10 12h4"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>', inbox: '<path d="M3 13l3-8h12l3 8v6H3z"/><path d="M3 13h5l1 2h6l1-2h5"/>',
  tag: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="7.5" r="1.5"/>', key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3"/>',
};
const ic = (n, s = 16) => `<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${PATHS[n] || ''}</svg>`;
const CAT_COLORS = { Priority: '#ff4d5e', Work: '#4cc2ff', Personal: '#3ddc97', Finance: '#ffb020', Travel: '#22d3ee', Newsletters: '#a78bfa', Promotions: '#ff7eb6', Social: '#82aaff', Notifications: '#94a3b8' };
const AV_COLORS = ['#7c5cff', '#22c55e', '#ec4899', '#06b6d4', '#f97316', '#3b82f6', '#ef4444', '#14b8a6', '#a855f7', '#eab308'];

// ---------- state ----------
const S = {
  tab: 'dashboard', status: 'reply',
  accounts: [], raw: [], sent: [], events: [], settings: {}, brief: null,
  hidden: new Set(), search: '', selected: null, body: null, bodyFor: null, bodyErr: null,
  summary: {}, draft: {}, tone: 'professional', instr: '', showImages: false, bannerHidden: false,
  busy: {},
};

let pendingOpen = null, pendingConnect = false;
function parseHash() {
  const h = decodeURIComponent(location.hash.slice(1));
  if (h.startsWith('open:')) { pendingOpen = h.slice(5); return; }
  if (h === 'connect') { pendingConnect = true; return; }
  if (h.startsWith('status:')) { S.tab = 'status'; S.status = h.slice(7) || 'reply'; }
  else if (['dashboard', 'calendar', 'insights'].includes(h)) S.tab = h;
}

// ---------- helpers ----------
function toast(msg, err = false) {
  const t = $('#toast');
  t.textContent = msg; t.className = 'toast show' + (err ? ' err' : '');
  clearTimeout(t._h); t._h = setTimeout(() => (t.className = 'toast'), err ? 6000 : 2800);
}
const acc = (id) => S.accounts.find((a) => a.id === id) || { color: '#666', email: '?' };
function ago(ts) {
  const d = (Date.now() - ts) / 1000;
  if (d < 60) return 'now'; if (d < 3600) return Math.floor(d / 60) + 'm';
  if (d < 86400) return Math.floor(d / 3600) + 'h';
  return Math.floor(d / 86400) + 'd';
}
const fmtTime = (ts) => new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
const fmtDay = (ts) => new Date(ts).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
function relDay(ts) {
  const d0 = startOfToday(); const diff = Math.floor((ts - d0) / 864e5);
  if (diff === 0) return 'Today'; if (diff === 1) return 'Tomorrow'; if (diff === -1) return 'Yesterday';
  return new Date(ts).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' });
}
const initials = (n = '?') => n.replace(/[^\p{L}\s]/gu, '').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';
const hash = (s) => [...(s || '')].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const avatar = (name, email, cls = '') => `<span class="av ${cls}" style="background:${AV_COLORS[hash(email || name) % AV_COLORS.length]}">${esc(initials(name))}</span>`;
const vipList = () => (S.settings.vipSenders || '').split(/[\n,;]+/).map((x) => x.trim().toLowerCase()).filter(Boolean);
const isVip = (m) => { const d = m.from.email.split('@')[1] || ''; return vipList().some((v) => m.from.email === v || d === v); };
const isHigh = (m) => m.category === 'Priority' || isVip(m) || (m.aiPriority || 0) >= 4 || (m.status === 'reply' && ageDays(m.date) >= 7);

async function withBusy(key, fn) {
  if (S.busy[key]) return;
  S.busy[key] = true; render();
  try { return await fn(); } catch (e) { console.error(e); toast(e.message || String(e), true); }
  finally { S.busy[key] = false; render(); }
}

async function reload() {
  [S.accounts, S.raw, S.sent, S.events, S.settings, S.brief] = await Promise.all([
    store.getAccounts(), store.getMessages(), store.getSent(), store.getEvents(), store.getSettings(), store.get('brief', null)]);
  document.body.dataset.theme = S.settings.theme || 'dark';
}

// Derived data for the current filters.
function derive() {
  const q = S.search.trim().toLowerCase();
  const shown = (a) => !S.hidden.has(a.accountId);
  let ms = annotate(S.raw).filter(shown);
  if (q) ms = ms.filter((m) => `${m.from.name} ${m.from.email} ${m.subject} ${m.snippet} ${m.status} ${m.category}`.toLowerCase().includes(q));
  const sent = S.sent.filter(shown);
  const events = S.events.filter(shown).sort((a, b) => a.start - b.start);
  const waiting = waitingOnOthers(sent, annotate(S.raw));
  const by = (st) => ms.filter((m) => m.status === st);
  const lists = {
    all: ms, reply: by('reply'), approve: by('approve'), flag: by('flag'), toread: by('toread'),
    waiting, new: ms.filter((m) => m.isNew), done: by('done'),
    risk: ms.filter((m) => m.risk.level !== 'low').sort((a, b) => b.risk.score - a.risk.score),
    unsub: ms.filter((m) => m.unsubscribe && !m.unsubscribed),
  };
  for (const c of CATEGORIES) lists['cat:' + c] = ms.filter((m) => m.category === c);
  lists.reply.sort((a, b) => a.date - b.date);
  return { ms, sent, events, waiting, lists, next: doNext(ms, isVip), press: pressure(ms, waiting, events) };
}

function go(tab, status) {
  S.tab = tab; if (status) S.status = status;
  S.selected = null;
  location.hash = tab === 'status' ? 'status:' + S.status : tab;
  render();
  $('#view').scrollTop = 0;
}

// ---------- hero ----------
function renderHero(D) {
  const n = S.accounts.length;
  const days = S.settings.lookbackDays;
  $('#subtitle').innerHTML = n
    ? `<span class="pii">${n === 1 ? esc(S.accounts[0].email) : n + ' mailboxes'}</span>, organised by status · ${D.ms.length} emails in the last ${days} days`
    : 'Connect your mailboxes to get started';
  const last = Math.max(0, ...S.accounts.map((a) => a.lastSync || 0));
  const pill = $('#snapPill');
  const demo = S.settings.demoMode;
  pill.className = 'pill' + (!demo && last && Date.now() - last < 30 * 60e3 ? ' live' : '');
  const briefTxt = S.brief ? `AI brief from ${relDay(S.brief.at)} ${fmtTime(S.brief.at)}` : 'Click for an AI brief';
  pill.innerHTML = `<span class="dot"></span><div><b>${demo ? 'DEMO' : last ? (Date.now() - last < 30 * 60e3 ? 'LIVE' : 'SNAPSHOT') : 'OFFLINE'}</b><span>${S.busy.brief ? 'Writing brief…' : last ? `Synced ${ago(last)} ago · ${briefTxt}` : briefTxt}</span></div>`;

  const tb = (id, icon, title, cls = '') => `<button class="tb ${cls}" data-tb="${id}" title="${title}">${icon}</button>`;
  $('#toolbar').innerHTML =
    `<button class="tb wide amber" data-tb="openmail" title="Open your first mailbox">${ic('inbox')} ${S.accounts[0]?.provider === 'gmail' ? 'Gmail' : 'Outlook'}</button>` +
    tb('sync', `<span class="${S.busy.sync ? 'spin' : ''}">${ic('refresh', 18)}</span>`, 'Sync all mailboxes') +
    tb('copy', ic('copy', 18), 'Copy today\'s brief and Do-next list') +
    tb('privacy', ic('eye', 18), 'Privacy blur for screen sharing', document.body.classList.contains('privacy') ? 'on' : '') +
    tb('theme', ic('sun', 18), 'Light / dark theme') +
    tb('full', ic('expand', 18), 'Full screen') +
    tb('triage', `<span class="${S.busy.triage ? 'spin' : ''}">${ic('spark', 18)}</span>`, 'AI triage: let Claude re-sort and prioritise unread mail') +
    tb('help', ic('help', 18), 'Help & shortcuts') +
    tb('settings', ic('gear', 18), 'Settings') +
    `<span class="sep"></span><div class="acct-dots">${S.accounts.map((a) => `<button class="adot ${S.hidden.has(a.id) ? 'off' : ''}" data-chip="${a.id}" title="${esc(a.error || 'Show / hide this mailbox')}"><i style="background:${a.color}"></i><span class="pii">${esc(a.email)}</span>${a.mode === 'session' ? '<em>Quick</em>' : ''}${a.status !== 'ok' ? '<em class="bad">!</em>' : ''}</button>`).join('')}</div>` +
    `<button class="tb wide" data-tb="connect">${ic('plus', 16)} Connect</button>`;

  const tabs = [['dashboard', 'Dashboard'], ['status', 'Mail by status', D.ms.length], ['calendar', 'Calendar'], ['insights', 'Insights']];
  $('#tabs').innerHTML = tabs.map(([id, l, b]) => `<button class="tab ${S.tab === id ? 'on' : ''}" data-tab="${id}">${l}${b !== undefined ? `<span class="badge">${b}</span>` : ''}</button>`).join('');
}

function renderClocks() {
  const parts = (S.settings.clocks || '').split(',').map((p) => p.split('=').map((x) => x.trim())).filter((p) => p.length === 2);
  $('#clocks').innerHTML = parts.slice(0, 3).map(([label, tz]) => {
    let t = '--:--:--';
    try { t = new Date().toLocaleTimeString('en-GB', { timeZone: tz, hour12: false }); } catch {}
    return `<div class="clock"><small>${esc(label)}</small><b>${t}</b></div>`;
  }).join('');
}

function bannerHtml() {
  if (S.bannerHidden) return '';
  let msg = '';
  if (S.settings.demoMode) msg = `<b>Demo mode.</b> You're looking at sample data; nothing is sent. <button class="btn sm" data-act="exitDemo">Exit demo</button> <button class="btn sm primary" data-tb="connect">Connect my mailboxes</button>`;
  else if (!S.accounts.length) msg = `<b>No mailboxes connected.</b> Use <b>Quick login</b> to read the Gmail and Outlook accounts you're already signed in to (no setup needed), or set up full access. <button class="btn sm primary" data-tb="connect">Connect</button> <button class="btn sm" data-act="demo">Try demo data</button>`;
  else {
    const bad = S.accounts.filter((a) => a.status !== 'ok');
    const quick = S.accounts.filter((a) => a.mode === 'session');
    if (bad.length) msg = `<b>Needs attention.</b> ${bad.map((a) => `<span class="pii">${esc(a.email)}</span>: ${esc(a.error)}`).join(' · ')} <button class="btn sm" data-reconnect="${bad[0].id}">Reconnect</button>`;
    else if (quick.length) msg = `<b>Quick login.</b> ${quick.length} mailbox${quick.length > 1 ? 'es are' : ' is'} read through your browser sign-in: you can triage and draft here, and replies open in Gmail / Outlook ready to send. For in-place archive, send and calendar, add full access in Connect.`;
  }
  return msg ? `<div class="banner"><div class="grow">${msg}</div><button class="x" data-act="hideBanner" title="Hide">Hide</button></div>` : '';
}

// ---------- dashboard ----------
function statusCard(id, value, sub) {
  const s = STATUS[id];
  return `<div class="card stat" style="--c:${s.color}" data-go-status="${id}"><div class="h">${ic(s.icon, 18)} ${s.label}</div><div class="v">${value}</div><div class="s">${sub}</div></div>`;
}

function boardCard(m) {
  const tags = [];
  if (isHigh(m)) tags.push('<span class="tg hi">High</span>');
  if (m.status === 'approve' && dueHint(m)) tags.push(`<span class="tg" style="color:var(--amber)">due ${esc(dueHint(m))}</span>`);
  if (m.risk.level !== 'low') tags.push(`<span class="tg risk-${m.risk.level}">${ic('shield', 11)} ${m.risk.score}</span>`);
  if (m.flagged || m.localFlag) tags.push(`<span class="tg" style="color:var(--purple)">${ic('flag', 11)}</span>`);
  if (m.status === 'toread') tags.push(`<span class="tg">${readMinutes(m)} min</span>`);
  if (m.aiWhy || m.aiCategory) tags.push(`<span class="tg ai" title="${esc(m.aiWhy || 'Categorised by Claude')}">AI</span>`);
  tags.push(`<span class="tg" style="border-color:${acc(m.accountId).color}55"><i style="width:7px;height:7px;border-radius:50%;background:${acc(m.accountId).color};display:inline-block"></i>${esc(m.category)}</span>`);
  return `<div class="bcard" data-open="${m.uid}"><div class="top">${avatar(m.from.name, m.from.email)}<span class="nm pii">${esc(m.from.name)}</span><span class="ag">${ago(m.date)}</span></div>
    <div class="tt pii">${esc(m.status === 'toread' ? m.subject : actionTitle(m))}</div><div class="tags">${tags.join('')}</div></div>`;
}

function renderDashboard(D) {
  const L = D.lists;
  const oldest = L.reply[0];
  const appr = L.approve; const dueSoon = appr.filter((m) => dueHint(m)).length;
  const readMin = L.toread.reduce((s, m) => s + readMinutes(m), 0);
  const top3 = D.next.slice(0, 3);
  const verb = (m) => ({ reply: 'Reply', approve: 'Approve', flag: 'Follow up' }[m.status]);
  const brief = S.brief?.items?.length ? S.brief : { items: ruleBrief(D.ms, D.waiting, D.events), at: Date.now(), source: 'Rules' };
  const risks = L.risk.slice(0, 5);
  const subs = unsubGroups(D.ms).filter((g) => !g.done).slice(0, 5);

  $('#view').innerHTML = bannerHtml() + `<div class="dash"><div>
    <div class="status-grid">
      ${statusCard('reply', L.reply.length, oldest ? `oldest waiting ${ageDays(oldest.date)}d` : 'nobody waiting')}
      ${statusCard('approve', appr.length, `${appr.length} approvals · ${dueSoon} with a due date`)}
      ${statusCard('flag', L.flag.length, `${D.ms.filter((m) => m.flagged || m.localFlag).length} flagged in your mailboxes`)}
      ${statusCard('toread', L.toread.length, `about ${readMin || 0} min`)}
      ${statusCard('waiting', D.waiting.length, D.sent.length ? 'you asked, no answer yet' : 'needs full access (sent mail)')}
      ${statusCard('new', L.new.length, `${D.ms.filter((m) => m.unread).length} unread across mailboxes`)}
      ${statusCard('done', L.done.length, 'answered or completed today')}
      <div class="card stat" style="--c:#ff4d5e" data-go-status="risk"><div class="h">${ic('shield', 18)} Risk alerts</div><div class="v">${L.risk.length}</div><div class="s">${L.risk.filter((m) => m.risk.level === 'high').length} high · ${unsubGroups(D.ms).filter((g) => !g.done).length} senders to unsubscribe</div></div>
    </div>

    <div class="donext"><div class="lbl"><b>Do next</b><span>ranked by urgency, age and due date</span></div>
      ${top3.length ? top3.map((m, i) => `<div class="card dn" style="border-left-color:${STATUS[m.status].color}"><div class="n" style="color:${STATUS[m.status].color}">${i + 1}</div><div>
        <div class="t pii">${esc(actionTitle(m))}</div>
        <div class="meta"><span class="chipx" style="--c:${STATUS[m.status].color}">${verb(m)}</span><span class="pii">${esc(m.from.name)}</span> · ${ago(m.date)}</div>
        <div class="acts"><button class="btn sm primary" data-reply="${m.uid}">${ic('reply', 14)} Reply</button><button class="btn sm" data-weblink="${m.uid}">${ic('open', 14)} Open</button><button class="btn sm" data-done="${m.uid}">${ic('check', 14)} Done</button></div>
      </div></div>`).join('') : '<div class="card" style="grid-column:span 3;color:var(--muted)">Nothing to do next. Inbox under control.</div>'}
    </div>

    <div class="board">
      ${['reply', 'approve', 'flag', 'toread'].map((id) => { const s = STATUS[id]; const list = id === 'reply' ? L.reply : L[id];
        return `<div class="card col" style="--c:${s.color}"><div class="col-h"><div class="row">${ic(s.icon, 17)} ${s.label}<b>${list.length}</b></div><div class="sub">${s.sub}</div></div>
        <div class="col-b">${list.length ? list.slice(0, 12).map(boardCard).join('') : '<div class="empty-col">Nothing here. Nice.</div>'}</div></div>`; }).join('')}
      <div class="card col feed" style="--c:var(--cyan)"><div class="col-h"><div class="row" style="color:var(--text);letter-spacing:1.2px;font-size:14px">● LIVE MAIL FEED</div></div>
        <div class="col-b" style="gap:0">${D.ms.slice(0, 14).map((m) => `<div class="fi" data-open="${m.uid}">${avatar(m.from.name, m.from.email)}<div><b class="pii">${esc(m.from.name)}</b><span class="pii">${esc(m.subject)}</span></div></div>`).join('') || '<div class="empty-col">No mail yet</div>'}</div></div>
    </div></div>

    <div class="rail">
      <div class="card pressure"><h3>Inbox pressure <span class="r">0 calm · 100 critical</span></h3>
        <div class="wrap">${gaugeSvg(D.press)}${radarSvg(D)}</div><div class="drv">${esc(D.press.driver)}</div></div>
      <div class="card brief"><h3>AI daily brief <span class="r">${brief.source === 'Rules' ? 'Rule-based · ' : 'Claude · '}${relDay(brief.at)} ${fmtTime(brief.at)} · <button data-act="brief">${S.busy.brief ? 'writing…' : 'refresh'}</button></span></h3>
        <ul>${brief.items.map((b) => `<li class="pii">${esc(b)}</li>`).join('')}</ul>
        ${brief.source === 'Rules' && !S.settings.anthropicKey && !S.settings.demoMode ? '<div class="small dim" style="margin-top:10px">Add an Anthropic API key in Settings for a Claude-written brief.</div>' : ''}</div>
      <div class="card"><h3>Risk watch <span class="r"><button data-go-status="risk">Review →</button></span></h3>
        ${risks.length ? risks.map((m) => `<div class="mini" data-open="${m.uid}">${avatar(m.from.name, m.from.email)}<div class="b"><b class="pii">${esc(m.subject)}</b><span class="pii">${esc(m.from.email)}</span></div><span class="tg risk-${m.risk.level}">${m.risk.score}</span></div>`).join('') : '<div class="muted">No suspicious mail detected.</div>'}</div>
      <div class="card"><h3>Subscriptions <span class="r"><button data-go-status="unsub">Clean up →</button></span></h3>
        ${subs.length ? subs.map((g) => `<div class="mini" data-go-status="unsub">${avatar(g.name, g.email)}<div class="b"><b>${esc(g.name)}</b><span>${esc(g.email)}</span></div><span class="tg">${g.msgs.length}</span></div>`).join('') : '<div class="muted">No subscriptions found.</div>'}</div>
    </div></div>`;
}

function gaugeSvg(p) {
  const r = 78, cx = 100, cy = 100, len = Math.PI * r;
  const a = Math.PI * (1 - p.score / 100);
  const nx = cx + (r - 14) * Math.cos(a), ny = cy - (r - 14) * Math.sin(a);
  const ticks = Array.from({ length: 11 }, (_, i) => { const t = Math.PI * (1 - i / 10); return `<line x1="${cx + (r + 8) * Math.cos(t)}" y1="${cy - (r + 8) * Math.sin(t)}" x2="${cx + (r + 13) * Math.cos(t)}" y2="${cy - (r + 13) * Math.sin(t)}" stroke="rgba(150,190,255,.5)" stroke-width="2"/>`; }).join('');
  return `<svg class="gauge" viewBox="0 0 200 150" width="100%"><defs><linearGradient id="gg" x1="0" x2="1"><stop offset="0" stop-color="#4ade80"/><stop offset=".5" stop-color="#facc15"/><stop offset="1" stop-color="#ff4d5e"/></linearGradient></defs>
    <path d="M${cx - r} ${cy} A${r} ${r} 0 0 1 ${cx + r} ${cy}" fill="none" stroke="rgba(60,110,190,.35)" stroke-width="14" stroke-linecap="round"/>
    <path d="M${cx - r} ${cy} A${r} ${r} 0 0 1 ${cx + r} ${cy}" fill="none" stroke="url(#gg)" stroke-width="14" stroke-linecap="round" stroke-dasharray="${len * p.score / 100} ${len}"/>
    ${ticks}<line x1="${cx}" y1="${cy}" x2="${nx}" y2="${ny}" stroke="var(--text)" stroke-width="3.5" stroke-linecap="round"/><circle cx="${cx}" cy="${cy}" r="7" fill="var(--text)"/>
    <text x="${cx}" y="${cy + 32}" text-anchor="middle" style="fill:var(--text);font-size:30px;font-weight:700">${p.score}</text>
    <text x="${cx}" y="${cy + 48}" text-anchor="middle" style="fill:var(--accent);font-size:11px;font-weight:700;letter-spacing:2px">${p.label}</text></svg>`;
}

function radarSvg(D) {
  const c = 110, R = 98;
  const sectors = { reply: [-80, -10], approve: [-170, -100], flag: [100, 170], toread: [10, 80] };
  const dots = D.ms.filter((m) => sectors[m.status]).slice(0, 40).map((m) => {
    const [a0, a1] = sectors[m.status];
    const ang = (a0 + (hash(m.uid) % 1000) / 1000 * (a1 - a0)) * Math.PI / 180;
    const urgency = Math.min(1, ageDays(m.date) / 21 + (isHigh(m) ? 0.35 : 0));
    const rr = 18 + (1 - urgency) * (R - 26);
    return `<circle cx="${c + rr * Math.cos(ang)}" cy="${c + rr * Math.sin(ang)}" r="${isHigh(m) ? 7 : 5.5}" fill="${STATUS[m.status].color}" opacity=".9"><title>${esc(m.subject)}</title></circle>`;
  }).join('');
  return `<svg class="radar" viewBox="0 0 220 220" width="100%"><defs><radialGradient id="rbg"><stop offset="0" stop-color="rgba(30,80,150,.6)"/><stop offset="1" stop-color="rgba(10,30,70,.4)"/></radialGradient>
    <linearGradient id="sw" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="rgba(52,211,153,0)"/><stop offset="1" stop-color="rgba(52,211,153,.55)"/></linearGradient></defs>
    <circle cx="${c}" cy="${c}" r="${R}" fill="url(#rbg)" stroke="rgba(110,170,255,.5)"/>
    <circle cx="${c}" cy="${c}" r="${R * .66}" fill="none" stroke="rgba(110,170,255,.3)" stroke-dasharray="3 4"/><circle cx="${c}" cy="${c}" r="${R * .33}" fill="none" stroke="rgba(110,170,255,.3)" stroke-dasharray="3 4"/>
    <line x1="${c - R}" y1="${c}" x2="${c + R}" y2="${c}" stroke="rgba(110,170,255,.35)"/><line x1="${c}" y1="${c - R}" x2="${c}" y2="${c + R}" stroke="rgba(110,170,255,.35)"/>
    <path class="sweep" d="M${c} ${c} L${c} ${c - R} A${R} ${R} 0 0 1 ${c + R * Math.sin(Math.PI / 4)} ${c - R * Math.cos(Math.PI / 4)} Z" fill="url(#sw)"/>
    ${dots}<circle cx="${c}" cy="${c}" r="5" fill="#ffb020"/></svg>`;
}

// ---------- mail by status ----------
function renderStatusTab(D) {
  const L = D.lists;
  const navItem = (id, icon, label, sub, count, color) => `<button class="sn ${S.status === id ? 'on' : ''}" data-go-status="${id}" style="--c:${color}"><span style="color:${color}">${ic(icon, 20)}</span><div class="l"><b>${label}</b><span>${sub}</span></div><span class="c">${count}</span></button>`;
  const nav = navItem('all', 'mail', 'All mail', `Last ${S.settings.lookbackDays} days`, L.all.length, 'var(--accent)') +
    STATUSES.map((s) => navItem(s.id, s.icon, s.label, s.sub, L[s.id].length, s.color)).join('') +
    `<div class="sn-h">Protection & clean-up</div>` +
    navItem('risk', 'shield', 'Risk alerts', 'Phishing, fraud and spoofing', L.risk.length, '#ff4d5e') +
    navItem('unsub', 'ban', 'Unsubscribe', 'Newsletters & promotions', unsubGroups(D.ms).filter((g) => !g.done).length, '#ff7eb6') +
    `<div class="sn-h">Categories</div>` +
    CATEGORIES.map((c) => navItem('cat:' + c, 'tag', c, 'Auto-categorised', L['cat:' + c].length, CAT_COLORS[c])).join('');

  const meta = S.status === 'all' ? { label: 'All mail', sub: 'Everything in your inboxes', color: 'var(--accent)', icon: 'mail' }
    : S.status === 'risk' ? { label: 'Risk alerts', sub: 'Likely phishing or fraud', color: '#ff4d5e', icon: 'shield' }
    : S.status.startsWith('cat:') ? { label: S.status.slice(4), sub: 'Auto-categorised', color: CAT_COLORS[S.status.slice(4)], icon: 'tag' }
    : STATUS[S.status] || STATUS.reply;

  if (S.status === 'unsub') {
    $('#view').innerHTML = bannerHtml() + `<div class="mbs" style="grid-template-columns:300px minmax(0,1fr)"><div class="snav">${nav}</div>${unsubHtml(D)}</div>`;
    return;
  }
  const list = L[S.status] || [];
  const listScroll = $('.lst-b')?.scrollTop || 0;
  const rows = S.status === 'waiting'
    ? list.map((s) => `<div class="row"><span class="av" style="background:#475569">${ic('clock', 16)}</span><div style="min-width:0"><div class="r1"><span class="who pii">To ${esc(s.to)}</span><span class="when">${ago(s.date)}</span></div><div class="sj pii">${esc(s.subject)}</div><div class="pv pii">${esc(s.snippet)}</div>
        <div class="tags"><span class="tg"><i style="width:7px;height:7px;border-radius:50%;background:${acc(s.accountId).color};display:inline-block"></i><span class="pii">${esc(acc(s.accountId).email)}</span></span><a class="btn sm" href="mailto:${esc(s.to.split(',')[0])}?subject=${encodeURIComponent('Re: ' + s.subject)}&body=${encodeURIComponent('Hi ' + firstName(s.to.split('@')[0]) + ',\n\nJust following up on this. Any update?\n\nThanks')}">${ic('reply', 13)} Nudge</a></div></div></div>`).join('')
    : list.map(rowHtml).join('');
  $('#view').innerHTML = bannerHtml() + `<div class="mbs"><div class="snav">${nav}</div>
    <div class="card lst" style="--c:${meta.color}"><div class="lst-h"><b>${ic(meta.icon, 18)} ${esc(meta.label)}</b><span>${list.length} ${S.status === 'waiting' ? 'threads' : 'emails'} · ${esc(meta.sub)}</span></div>
      <div class="lst-b">${rows || `<div class="placeholder"><b>Nothing here</b>${S.status === 'waiting' && !D.sent.length ? 'Waiting-on-others needs sent mail, which comes with a full-access connection.' : 'No emails match this view.'}</div>`}</div></div>
    <div class="card reader" id="reader">${readerHtml()}</div></div>`;
  $('.lst-b').scrollTop = listScroll;
  mountFrame();
}

function rowHtml(m) {
  const tags = [];
  tags.push(`<span class="tg" style="color:${STATUS[m.status]?.color || 'var(--muted)'}">${STATUS[m.status]?.label || 'FYI'}</span>`);
  if (isHigh(m) && ['reply', 'approve', 'flag'].includes(m.status)) tags.push('<span class="tg hi">High</span>');
  if (m.risk.level !== 'low') tags.push(`<span class="tg risk-${m.risk.level}">${ic('shield', 11)} ${m.risk.level} ${m.risk.score}</span>`);
  tags.push(`<span class="tg">${esc(m.category)}</span>`);
  if (m.flagged || m.localFlag) tags.push(`<span class="tg" style="color:var(--purple)">${ic('flag', 11)}</span>`);
  if (m.replied) tags.push('<span class="tg ok">replied</span>');
  if (m.unsubscribed) tags.push('<span class="tg ok">unsubscribed</span>');
  if (m.aiPriority) tags.push(`<span class="tg ai" title="${esc(m.aiWhy || '')}">AI P${m.aiPriority}</span>`);
  return `<div class="row ${m.unread ? 'unread' : ''} ${S.selected === m.uid ? 'sel' : ''}" data-open="${m.uid}">${avatar(m.from.name, m.from.email)}
    <div style="min-width:0"><div class="r1"><span class="who pii">${esc(m.from.name)}</span><span class="when">${ago(m.date)}</span></div>
    <div class="sj pii">${esc(m.subject)}</div><div class="pv pii">${esc(m.snippet)}</div><div class="tags">${tags.join('')}<i style="width:8px;height:8px;border-radius:50%;background:${acc(m.accountId).color};margin-left:auto" title="${esc(acc(m.accountId).email)}"></i></div></div></div>`;
}

function readerHtml() {
  const m = annotate(S.raw).find((x) => x.uid === S.selected);
  if (!m) return `<div class="placeholder"><b>Select an email</b>Shortcuts: <kbd>j</kbd>/<kbd>k</kbd> move · <kbd>d</kbd> done · <kbd>e</kbd> archive · <kbd>r</kbd> reply · <kbd>f</kbd> flag · <kbd>/</kbd> search</div>`;
  const a = acc(m.accountId);
  const quick = a.mode === 'session' && !a.demo;
  const risk = m.risk.level !== 'low' ? `<div class="alert ${m.risk.level}"><b>${m.risk.level === 'high' ? '⛔ High risk: likely phishing or fraud' : '⚠ Be careful with this email'} (score ${m.risk.score}/100)</b><br>Don't click links, open attachments, or send money or codes until you've verified the sender another way.<ul>${m.risk.reasons.map((r) => `<li>${esc(r)}</li>`).join('')}</ul></div>` : '';
  const sum = S.summary[m.uid];
  const draft = S.draft[m.uid] ?? '';
  const to = (m.replyTo || m.from).email;
  const imgBlocked = !S.settings.loadRemoteImages && !S.showImages && S.body?.html && /<img[^>]+src=["']?https?:/i.test(S.body.html);
  return `<div class="r-head"><h2 class="pii">${esc(m.subject)}</h2>
    <div class="r-meta">${avatar(m.from.name, m.from.email)}<div class="who"><b class="pii">${esc(m.from.name)}</b><span class="pii">${esc(m.from.email)}${m.replyTo ? ` · reply-to ${esc(m.replyTo.email)}` : ''}</span></div>
      <div class="rt">${fmtDay(m.date)} ${fmtTime(m.date)}<br>to <span class="pii">${esc(a.email)}</span></div></div>
    <div class="acts">
      <button class="btn sm primary" data-act="focusReply">${ic('reply', 14)} Reply</button>
      <button class="btn sm" data-act="summarize"><span class="${S.busy.sum ? 'spin' : ''}">${ic('spark', 14)}</span> Summarize</button>
      <button class="btn sm" data-done="${m.uid}">${ic('check', 14)} ${m.status === 'done' ? 'Undo done' : 'Done'}</button>
      <button class="btn sm" data-act="flag">${ic('flag', 14)} ${m.flagged || m.localFlag ? 'Unflag' : 'Flag'}</button>
      ${quick ? '' : `<button class="btn sm" data-act="archive">${ic('archive', 14)} Archive</button>`}
      ${m.unsubscribe && !m.unsubscribed ? `<button class="btn sm" data-act="unsubOne">${ic('ban', 14)} Unsubscribe</button>` : ''}
      <select class="btn sm" data-act="recat" title="Change category">${CATEGORIES.map((c) => `<option ${c === m.category ? 'selected' : ''}>${c}</option>`).join('')}</select>
      ${m.webLink ? `<a class="btn sm" href="${esc(m.webLink)}" target="_blank" rel="noopener">${ic('open', 14)} Open</a>` : ''}
      ${quick ? '' : `<button class="btn sm danger" data-act="trash">${ic('trash', 14)}</button>`}
    </div></div>
  <div class="r-body">${risk}
    ${sum ? `<div class="aibox"><div class="h">✦ Claude summary</div><span class="pii">${esc(sum)}</span></div>` : ''}
    ${(S.body?.attachments || []).length ? `<div class="small muted">📎 ${S.body.attachments.map(esc).join(', ')}</div>` : ''}
    ${imgBlocked ? '<div class="small muted">Remote images are blocked to stop tracking pixels. <button class="btn sm" data-act="showImages">Load images</button></div>' : ''}
    ${S.bodyErr ? `<div class="alert medium">${esc(S.bodyErr)}</div>` : S.bodyFor === m.uid ? (S.body.previewOnly ? `<div class="alert info pii" style="white-space:pre-wrap">${esc(S.body.text)}</div>` : '<iframe class="mailframe pii" id="mailframe" sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"></iframe>') : '<div class="muted"><span class="spin">⟳</span> Loading…</div>'}
  </div>
  <div class="composer">
    <div class="line small muted">Reply to <b class="pii">${esc(to)}</b> from <span class="pii">${esc(a.email)}</span>${quick ? ' · opens in ' + (m.provider === 'gmail' ? 'Gmail' : 'Outlook') + ' ready to send' : ''}</div>
    <div class="line"><select id="tone">${Object.keys(TONES).map((t) => `<option value="${t}" ${t === S.tone ? 'selected' : ''}>${t[0].toUpperCase() + t.slice(1)}</option>`).join('')}</select>
      <input class="instr" id="instr" placeholder="Tell Claude what to say, e.g. 'yes for Tuesday, ask for the agenda'" value="${esc(S.instr)}">
      <button class="btn" data-act="draft"><span class="${S.busy.draft ? 'spin' : ''}">${ic('spark', 14)}</span> ${S.busy.draft ? 'Drafting' : 'Draft with AI'}</button></div>
    <textarea id="replyBox" class="${draft ? 'has' : ''}" placeholder="Write your reply, or let Claude draft one. You always review before sending.">${esc(draft)}</textarea>
    <div class="line" style="justify-content:flex-end;margin:8px 0 0">
      ${m.risk.level === 'high' ? '<span class="small" style="color:var(--red);margin-right:auto">Replying to a high-risk email confirms your address is active.</span>' : ''}
      <button class="btn" data-act="clearDraft">Clear</button>
      <button class="btn primary" data-act="send">${S.busy.send ? 'Sending…' : quick ? `${ic('open', 14)} Open in ${m.provider === 'gmail' ? 'Gmail' : 'Outlook'} with draft` : `${ic('reply', 14)} Send reply`}</button>
    </div></div>`;
}

function mountFrame() {
  const f = $('#mailframe');
  if (!f || !S.body) return;
  const allowImg = S.settings.loadRemoteImages || S.showImages;
  const csp = `default-src 'none'; style-src 'unsafe-inline'; font-src data:; img-src data: cid: ${allowImg ? 'https: http:' : ''};`;
  const content = S.body.html || `<pre style="white-space:pre-wrap;font:14px/1.55 Segoe UI,Arial,sans-serif">${esc(S.body.text || '')}</pre>`;
  f.srcdoc = `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="${csp}"><base target="_blank"><style>body{margin:16px;font-family:Segoe UI,Arial,sans-serif;color:#222;word-wrap:break-word}img{max-width:100%;height:auto}</style></head><body>${content}</body></html>`;
  f.onload = () => { try { f.style.height = Math.max(280, f.contentDocument.documentElement.scrollHeight + 10) + 'px'; } catch {} };
}

async function openMessage(uid, focusReply = false) {
  if (S.tab !== 'status') {
    const m = annotate(S.raw).find((x) => x.uid === uid);
    S.tab = 'status';
    S.status = m?.risk.level === 'high' ? 'risk' : (m && STATUS[m.status] ? m.status : 'all');
    location.hash = 'status:' + S.status;
  }
  S.selected = uid; S.body = null; S.bodyFor = null; S.bodyErr = null; S.showImages = false; S.instr = '';
  render();
  const m = S.raw.find((x) => x.uid === uid);
  try {
    const body = await engine.getBody(m);
    if (S.selected !== uid) return;
    S.body = body; S.bodyFor = uid;
    S.raw = await store.getMessages();
  } catch (e) { S.bodyErr = 'Could not load this message: ' + e.message; }
  render();
  if (focusReply) $('#replyBox')?.focus();
}

// ---------- unsubscribe ----------
function unsubGroups(ms) {
  const groups = new Map();
  for (const m of ms.filter((x) => x.unsubscribe)) {
    const g = groups.get(m.from.email) || { email: m.from.email, name: m.from.name, msgs: [], unsub: m.unsubscribe, done: false };
    g.msgs.push(m); g.done = g.done || !!m.unsubscribed;
    groups.set(m.from.email, g);
  }
  return [...groups.values()].sort((a, b) => a.done - b.done || b.msgs.length - a.msgs.length);
}

function unsubHtml(D) {
  const groups = unsubGroups(D.ms);
  const method = (u) => u.oneClick ? '<span class="tg ok">One-click</span>' : u.mailto ? '<span class="tg">Via email</span>' : '<span class="tg">Opens page</span>';
  return `<div class="card" style="overflow:auto"><div class="lst-h" style="--c:#ff7eb6;padding:0 0 10px;margin-bottom:12px"><b>${ic('ban', 18)} Unsubscribe manager</b><span>${groups.filter((g) => !g.done).length} senders · ranked by volume</span></div>
    <p class="muted" style="margin:0 0 12px;line-height:1.5">One-click senders are unsubscribed in the background (RFC 8058). Others get an unsubscribe email from your account or open the sender's page. For unknown or risky senders, archive or report spam instead: unsubscribing confirms your address is live.</p>
    <div class="acts" style="margin:0 0 12px"><label class="check" style="margin:0 10px 0 0"><input type="checkbox" id="selAll"> Select all</label>
      <button class="btn primary sm" data-act="bulkUnsub">${S.busy.bulk ? '<span class="spin">⟳</span> Working…' : 'Unsubscribe selected'}</button>
      <button class="btn sm" data-act="bulkUnsubArchive">Unsubscribe + archive their mail</button></div>
    ${groups.length ? `<table><thead><tr><th></th><th>Sender</th><th>Emails</th><th>Last</th><th>Mailbox</th><th>Method</th><th>Risk</th><th></th></tr></thead><tbody>
    ${groups.map((g) => { const r = Math.max(...g.msgs.map((m) => m.risk.score)); return `<tr><td>${g.done ? '' : `<input type="checkbox" class="usel" value="${esc(g.email)}">`}</td>
      <td><b>${esc(g.name)}</b><div class="e">${esc(g.email)}</div></td><td>${g.msgs.length}</td><td class="muted">${ago(Math.max(...g.msgs.map((m) => m.date)))}</td>
      <td>${[...new Set(g.msgs.map((m) => m.accountId))].map((id) => `<i title="${esc(acc(id).email)}" style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${acc(id).color}"></i>`).join(' ')}</td>
      <td>${method(g.unsub)}</td><td>${r >= 30 ? `<span class="tg risk-${r >= 60 ? 'high' : 'medium'}">${r}</span>` : '<span class="dim">–</span>'}</td>
      <td style="text-align:right;white-space:nowrap">${g.done ? '<span class="tg ok">✓ unsubscribed</span>' : `<button class="btn sm" data-unsub="${esc(g.email)}">Unsubscribe</button>`} <button class="btn sm" data-archsender="${esc(g.email)}">Archive all</button></td></tr>`; }).join('')}</tbody></table>` : '<div class="placeholder"><b>No subscriptions found</b>Senders with unsubscribe links show up here after a sync.</div>'}</div>`;
}

async function unsubSenders(emails, alsoArchive) {
  if (typeof chrome !== 'undefined' && chrome.permissions && !S.settings.demoMode) {
    const origins = [...new Set(emails.map((e) => S.raw.find((m) => m.from.email === e)?.unsubscribe).filter((u) => u?.oneClick).map((u) => new URL(u.http).origin + '/*'))];
    if (origins.length) await chrome.permissions.request({ origins }).catch(() => false);
  }
  let ok = 0;
  for (const email of emails) {
    const m = S.raw.find((x) => x.from.email === email && x.unsubscribe);
    try {
      await engine.unsubscribe(m); ok++;
      if (alsoArchive) for (const x of S.raw.filter((y) => y.from.email === email)) await engine.archive(x).catch(() => {});
    } catch (e) { toast(`${email}: ${e.message}`, true); }
    S.raw = await store.getMessages();
  }
  toast(`Unsubscribed from ${ok} sender${ok === 1 ? '' : 's'}${alsoArchive ? ' and archived their mail' : ''}.`);
}

// ---------- calendar ----------
function renderCalendar(D) {
  const ev = D.events;
  const hasCal = S.accounts.some((a) => a.mode === 'oauth');
  if (!ev.length) {
    $('#view').innerHTML = bannerHtml() + `<div class="card"><h3>Agenda</h3><div class="placeholder"><b>${hasCal ? 'No meetings in the next 7 days' : 'Calendar needs a full-access connection'}</b>${hasCal ? 'Enjoy the focus time.' : 'Quick login reads mail only. Connect Gmail or Outlook with full access (Connect → Full access) to see your agenda, clashes and meeting load here.'}</div></div>`;
    return;
  }
  const clashIds = new Set(clashes(ev).flat().map((e) => e.id + e.start));
  const days = {};
  for (const e of ev) { const k = new Date(e.start).toDateString(); (days[k] ||= []).push(e); }
  const load = Array.from({ length: 8 }, (_, i) => {
    const d0 = startOfToday() + i * 864e5;
    const hrs = ev.filter((e) => !e.allDay && e.start >= d0 && e.start < d0 + 864e5).reduce((s, e) => s + (e.end - e.start) / 36e5, 0);
    return { label: i === 0 ? `Today ${new Date(d0).getDate()}` : i === 1 ? `Tomorrow ${new Date(d0).getDate()}` : new Date(d0).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' }), hrs };
  });
  const maxH = Math.max(6, ...load.map((l) => l.hrs));
  const watch = [];
  for (const [a, b] of clashes(ev)) watch.push(`<b>${fmtDay(b.start)}:</b> clash at ${fmtTime(b.start)} between <span class="pii">${esc(a.title)}</span> and <span class="pii">${esc(b.title)}</span>.`);
  for (const l of load) if (l.hrs >= 5) watch.push(`<b>${l.label}:</b> ${l.hrs.toFixed(1)}h of meetings. Block focus time or decline something.`);
  const early = ev.filter((e) => !e.allDay && new Date(e.start).getHours() < 8).length;
  const late = ev.filter((e) => !e.allDay && new Date(e.start).getHours() >= 19).length;
  if (early) watch.push(`<b>${early}</b> meeting${early > 1 ? 's start' : ' starts'} before 08:00.`);
  if (late) watch.push(`<b>${late}</b> meeting${late > 1 ? 's start' : ' starts'} at or after 19:00 (cross-time-zone).`);
  const nxt = ev.find((e) => e.end > Date.now());
  $('#view').innerHTML = bannerHtml() + `<div class="cal"><div class="card"><h3>Agenda <span class="r">today and the next 7 days</span></h3>
    ${Object.entries(days).map(([k, list]) => `<div class="day-h"><span>${fmtDay(new Date(k).getTime())}</span><span>${list.length} meeting${list.length > 1 ? 's' : ''}</span></div>
      ${list.map((e) => `<div class="ev ${clashIds.has(e.id + e.start) ? 'clash' : ''}"><span class="tm">${e.allDay ? 'All day' : `${fmtTime(e.start)}–${fmtTime(e.end)}`}</span>
        <div class="ti"><b class="pii">${esc(e.title)}</b><span class="pii">${esc(e.location || acc(e.accountId).email)}</span></div>
        <div class="tags">${clashIds.has(e.id + e.start) ? '<span class="tg clash">Clash</span>' : ''}${e.organizer ? '<span class="tg">Organiser</span>' : ''}${e.joinUrl ? `<a class="tg" style="color:var(--accent)" href="${esc(e.joinUrl)}" target="_blank" rel="noopener">Join</a>` : ''}</div></div>`).join('')}`).join('')}</div>
    <div class="rail" style="grid-template-columns:1fr">
      ${nxt ? `<div class="card"><h3>Next up</h3><b class="pii" style="font-size:17px">${esc(nxt.title)}</b><div class="muted">${relDay(nxt.start)} · ${fmtTime(nxt.start)}–${fmtTime(nxt.end)}</div>${nxt.joinUrl ? `<a class="btn primary sm" style="margin-top:10px" href="${esc(nxt.joinUrl)}" target="_blank" rel="noopener">Join meeting</a>` : ''}</div>` : ''}
      <div class="card load"><h3>Meeting load</h3>${load.map((l) => `<div class="lr"><span>${l.label}</span><div class="bar"><i style="width:${(l.hrs / maxH) * 100}%"></i></div><span class="muted small">${l.hrs ? l.hrs.toFixed(1) + 'h' : '–'}</span></div>`).join('')}</div>
      <div class="card watch"><h3>Calendar watch</h3>${watch.length ? `<ul style="margin:0;padding-left:18px">${watch.map((w) => `<li>${w}</li>`).join('')}</ul>` : '<div class="muted">No clashes or overloaded days.</div>'}</div>
    </div></div>`;
}

// ---------- insights ----------
function renderInsights(D) {
  const ms = D.ms, sent = D.sent;
  const d0 = startOfToday();
  const days = Array.from({ length: 14 }, (_, i) => d0 - (13 - i) * 864e5);
  const inDay = (list, d) => list.filter((x) => x.date >= d && x.date < d + 864e5).length;
  const rec = days.map((d) => inDay(ms, d)), snt = days.map((d) => inDay(sent, d));
  const hours = Array.from({ length: 24 }, (_, h) => ms.filter((m) => new Date(m.date).getHours() === h).length);
  const replyTimes = [];
  for (const s of sent) {
    const inbound = S.raw.filter((m) => m.accountId === s.accountId && m.threadId === s.threadId && m.date < s.date).sort((a, b) => b.date - a.date)[0];
    if (inbound) replyTimes.push((s.date - inbound.date) / 36e5);
  }
  for (const m of S.raw) if (m.replied) replyTimes.push((m.replied - m.date) / 36e5);
  replyTimes.sort((a, b) => a - b);
  const median = replyTimes.length ? replyTimes[Math.floor(replyTimes.length / 2)] : null;
  const fyi = ms.length ? Math.round(ms.filter((m) => m.status === 'fyi').length / ms.length * 100) : 0;
  const cats = CATEGORIES.map((c) => ({ c, n: ms.filter((m) => m.category === c).length })).filter((x) => x.n).sort((a, b) => b.n - a.n);
  const senders = Object.values(ms.reduce((acc2, m) => { (acc2[m.from.email] ||= { name: m.from.name, email: m.from.email, n: 0 }).n++; return acc2; }, {})).sort((a, b) => b.n - a.n).slice(0, 7);
  const statusRows = [...STATUSES.filter((s) => s.id !== 'new'), { id: 'fyi', label: 'No action (FYI)', color: '#475569' }].map((s) => ({ ...s, n: s.id === 'waiting' ? D.waiting.length : ms.filter((m) => m.status === s.id).length }));
  const kpi = (v, l, sub, c) => `<div class="card kpi" style="--c:${c}"><div class="v">${v}</div><div class="l">${l}${sub ? `<small>${sub}</small>` : ''}</div></div>`;

  $('#view').innerHTML = bannerHtml() + `<div class="ins">
    ${kpi(rec.reduce((a, b) => a + b, 0), 'Received · 14 days', '', 'var(--accent)')}
    ${kpi(sent.length ? snt.reduce((a, b) => a + b, 0) : '–', 'Sent · 14 days', sent.length ? '' : 'needs full access', 'var(--amber)')}
    ${kpi(median === null ? '–' : median < 1 ? Math.round(median * 60) + 'm' : median.toFixed(1) + 'h', 'Median reply time', `across ${replyTimes.length} replies`, 'var(--green)')}
    ${kpi(fyi + '%', 'Needs no action (FYI)', '', 'var(--gray)')}
    ${kpi(ms.filter((m) => m.unread).length, 'Unread', '', 'var(--cyan)')}
    ${kpi(D.lists.risk.length, 'Risky emails', `${D.lists.risk.filter((m) => m.risk.level === 'high').length} high`, 'var(--red)')}
    <div class="card s8"><h3>Mail flow <span class="r">last 14 days · received vs sent</span></h3>${barsSvg(days.map((d) => String(new Date(d).getDate()).padStart(2, '0')), [rec, snt], ['#4cc2ff', '#ffb020'])}
      <div class="legend"><span><i style="background:#4cc2ff"></i>Received</span><span><i style="background:#ffb020"></i>Sent</span></div></div>
    <div class="card s4"><h3>When mail arrives</h3>${barsSvg(hours.map((_, h) => h % 3 === 0 ? String(h).padStart(2, '0') : ''), [hours], ['#4cc2ff'])}</div>
    <div class="card s4"><h3>Mail by status</h3>${statusRows.map((s) => `<div class="lrow" data-go-status="${s.id === 'fyi' ? 'all' : s.id}"><i style="background:${s.color}"></i><span>${s.label}</span><b>${s.n}</b></div>`).join('')}</div>
    <div class="card s4"><h3>What fills the inbox</h3><div class="donut-wrap">${donutSvg(cats.map((x) => ({ v: x.n, c: CAT_COLORS[x.c] })))}<div>${cats.map((x) => `<div class="lrow" data-go-status="cat:${x.c}"><i style="background:${CAT_COLORS[x.c]}"></i><span>${x.c}</span><b>${x.n}</b></div>`).join('')}</div></div></div>
    <div class="card s4"><h3>Top senders</h3>${senders.map((s) => `<div class="mini">${avatar(s.name, s.email)}<div class="b"><b class="pii">${esc(s.name)}</b><span class="pii">${esc(s.email)}</span></div><span class="tg">${s.n}</span></div>`).join('')}</div>
  </div>`;
}

function barsSvg(labels, series, colors) {
  const W = 600, Hh = 200, pad = 22, n = labels.length;
  const max = Math.max(1, ...series.flat());
  const gw = (W - pad * 2) / n, bw = Math.min(18, (gw - 6) / series.length);
  let out = '';
  labels.forEach((l, i) => {
    series.forEach((s, k) => {
      const h = Math.max(2, (s[i] / max) * (Hh - 40));
      const x = pad + i * gw + (gw - bw * series.length) / 2 + k * bw;
      out += `<rect x="${x}" y="${Hh - 22 - h}" width="${bw - 2}" height="${h}" rx="3" fill="${colors[k]}" opacity=".9"><title>${s[i]}</title></rect>`;
    });
    if (l) out += `<text x="${pad + i * gw + gw / 2}" y="${Hh - 6}" text-anchor="middle">${l}</text>`;
  });
  return `<svg viewBox="0 0 ${W} ${Hh}" width="100%" preserveAspectRatio="none" style="height:220px">${out}</svg>`;
}

function donutSvg(parts) {
  const total = parts.reduce((s, p) => s + p.v, 0) || 1, r = 52, C = 2 * Math.PI * r;
  let off = 0;
  const arcs = parts.map((p) => { const len = (p.v / total) * C; const s = `<circle cx="70" cy="70" r="${r}" fill="none" stroke="${p.c}" stroke-width="20" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}" transform="rotate(-90 70 70)"/>`; off += len; return s; }).join('');
  return `<svg viewBox="0 0 140 140" width="150">${arcs}<text x="70" y="68" text-anchor="middle" style="fill:var(--text);font-size:22px;font-weight:700">${total}</text><text x="70" y="86" text-anchor="middle">emails</text></svg>`;
}

// ---------- ticker ----------
function renderTicker(D) {
  const items = [];
  for (const m of D.ms.slice(0, 6)) items.push(`<span><span class="k" style="color:#ff8a95">✉ ${fmtDay(m.date).split(',')[0]} ${fmtTime(m.date)}</span><span class="pii">${esc(m.from.name)} ${esc(m.subject)}</span></span>`);
  const nxt = D.events.find((e) => e.end > Date.now());
  if (nxt) items.splice(1, 0, `<span><span class="k" style="color:var(--amber)">● NEXT</span><span class="pii">${esc(nxt.title)}</span> · ${relDay(nxt.start)} ${fmtTime(nxt.start)}</span>`);
  for (const m of D.next.slice(0, 3)) items.push(`<span><span class="k" style="color:var(--amber)">↩ ${m.status === 'reply' ? 'REPLY' : m.status === 'approve' ? 'ACT' : 'FOLLOW UP'}</span><span class="pii">${esc(actionTitle(m))}</span></span>`);
  const hr = D.lists.risk.filter((m) => m.risk.level === 'high')[0];
  if (hr) items.push(`<span><span class="k" style="color:var(--red)">⚠ RISK</span><span class="pii">${esc(hr.subject)}</span></span>`);
  const html = items.join('') || '<span>Waiting for mail…</span>';
  const t = $('#ticker');
  if (t.dataset.sig !== html) { t.dataset.sig = html; t.innerHTML = html + html; t.style.setProperty('--dur', Math.max(30, items.length * 7) + 's'); }
}

// ---------- modals ----------
function openModal(html) { $('#modal').innerHTML = `<div class="sheet">${html}</div>`; $('#modal').classList.add('open'); }
function closeModal() { $('#modal').classList.remove('open'); $('#modal').innerHTML = ''; }

function connectModal() {
  const s = S.settings;
  openModal(`<h2>${ic('plus', 20)} Connect a mailbox <button class="x" data-act="closeModal">×</button></h2>
    <p class="lede">Pick <b>Quick login</b> to get going in seconds: sign in on Google's or Microsoft's own page as you normally would, and the control room reads from that browser session. Your password never touches this extension. Add <b>Full access</b> later if you want to send, archive and see your calendar from here.</p>
    <div class="opts">
      <div class="opt"><h4><span style="color:#ea4335">●</span> Gmail <span class="tag">QUICK LOGIN</span></h4>
        <p>Works with every Google account signed in to this Chrome profile (personal and Workspace). Reads unread inbox mail; replies open in Gmail with your draft filled in.</p>
        <div class="acts"><a class="btn" href="${GMAIL_SIGNIN}" target="_blank" rel="noopener">1 · Sign in / add account</a><button class="btn primary" data-act="detectGmail">${S.busy.detect ? '<span class="spin">⟳</span> Detecting…' : '2 · Detect my Gmail accounts'}</button></div></div>
      <div class="opt"><h4><span style="color:#0a64d6">●</span> Outlook <span class="tag">QUICK LOGIN</span></h4>
        <p>Open Outlook on the web, sign in and keep the tab open (pinned works well). The control room picks up your inbox list automatically. Replies open in Outlook with your draft filled in.</p>
        <div class="acts"><a class="btn primary" href="${OUTLOOK_SIGNIN.work}" target="_blank" rel="noopener">Work / school (M365)</a><a class="btn" href="${OUTLOOK_SIGNIN.personal}" target="_blank" rel="noopener">Outlook.com</a><button class="btn" data-act="checkOutlook">Check now</button></div></div>
      <div class="opt"><h4><span style="color:#ea4335">●</span> Gmail <span class="tag adv">FULL ACCESS</span></h4>
        <p>Full read, send, archive, flags, sent mail, calendar and unsubscribe-by-email. Needs a Google OAuth client ID (one-time, ~5 min, see README).</p>
        <div class="acts"><button class="btn" data-add="gmail" ${s.googleClientId ? '' : 'disabled'}>Connect with Google</button>${s.googleClientId ? '' : '<button class="btn sm" data-act="settings">Add client ID</button>'}</div></div>
      <div class="opt"><h4><span style="color:#0a64d6">●</span> Outlook <span class="tag adv">FULL ACCESS</span></h4>
        <p>Same via Microsoft Graph. Needs an Azure app registration; company tenants may need IT admin approval.</p>
        <div class="acts"><button class="btn" data-add="outlook" ${s.msClientId ? '' : 'disabled'}>Connect with Microsoft</button>${s.msClientId ? '' : '<button class="btn sm" data-act="settings">Add application ID</button>'}</div></div>
    </div>
    <p class="small muted" style="margin-top:14px">Using a company mailbox? Check your organisation's policy on browser extensions reading work email before connecting it.</p>`);
}

function helpModal() {
  openModal(`<h2>${ic('help', 20)} Help & shortcuts <button class="x" data-act="closeModal">×</button></h2>
    <div class="grid2"><div><h3 class="muted small" style="letter-spacing:1px">KEYBOARD</h3>
      <p><kbd>1</kbd>–<kbd>4</kbd> switch tabs · <kbd>/</kbd> search</p><p><kbd>j</kbd> / <kbd>k</kbd> next / previous email</p><p><kbd>r</kbd> reply · <kbd>d</kbd> done · <kbd>f</kbd> flag</p><p><kbd>e</kbd> archive · <kbd>#</kbd> trash (full access)</p><p><kbd>Esc</kbd> close dialog / leave a text box</p></div>
    <div><h3 class="muted small" style="letter-spacing:1px">TOOLBAR</h3>
      <p>${ic('refresh')} Sync now · ${ic('copy')} Copy brief + Do next</p><p>${ic('eye')} Privacy blur for screen sharing</p><p>${ic('sun')} Light / dark · ${ic('expand')} Full screen</p><p>${ic('spark')} AI triage: Claude re-sorts unread mail</p><p>Click a mailbox chip to hide / show it</p></div></div>
    <p class="muted small">Statuses: <b>Reply needed</b> = someone asked you something · <b>Approve & act</b> = approvals, signatures, deadlines · <b>Follow-up flags</b> = flagged/starred · <b>To read</b> = unread, not urgent · <b>Waiting on others</b> = you asked, no reply yet · <b>Done today</b> = replied or marked done.</p>`);
}

function settingsModal() {
  const s = S.settings;
  const f = (id, label, hint, type = 'text', ph = '') => `<div class="field"><label for="${id}">${label}</label>
    ${type === 'textarea' ? `<textarea id="${id}" rows="3" placeholder="${esc(ph)}">${esc(s[id])}</textarea>` : `<input id="${id}" type="${type}" placeholder="${esc(ph)}" value="${esc(s[id])}">`}
    ${hint ? `<div class="hint">${hint}</div>` : ''}</div>`;
  openModal(`<h2>${ic('gear', 20)} Settings <button class="x" data-act="closeModal">×</button></h2>
    <div class="sec" style="border:0;margin:0;padding-top:6px"><h3>AI assistant (Claude)</h3>
      <div class="grid2">${f('anthropicKey', 'Anthropic API key', 'Stored only in this browser profile. Powers drafts, summaries, triage and the daily brief.', 'password', 'sk-ant-…')}
      ${f('model', 'Model', 'claude-sonnet-5-5 (balanced) or claude-haiku-5-5 (fastest).')}</div>
      <div class="grid2">${f('yourName', 'Your name', 'Used to sign AI drafts.', 'text', 'Kiran')}${f('signature', 'Signature', 'Added to every AI draft.', 'textarea', 'Best regards,\nKiran')}</div></div>
    <div class="sec"><h3>Rules</h3>
      <div class="grid2">${f('vipSenders', 'VIP senders → Priority', 'Emails or domains. They jump the Do-next queue.', 'textarea', 'boss@company.com\nimportantclient.com')}
      ${f('customRules', 'Custom category rules', `One per line: <code>keyword => Category</code>. Categories: ${CATEGORIES.join(', ')}`, 'textarea', 'jira => Notifications')}</div></div>
    <div class="sec"><h3>Display & sync</h3>
      <div class="field"><label for="iconOpens">Toolbar icon opens</label><select id="iconOpens"><option value="panel" ${s.iconOpens !== 'full' ? 'selected' : ''}>Side panel widget (compact, beside any tab)</option><option value="full" ${s.iconOpens === 'full' ? 'selected' : ''}>Full control room in a tab</option></select><div class="hint">Right-click the MCR icon for the other view. Shortcuts: <kbd>Alt+Shift+M</kbd> icon action · <kbd>Alt+Shift+D</kbd> full control room.</div></div>
      <div class="grid2">${f('clocks', 'World clocks', 'Comma separated <code>Label=Time/Zone</code>, up to 3.', 'text')}${f('syncMinutes', 'Background sync (minutes)', 'Minimum 5.', 'number')}</div>
      <div class="grid2">${f('maxPerAccount', 'Emails per mailbox (full access)', '', 'number')}${f('lookbackDays', 'Look-back window (days)', '', 'number')}</div>
      <label class="check"><input type="checkbox" id="loadRemoteImages" ${s.loadRemoteImages ? 'checked' : ''}> Load remote images automatically (off blocks tracking pixels)</label>
      <label class="check"><input type="checkbox" id="notifyHighRisk" ${s.notifyHighRisk ? 'checked' : ''}> Desktop notification for new high-risk emails</label></div>
    <div class="sec"><h3>Full access (optional OAuth)</h3>
      <div class="field"><label>Redirect URI</label><div><code>${esc(redirectUrl())}</code></div><div class="hint">Paste into your Google OAuth client and Azure app registration. Steps in README.md.</div></div>
      <div class="grid2">${f('googleClientId', 'Google OAuth client ID', '', 'text', '1234-abc.apps.googleusercontent.com')}${f('msClientId', 'Microsoft application ID', '', 'text', '00000000-0000-…')}</div></div>
    ${S.accounts.length ? `<div class="sec"><h3>Connected mailboxes</h3>${S.accounts.map((a) => `<div class="mini" style="cursor:default"><i style="width:10px;height:10px;border-radius:50%;background:${a.color}"></i><div class="b"><b class="pii">${esc(a.email)}</b><span>${a.provider === 'gmail' ? 'Gmail' : 'Outlook'} · ${a.mode === 'session' ? 'Quick login' : 'Full access'} · ${esc(a.status)}${a.error ? ' · ' + esc(a.error) : ''}</span></div><button class="btn sm" data-reconnect="${a.id}">Reconnect</button><button class="btn sm danger" data-remove="${a.id}">Remove</button></div>`).join('')}</div>` : ''}
    <div class="acts" style="margin-top:18px"><button class="btn primary" data-act="saveSettings">Save settings</button>
      ${s.demoMode ? '<button class="btn" data-act="exitDemo">Exit demo mode</button>' : '<button class="btn" data-act="demo">Load demo data</button>'}
      <button class="btn danger" data-act="clearCache">Clear cached mail</button></div>`);
}

async function saveSettingsFromForm() {
  const patch = {};
  for (const k of ['googleClientId', 'msClientId', 'anthropicKey', 'model', 'yourName', 'signature', 'vipSenders', 'customRules', 'clocks']) patch[k] = $('#' + k).value.trim();
  for (const k of ['syncMinutes', 'maxPerAccount', 'lookbackDays']) patch[k] = Math.max(1, Number($('#' + k).value) || 1);
  patch.syncMinutes = Math.max(5, patch.syncMinutes);
  patch.maxPerAccount = Math.min(500, patch.maxPerAccount);
  patch.loadRemoteImages = $('#loadRemoteImages').checked;
  patch.iconOpens = $('#iconOpens').value;
  patch.notifyHighRisk = $('#notifyHighRisk').checked;
  const bad = parseRules(patch.customRules).filter((r) => !CATEGORIES.includes(r.cat));
  if (bad.length) return toast(`Unknown category in rules: ${bad.map((b) => b.cat).join(', ')}`, true);
  S.settings = await store.saveSettings(patch);
  S.raw = await engine.reclassifyAll();
  closeModal(); toast('Settings saved. Rules re-applied.'); render();
}

// ---------- demo-mode AI (offline, no API key) ----------
function demoDraft(m, tone, instr) {
  const n = firstName(m.from.name);
  const core = instr ? instr.charAt(0).toUpperCase() + instr.slice(1).replace(/\.?$/, '.') : {
    decline: "Thanks for thinking of me. Unfortunately I won't be able to take this on right now, but I'm happy to suggest someone who can help.",
    accept: "Happy to go ahead with this. Let's lock it in, and I'll share next steps by tomorrow.",
    brief: 'Thanks, noted. I will come back to you shortly.',
    followup: "Thanks for your note. I'm looking into it and will send you a detailed response by end of day tomorrow.",
  }[tone] || `Thanks for reaching out about "${m.subject.replace(/^(re|fw):\s*/i, '')}". I've reviewed the details and will get back to you with a clear answer by Thursday. If anything is time-critical before then, let me know.`;
  return `Hi ${n},\n\n${core}\n\n${S.settings.signature || 'Best regards,\n' + (S.settings.yourName || 'Kiran')}`;
}
function demoSummary(m) {
  return `• ${m.from.name} writes about "${m.subject}".\n• ${m.snippet.split(/(?<=[.!?])\s/)[0]}\nAction: ${m.status === 'reply' ? 'Reply with an answer.' : m.status === 'approve' ? 'Approve or decline' + (dueHint(m) ? ' by ' + dueHint(m) : '') + '.' : 'No action needed.'}`;
}

// ---------- render ----------
function render() {
  const D = derive();
  renderHero(D);
  renderClocks();
  renderTicker(D);
  if (S.tab === 'status') renderStatusTab(D);
  else if (S.tab === 'calendar') renderCalendar(D);
  else if (S.tab === 'insights') renderInsights(D);
  else renderDashboard(D);
}

// ---------- actions ----------
const current = () => S.raw.find((m) => m.uid === S.selected);
function currentList() { const D = derive(); return S.status === 'waiting' || S.status === 'unsub' ? [] : (D.lists[S.status] || []); }

function selectNext(dir = 1) {
  if (S.tab !== 'status') return;
  const ms = currentList(); if (!ms.length) return;
  const i = ms.findIndex((m) => m.uid === S.selected);
  openMessage((ms[Math.min(ms.length - 1, Math.max(0, i + dir))] || ms[0]).uid);
}

async function afterRemove(fn, label) {
  const m = current(); if (!m) return;
  const ms = currentList(); const i = ms.findIndex((x) => x.uid === m.uid);
  await withBusy('act', async () => {
    S.raw = await fn(m); toast(label);
    const next = ms[i + 1] || ms[i - 1];
    if (next && next.uid !== m.uid) openMessage(next.uid); else S.selected = null;
  });
}

async function generateBrief(force = false) {
  const D = derive();
  if (!S.settings.anthropicKey) {
    S.brief = { items: ruleBrief(D.ms, D.waiting, D.events), at: Date.now(), source: 'Rules' };
    await store.set({ brief: S.brief });
    if (force) toast('Rule-based brief refreshed. Add an Anthropic key in Settings for a Claude-written one.');
    return render();
  }
  await withBusy('brief', async () => {
    const items = D.ms.filter((m) => ['reply', 'approve', 'flag'].includes(m.status) || m.risk.level !== 'low');
    const out = await dailyBrief(S.settings, { items, waiting: D.waiting, events: D.events.filter((e) => e.end > Date.now()) });
    S.brief = { items: out, at: Date.now(), source: 'Claude' };
    await store.set({ brief: S.brief });
  });
}

const ACTIONS = {
  demo: async () => { await engine.loadDemo(); await reload(); S.brief = null; await store.set({ brief: null }); closeModal(); go('dashboard'); toast('Demo data loaded. Explore freely; nothing is sent.'); },
  exitDemo: async () => { await engine.exitDemo(); await reload(); closeModal(); go('dashboard'); },
  clearCache: async () => { await store.set({ messages: [], sent: [], events: [], brief: null }); await reload(); closeModal(); render(); toast('Cache cleared. Sync to reload.'); },
  saveSettings: saveSettingsFromForm,
  settings: settingsModal,
  closeModal,
  hideBanner: () => { S.bannerHidden = true; render(); },
  brief: () => generateBrief(true),
  detectGmail: () => withBusy('detect', async () => {
    const r = await engine.detectGmailSessions();
    if (!r.found) throw new Error('No signed-in Gmail accounts found. Click "Sign in / add account", sign in, then try again.');
    toast(`Found ${r.found} Gmail account${r.found > 1 ? 's' : ''} (${r.added} new). Syncing…`);
    closeModal(); await reload(); S.busy.detect = false; await doSync();
  }),
  checkOutlook: () => withBusy('detect', async () => {
    const changed = await engine.ingestOutlookSessions();
    await engine.syncOutlookSessions(); await reload();
    const n = S.accounts.filter((a) => a.mode === 'session' && a.provider === 'outlook').length;
    if (!n) throw new Error('No Outlook tab seen yet. Open Outlook on the web, sign in, wait a few seconds on your inbox, then click Check now.');
    toast(changed ? 'Outlook connected.' : `Outlook is connected (${n} mailbox${n > 1 ? 'es' : ''}).`); closeModal();
  }),
  focusReply: () => $('#replyBox')?.focus(),
  flag: async () => withBusy('act', async () => { S.raw = await engine.toggleFlag(current()); }),
  archive: () => afterRemove(engine.archive, 'Archived'),
  trash: () => afterRemove(engine.trash, 'Moved to trash'),
  showImages: () => { S.showImages = true; render(); },
  clearDraft: () => { delete S.draft[S.selected]; render(); },
  unsubOne: () => withBusy('act', async () => { await unsubSenders([current().from.email], false); S.raw = await store.getMessages(); }),
  summarize: () => withBusy('sum', async () => {
    const m = current();
    if (S.settings.demoMode && !S.settings.anthropicKey) { await new Promise((r) => setTimeout(r, 600)); S.summary[m.uid] = demoSummary(annotate([m])[0]); return; }
    const text = S.body?.html ? htmlToText(S.body.html) : S.body?.text;
    S.summary[m.uid] = await summarize(S.settings, m, text);
  }),
  draft: () => withBusy('draft', async () => {
    const m = current(); S.tone = $('#tone').value; S.instr = $('#instr').value;
    if (S.settings.demoMode && !S.settings.anthropicKey) { await new Promise((r) => setTimeout(r, 900)); S.draft[m.uid] = demoDraft(m, S.tone, S.instr); return; }
    const text = S.body?.html ? htmlToText(S.body.html) : S.body?.text;
    S.draft[m.uid] = await draftReply(S.settings, m, text, { tone: S.tone, instructions: S.instr });
  }),
  send: () => withBusy('send', async () => {
    const m = current(); const body = $('#replyBox').value.trim();
    if (!body) throw new Error('Write a reply first.');
    const r = await engine.sendReply(m, body);
    S.raw = r.msgs; delete S.draft[m.uid];
    toast(S.settings.demoMode ? 'Demo: reply marked as sent (nothing was sent).' : r.opened ? 'Draft opened in a new tab. Review and press Send there.' : `Reply sent to ${(m.replyTo || m.from).email}`);
  }),
  bulkUnsub: () => bulk(false),
  bulkUnsubArchive: () => bulk(true),
};

async function bulk(archive) {
  const emails = [...document.querySelectorAll('.usel:checked')].map((x) => x.value);
  if (!emails.length) return toast('Select at least one sender.', true);
  if (!confirm(`Unsubscribe from ${emails.length} sender(s)${archive ? ' and archive all their emails' : ''}?`)) return;
  await withBusy('bulk', () => unsubSenders(emails, archive));
}

const TOOLBAR = {
  openmail: () => { const a = S.accounts[0]; window.open(!a ? 'https://outlook.office.com/mail/' : a.provider === 'gmail' ? `https://mail.google.com/mail/u/${a.sessionIndex ?? 0}/` : `https://${a.sessionHost || 'outlook.office.com'}/mail/`, '_blank'); },
  sync: () => doSync(true),
  copy: async () => {
    const D = derive(); const brief = S.brief?.items || ruleBrief(D.ms, D.waiting, D.events);
    const txt = `Inbox brief – ${new Date().toDateString()}\n\n${brief.map((b) => '• ' + b).join('\n')}\n\nDo next:\n${D.next.slice(0, 5).map((m, i) => `${i + 1}. ${actionTitle(m)} (${m.from.name}, ${ageDays(m.date)}d)`).join('\n')}`;
    await navigator.clipboard.writeText(txt); toast('Brief and Do-next list copied.');
  },
  privacy: () => { document.body.classList.toggle('privacy'); render(); },
  theme: async () => { S.settings = await store.saveSettings({ theme: S.settings.theme === 'light' ? 'dark' : 'light' }); document.body.dataset.theme = S.settings.theme; },
  full: () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()),
  triage: () => withBusy('triage', async () => {
    const targets = derive().ms.filter((m) => m.unread || m.status === 'reply').slice(0, 30);
    if (!targets.length) return toast('Nothing unread to triage.');
    const res = await triage(S.settings, targets);
    const byUid = new Map();
    for (const r of res) { const m = targets[r.i]; if (m && CATEGORIES.includes(r.category)) byUid.set(m.uid, r); }
    S.raw = S.raw.map((m) => { const r = byUid.get(m.uid); return r ? { ...m, category: r.category, aiCategory: r.category, needsReply: !!r.needsReply && !m.replied, aiNeedsReply: !!r.needsReply, aiPriority: r.priority, aiWhy: r.why } : m; });
    await store.saveMessages(S.raw); toast(`Claude triaged ${byUid.size} emails.`);
  }),
  help: helpModal,
  settings: settingsModal,
  connect: connectModal,
};

// ---------- events ----------
document.addEventListener('click', async (e) => {
  if (e.target.id === 'modal') return closeModal();
  const t = e.target.closest('[data-tab],[data-tb],[data-go-status],[data-open],[data-reply],[data-weblink],[data-done],[data-act],[data-add],[data-chip],[data-unsub],[data-archsender],[data-reconnect],[data-remove]');
  if (!t) return;
  const d = t.dataset;
  if (d.tab) return go(d.tab);
  if (d.tb) return TOOLBAR[d.tb]?.();
  if (d.goStatus) return go('status', d.goStatus);
  if (d.open) return openMessage(d.open);
  if (d.reply) return openMessage(d.reply, true);
  if (d.weblink) { const m = S.raw.find((x) => x.uid === d.weblink); return m?.webLink ? window.open(m.webLink, '_blank', 'noopener') : openMessage(d.weblink); }
  if (d.done) {
    const m = annotate(S.raw).find((x) => x.uid === d.done);
    S.raw = m.status === 'done' ? await engine.undoDone(m) : await engine.markDone(m);
    toast(m.status === 'done' ? 'Moved back to the queue' : 'Marked done'); return render();
  }
  if (d.chip) { S.hidden.has(d.chip) ? S.hidden.delete(d.chip) : S.hidden.add(d.chip); return render(); }
  if (d.add) {
    if (S.settings.demoMode) return toast('Exit demo mode before connecting real accounts.', true);
    return withBusy('add', async () => { await engine.addAccount(d.add); await reload(); closeModal(); toast('Connected. Syncing…'); S.busy.add = false; await doSync(); });
  }
  if (d.unsub) return withBusy('act', () => unsubSenders([d.unsub], false));
  if (d.archsender) {
    const list = S.raw.filter((m) => m.from.email === d.archsender);
    if (!confirm(`Archive ${list.length} email(s) from ${d.archsender}?`)) return;
    return withBusy('act', async () => { for (const m of list) await engine.archive(m); S.raw = await store.getMessages(); toast(`Archived ${list.length} emails`); });
  }
  if (d.reconnect) return withBusy('sync', async () => { await engine.reconnect(d.reconnect); await reload(); });
  if (d.remove) { if (!confirm('Remove this mailbox and its cached mail from the control room?')) return; await engine.removeAccount(d.remove); await reload(); closeModal(); return render(); }
  if (d.act && t.tagName !== 'SELECT' && ACTIONS[d.act]) return ACTIONS[d.act]();
});

document.addEventListener('change', async (e) => {
  if (e.target.id === 'selAll') document.querySelectorAll('.usel').forEach((c) => (c.checked = e.target.checked));
  if (e.target.dataset.act === 'recat') {
    const cat = e.target.value; const m = current();
    S.raw = S.raw.map((x) => (x.uid === m.uid ? { ...x, category: cat, aiCategory: cat } : x));
    await store.saveMessages(S.raw); toast(`Moved to ${cat}`); render();
  }
});

document.addEventListener('input', (e) => {
  if (e.target.id === 'replyBox') S.draft[S.selected] = e.target.value;
  if (e.target.id === 'instr') S.instr = e.target.value;
  if (e.target.id === 'search') { S.search = e.target.value; clearTimeout(S._st); S._st = setTimeout(render, 150); }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { if ($('#modal').classList.contains('open')) return closeModal(); if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return document.activeElement.blur(); }
  if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) || e.metaKey || e.ctrlKey || e.altKey || $('#modal').classList.contains('open')) return;
  const k = e.key;
  if (k === '/') { e.preventDefault(); $('#search').focus(); }
  else if (['1', '2', '3', '4'].includes(k)) go(['dashboard', 'status', 'calendar', 'insights'][+k - 1]);
  else if (k === 'j') selectNext(1);
  else if (k === 'k') selectNext(-1);
  else if (!S.selected) return;
  else if (k === 'e' && engine.canModify(current(), S.accounts)) ACTIONS.archive();
  else if (k === '#' && engine.canModify(current(), S.accounts)) ACTIONS.trash();
  else if (k === 'f') ACTIONS.flag();
  else if (k === 'd') document.querySelector(`[data-done="${CSS.escape(S.selected)}"]`)?.click();
  else if (k === 'r') { e.preventDefault(); ACTIONS.focusReply(); }
});

$('#snapPill').addEventListener('click', () => generateBrief(true));

async function doSync(interactive = false) {
  if (!S.accounts.length && !S.settings.demoMode) return connectModal();
  await withBusy('sync', async () => {
    await engine.syncAll({ interactive });
    await reload();
    const bad = S.accounts.filter((a) => a.status !== 'ok');
    if (bad.length) toast(bad.map((a) => `${a.email}: ${a.error}`).join(' · '), true);
  });
}

function handlePending() {
  if (pendingOpen) { const uid = pendingOpen; pendingOpen = null; if (S.raw.some((m) => m.uid === uid)) openMessage(uid, true); }
  if (pendingConnect) { pendingConnect = false; connectModal(); }
}
window.addEventListener('hashchange', () => { const before = S.tab + S.status; parseHash(); if (before !== S.tab + S.status) { S.selected = null; render(); } handlePending(); });
store.onChange(async (ch) => { if ((ch.messages || ch.accounts || ch.events) && !Object.values(S.busy).some(Boolean)) { await reload(); render(); } });
setInterval(renderClocks, 1000);
setInterval(() => { if (!Object.values(S.busy).some(Boolean) && !$('#modal').classList.contains('open') && document.activeElement.tagName !== 'TEXTAREA' && document.activeElement.tagName !== 'INPUT') renderHero(derive()); }, 30000);

(async function init() {
  $('#searchIc').innerHTML = ic('search', 18);
  parseHash();
  await reload();
  render();
  handlePending();
  const last = await store.get('lastSync', 0);
  if (S.accounts.length && !S.settings.demoMode && Date.now() - last > 5 * 60e3) await doSync(false);
  if (S.settings.anthropicKey && S.accounts.length && (!S.brief || Date.now() - S.brief.at > 6 * 36e5)) generateBrief();
})();
