// Shared engine used by the dashboard and the background worker.
// Accounts have a mode: 'oauth' (full access via Gmail API / Microsoft Graph)
// or 'session' (Quick login: reads from the browser's signed-in Gmail / Outlook Web).
import * as store from './store.js';
import { authorize, getToken } from './auth.js';
import { enrich } from './classify.js';
import * as gmail from './providers/gmail.js';
import * as outlook from './providers/outlook.js';
import * as gmailSession from './providers/gmail-session.js';
import * as outlookSession from './providers/outlook-session.js';
import { demoAccounts, demoMessages, demoBody, demoSent, demoEvents } from './demo.js';

const OAUTH = { gmail, outlook };
const COLORS = ['#4cc2ff', '#3ddc97', '#c792ea', '#ffb547', '#ff7eb6', '#7fd1b9', '#f78c6c', '#82aaff'];
const KEEP = ['aiCategory', 'aiNeedsReply', 'aiPriority', 'aiWhy', 'replied', 'unsubscribed', 'doneAt', 'localFlag'];

function nextColor(accounts) { return COLORS[accounts.length % COLORS.length]; }

// ---------- connecting ----------
export async function addAccount(provider) {
  const settings = await store.getSettings();
  const clientId = provider === 'gmail' ? settings.googleClientId : settings.msClientId;
  const { token, expiresAt } = await authorize(provider, clientId, { interactive: true });
  const prof = await OAUTH[provider].profile(token);
  const accounts = await store.getAccounts();
  const existing = accounts.find((a) => a.mode !== 'session' && a.provider === provider && a.email === prof.email);
  if (existing) Object.assign(existing, { token, expiresAt, status: 'ok', error: null });
  else accounts.push({ id: crypto.randomUUID(), mode: 'oauth', provider, email: prof.email, token, expiresAt, color: nextColor(accounts), status: 'ok', lastSync: 0 });
  await store.saveAccounts(accounts);
  return accounts;
}

// Quick login: find every Google account signed in to this browser.
export async function detectGmailSessions() {
  const found = await gmailSession.detectAccounts();
  const accounts = await store.getAccounts();
  let added = 0;
  for (const f of found) {
    const ex = accounts.find((a) => a.mode === 'session' && a.provider === 'gmail' && a.email === f.email);
    if (ex) { ex.sessionIndex = f.index; ex.status = 'ok'; ex.error = null; continue; }
    accounts.push({ id: 'gs-' + f.email, mode: 'session', provider: 'gmail', email: f.email, sessionIndex: f.index, color: nextColor(accounts), status: 'ok', lastSync: 0 });
    added++;
  }
  await store.saveAccounts(accounts);
  return { found: found.length, added };
}

// Quick login: register Outlook Web tabs the content script has seen.
export async function ingestOutlookSessions() {
  const snaps = await outlookSession.snapshots();
  const accounts = await store.getAccounts();
  let changed = false;
  for (const s of snaps) {
    if (accounts.some((a) => a.mode === 'session' && a.sessionKey === s.key)) continue;
    accounts.push({ id: 'os-' + s.key, mode: 'session', provider: 'outlook', email: s.email || s.name, sessionKey: s.key, sessionHost: s.host, color: nextColor(accounts), status: 'ok', lastSync: 0 });
    changed = true;
  }
  if (changed) await store.saveAccounts(accounts);
  return changed;
}

// Lightweight refresh of Outlook Web (Quick login) mailboxes only.
export async function syncOutlookSessions() {
  const settings = await store.getSettings();
  if (settings.demoMode) return;
  await ingestOutlookSessions();
  const accounts = await store.getAccounts();
  const targets = accounts.filter((a) => a.mode === 'session' && a.provider === 'outlook');
  if (!targets.length) return;
  const old = await store.getMessages();
  const oldByUid = new Map(old.map((m) => [m.uid, m]));
  const ids = new Set(targets.map((a) => a.id));
  const out = old.filter((m) => !ids.has(m.accountId));
  for (const acc of targets) {
    try {
      for (const raw of await outlookSession.listInbox(acc)) {
        const uid = `${acc.id}:${raw.id}`;
        const prev = oldByUid.get(uid);
        const keep = prev ? Object.fromEntries(KEEP.map((k) => [k, prev[k]])) : {};
        out.push(enrich({ ...raw, ...keep, uid, accountId: acc.id, provider: 'outlook', mode: 'session' }, acc, settings));
      }
      acc.status = 'ok'; acc.error = null; acc.lastSync = Date.now();
    } catch (e) { acc.status = 'auth'; acc.error = e.message; out.push(...old.filter((m) => m.accountId === acc.id)); }
  }
  out.sort((a, b) => b.date - a.date);
  await store.set({ accounts, messages: out });
}

export async function removeAccount(id) {
  const accounts = (await store.getAccounts()).filter((a) => a.id !== id);
  const keep = (x) => x.accountId !== id;
  await store.set({ accounts, messages: (await store.getMessages()).filter(keep), sent: (await store.getSent()).filter(keep), events: (await store.getEvents()).filter(keep) });
}

export async function reconnect(id) {
  const settings = await store.getSettings();
  const accounts = await store.getAccounts();
  const acc = accounts.find((a) => a.id === id);
  if (acc.mode === 'session') {
    window.open(acc.provider === 'gmail' ? gmailSession.signInUrl : `https://${acc.sessionHost || 'outlook.office.com'}/mail/`, '_blank');
    return;
  }
  acc.token = null;
  await getToken(acc, settings, { interactive: true });
  return syncAll();
}

// ---------- sync ----------
export async function syncAll({ interactive = false } = {}) {
  const settings = await store.getSettings();
  if (settings.demoMode) return loadDemo(false);
  await ingestOutlookSessions().catch(() => {});
  const accounts = await store.getAccounts();
  const [old, oldSent, oldEvents] = [await store.getMessages(), await store.getSent(), await store.getEvents()];
  const oldByUid = new Map(old.map((m) => [m.uid, m]));
  const fresh = [], sent = [], events = [], newHighRisk = [];
  const cutoff = Date.now() - settings.lookbackDays * 864e5;

  await Promise.all(accounts.map(async (acc) => {
    try {
      let list;
      if (acc.mode === 'session') {
        list = acc.provider === 'gmail' ? await gmailSession.listInbox(acc) : await outlookSession.listInbox(acc);
      } else {
        const token = await getToken(acc, settings, { interactive });
        const P = OAUTH[acc.provider];
        list = await P.listInbox(token, { max: settings.maxPerAccount, lookbackDays: settings.lookbackDays });
        const [s, e] = await Promise.all([
          P.listSent(token, { lookbackDays: settings.lookbackDays }).catch(() => null),
          P.listEvents(token).catch(() => null),
        ]);
        sent.push(...(s || oldSent.filter((x) => x.accountId === acc.id)).map((x) => ({ ...x, accountId: acc.id })));
        events.push(...(e || oldEvents.filter((x) => x.accountId === acc.id)).map((x) => ({ ...x, accountId: acc.id })));
      }
      const seen = new Set();
      for (const raw of list) {
        const uid = `${acc.id}:${raw.id}`;
        seen.add(uid);
        const prev = oldByUid.get(uid);
        const keep = prev ? Object.fromEntries(KEEP.map((k) => [k, prev[k]])) : {};
        const m = enrich({ ...raw, ...keep, uid, accountId: acc.id, provider: acc.provider, mode: acc.mode }, acc, settings);
        if (!prev && m.risk.level === 'high') newHighRisk.push(m);
        fresh.push(m);
      }
      // Quick-login Gmail only sees unread mail; keep recently seen messages as read.
      if (acc.mode === 'session') {
        for (const m of old) if (m.accountId === acc.id && !seen.has(m.uid) && m.date > cutoff) fresh.push({ ...m, unread: false });
      }
      acc.status = 'ok'; acc.error = null; acc.lastSync = Date.now();
    } catch (e) {
      acc.status = e.name === 'AuthError' || e.status === 401 ? 'auth' : 'error';
      acc.error = e.message;
      fresh.push(...old.filter((m) => m.accountId === acc.id));
      sent.push(...oldSent.filter((m) => m.accountId === acc.id));
      events.push(...oldEvents.filter((m) => m.accountId === acc.id));
    }
  }));

  fresh.sort((a, b) => b.date - a.date);
  const latest = await store.getAccounts();
  for (const a of latest) { const s = accounts.find((x) => x.id === a.id); if (s) Object.assign(a, { status: s.status, error: s.error, lastSync: s.lastSync, sessionIndex: s.sessionIndex }); }
  await store.set({ accounts: latest, messages: fresh, sent, events, lastSync: Date.now() });
  return { messages: fresh, newHighRisk };
}

export async function reclassifyAll() {
  const settings = await store.getSettings();
  const accounts = await store.getAccounts();
  const msgs = (await store.getMessages()).map((m) => enrich(m, accounts.find((a) => a.id === m.accountId) || { email: '' }, settings));
  await store.saveMessages(msgs);
  return msgs;
}

// ---------- actions ----------
async function ctx(msg) {
  const settings = await store.getSettings();
  const acc = (await store.getAccounts()).find((a) => a.id === msg.accountId);
  if (settings.demoMode || acc?.demo) return { demo: true, acc };
  if (acc.mode === 'session') return { session: true, acc };
  const token = await getToken(acc, settings, { interactive: true });
  return { token, acc, P: OAUTH[acc.provider] };
}

async function patchMessage(uid, patch, remove = false) {
  let msgs = await store.getMessages();
  msgs = remove ? msgs.filter((m) => m.uid !== uid) : msgs.map((m) => (m.uid === uid ? { ...m, ...patch } : m));
  await store.saveMessages(msgs);
  return msgs;
}

export const canModify = (msg, accounts) => {
  const a = accounts.find((x) => x.id === msg.accountId);
  return !a || a.demo || a.mode !== 'session';
};

export async function getBody(msg) {
  const c = await ctx(msg);
  if (c.demo) { if (msg.unread) await patchMessage(msg.uid, { unread: false }); return demoBody(msg); }
  if (c.session) return { html: null, text: msg.snippet + '\n\n(Quick login shows the preview only. Click "Open" to read the full email in ' + (msg.provider === 'gmail' ? 'Gmail' : 'Outlook') + '.)', attachments: [], previewOnly: true };
  const body = await c.P.getBody(c.token, msg.id);
  if (msg.unread) { c.P.markRead(c.token, msg.id).catch(() => {}); await patchMessage(msg.uid, { unread: false }); }
  return body;
}

export async function markDone(msg) { return patchMessage(msg.uid, { doneAt: Date.now(), needsReply: false }); }
export async function undoDone(msg) { return patchMessage(msg.uid, { doneAt: null, replied: null }); }

export async function toggleFlag(msg) {
  const on = !(msg.flagged || msg.localFlag);
  const c = await ctx(msg);
  if (c.P) { await c.P.setFlag(c.token, msg.id, on); return patchMessage(msg.uid, { flagged: on, localFlag: false }); }
  return patchMessage(msg.uid, { localFlag: on, flagged: on ? msg.flagged : false });
}

export async function markRead(msg) { const c = await ctx(msg); if (c.P) await c.P.markRead(c.token, msg.id); return patchMessage(msg.uid, { unread: false }); }
export async function archive(msg) { const c = await ctx(msg); if (c.session) throw new Error('Quick login is read-only. Use Done, or Open the email to archive it there.'); if (c.P) await c.P.archive(c.token, msg.id); return patchMessage(msg.uid, null, true); }
export async function trash(msg) { const c = await ctx(msg); if (c.session) throw new Error('Quick login is read-only. Open the email to delete it there.'); if (c.P) await c.P.trash(c.token, msg.id); return patchMessage(msg.uid, null, true); }

// Full access: sends directly. Quick login: opens the provider's compose window prefilled.
export async function sendReply(msg, body) {
  const c = await ctx(msg);
  if (c.session) {
    const to = (msg.replyTo || msg.from).email;
    const subject = /^re:/i.test(msg.subject) ? msg.subject : 'Re: ' + msg.subject;
    const url = (msg.provider === 'gmail' ? gmailSession : outlookSession).composeUrl(c.acc, { to, subject, body });
    window.open(url, '_blank', 'noopener');
    return { msgs: await patchMessage(msg.uid, { replied: Date.now(), needsReply: false }), opened: true };
  }
  if (c.P) await c.P.reply(c.token, c.acc, msg, body);
  return { msgs: await patchMessage(msg.uid, { replied: Date.now(), needsReply: false, unread: false }), opened: false };
}

// RFC 8058 one-click POST when offered, else mailto, else open the page.
export async function unsubscribe(msg) {
  const u = msg.unsubscribe;
  if (!u) throw new Error('No unsubscribe link in this email.');
  const c = await ctx(msg);
  let method = 'demo';
  if (!c.demo) {
    if (u.oneClick && u.http && typeof chrome !== 'undefined' && chrome.permissions) {
      const origin = new URL(u.http).origin + '/*';
      let granted = await chrome.permissions.contains({ origins: [origin] });
      if (!granted) granted = await chrome.permissions.request({ origins: [origin] }).catch(() => false);
      if (granted) {
        const r = await fetch(u.http, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'List-Unsubscribe=One-Click' });
        if (!r.ok) throw new Error(`Sender's unsubscribe endpoint returned ${r.status}`);
        method = 'one-click';
      }
    }
    if (method === 'demo' && u.mailto && c.P) {
      const url = new URL(u.mailto);
      await c.P.sendSimple(c.token, c.acc, decodeURIComponent(url.pathname), url.searchParams.get('subject') || 'unsubscribe', url.searchParams.get('body') || 'unsubscribe');
      method = 'email';
    }
    if (method === 'demo' && u.http) { window.open(u.http, '_blank', 'noopener'); method = 'page'; }
    if (method === 'demo') throw new Error('Open the email to unsubscribe from its link.');
  }
  const msgs = (await store.getMessages()).map((m) => (m.from.email === msg.from.email ? { ...m, unsubscribed: method } : m));
  await store.saveMessages(msgs);
  return { method, msgs };
}

// ---------- demo ----------
export async function loadDemo(reset = true) {
  const settings = await store.getSettings();
  const accounts = demoAccounts();
  const existing = reset ? null : await store.getMessages();
  const messages = existing?.length && existing[0].accountId?.startsWith('demo') ? existing
    : demoMessages().map((m) => enrich(m, accounts.find((a) => a.id === m.accountId), settings));
  await store.set({ accounts, messages, sent: demoSent(), events: demoEvents(), lastSync: Date.now(), settings: { ...settings, demoMode: true } });
  return { messages, newHighRisk: [] };
}

export async function exitDemo() {
  const settings = await store.getSettings();
  await store.set({ accounts: [], messages: [], sent: [], events: [], brief: null, settings: { ...settings, demoMode: false } });
}
