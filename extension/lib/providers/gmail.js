import { api, pool, parseAddress, parseListUnsubscribe, b64urlEncodeUtf8, b64urlDecodeUtf8, b64Utf8 } from '../http.js';

const BASE = 'https://gmail.googleapis.com/gmail/v1/users/me';
const META_HEADERS = ['From', 'To', 'Subject', 'Date', 'Reply-To', 'Message-ID', 'References',
  'List-Unsubscribe', 'List-Unsubscribe-Post', 'Authentication-Results'];

export async function profile(token) {
  const p = await api(`${BASE}/profile`, token);
  return { email: p.emailAddress.toLowerCase() };
}

export async function listInbox(token, { max = 75, lookbackDays = 14 } = {}) {
  const q = encodeURIComponent(`in:inbox newer_than:${lookbackDays}d`);
  const list = await api(`${BASE}/messages?maxResults=${max}&q=${q}`, token);
  const ids = (list.messages || []).map((m) => m.id);
  const hdrQs = META_HEADERS.map((h) => 'metadataHeaders=' + encodeURIComponent(h)).join('&');
  return pool(ids, 8, async (id) => {
    const m = await api(`${BASE}/messages/${id}?format=metadata&${hdrQs}`, token);
    return normalize(m);
  });
}

function header(headers, name) {
  return headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value || '';
}

function normalize(m) {
  const h = m.payload?.headers || [];
  const labels = m.labelIds || [];
  return {
    id: m.id,
    threadId: m.threadId,
    from: parseAddress(header(h, 'From')),
    to: header(h, 'To'),
    replyTo: header(h, 'Reply-To') ? parseAddress(header(h, 'Reply-To')) : null,
    subject: header(h, 'Subject') || '(no subject)',
    snippet: decodeEntities(m.snippet || ''),
    date: Number(m.internalDate),
    unread: labels.includes('UNREAD'),
    labels,
    providerCategory: labels.find((l) => l.startsWith('CATEGORY_')) || null,
    isSpam: labels.includes('SPAM'),
    flagged: labels.includes('STARRED'),
    sizeEstimate: m.sizeEstimate,
    messageId: header(h, 'Message-ID'),
    references: header(h, 'References'),
    authResults: header(h, 'Authentication-Results'),
    unsubscribe: parseListUnsubscribe(header(h, 'List-Unsubscribe'), header(h, 'List-Unsubscribe-Post')),
    hasAttachments: false,
    webLink: `https://mail.google.com/mail/u/0/#inbox/${m.threadId}`,
  };
}

function decodeEntities(s) {
  return s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
}

export async function getBody(token, id) {
  const m = await api(`${BASE}/messages/${id}?format=full`, token);
  let html = null, text = null;
  const attachments = [];
  (function walk(part) {
    if (!part) return;
    if (part.filename) attachments.push(part.filename);
    if (part.mimeType === 'text/html' && part.body?.data && !html) html = b64urlDecodeUtf8(part.body.data);
    if (part.mimeType === 'text/plain' && part.body?.data && !text) text = b64urlDecodeUtf8(part.body.data);
    (part.parts || []).forEach(walk);
  })(m.payload);
  return { html, text, attachments };
}

export const markRead = (token, id) => api(`${BASE}/messages/${id}/modify`, token, { method: 'POST', body: { removeLabelIds: ['UNREAD'] } });
export const archive = (token, id) => api(`${BASE}/messages/${id}/modify`, token, { method: 'POST', body: { removeLabelIds: ['INBOX'] } });
export const trash = (token, id) => api(`${BASE}/messages/${id}/trash`, token, { method: 'POST' });

function encodeHeader(v) {
  return /[^\x20-\x7e]/.test(v) ? `=?UTF-8?B?${b64Utf8(v)}?=` : v;
}

function buildRaw({ from, to, subject, body, inReplyTo, references }) {
  const lines = [
    `From: ${from}`,
    `To: ${to}`,
    `Subject: ${encodeHeader(subject)}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
  ];
  if (inReplyTo) lines.push(`In-Reply-To: ${inReplyTo}`, `References: ${[references, inReplyTo].filter(Boolean).join(' ')}`);
  const b64body = b64Utf8(body).replace(/.{76}/g, '$&\r\n');
  return b64urlEncodeUtf8(lines.join('\r\n') + '\r\n\r\n' + b64body);
}

export async function reply(token, account, msg, body) {
  const to = (msg.replyTo || msg.from).email;
  const subject = /^re:/i.test(msg.subject) ? msg.subject : 'Re: ' + msg.subject;
  const raw = buildRaw({ from: account.email, to, subject, body, inReplyTo: msg.messageId, references: msg.references });
  return api(`${BASE}/messages/send`, token, { method: 'POST', body: { raw, threadId: msg.threadId } });
}

export async function sendSimple(token, account, to, subject, body) {
  const raw = buildRaw({ from: account.email, to, subject, body });
  return api(`${BASE}/messages/send`, token, { method: 'POST', body: { raw } });
}

export const setFlag = (token, id, on) => api(`${BASE}/messages/${id}/modify`, token, { method: 'POST', body: on ? { addLabelIds: ['STARRED'] } : { removeLabelIds: ['STARRED'] } });

export async function listSent(token, { lookbackDays = 14, max = 60 } = {}) {
  const q = encodeURIComponent(`in:sent newer_than:${lookbackDays}d`);
  const list = await api(`${BASE}/messages?maxResults=${max}&q=${q}`, token);
  const ids = (list.messages || []).map((m) => m.id);
  return pool(ids, 8, async (id) => {
    const m = await api(`${BASE}/messages/${id}?format=metadata&metadataHeaders=To&metadataHeaders=Subject`, token);
    const h = m.payload?.headers || [];
    return { id: m.id, threadId: m.threadId, to: header(h, 'To'), subject: header(h, 'Subject'), snippet: decodeEntities(m.snippet || ''), date: Number(m.internalDate) };
  });
}

export async function listEvents(token, { days = 8 } = {}) {
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const end = new Date(start.getTime() + days * 864e5);
  const url = `https://www.googleapis.com/calendar/v3/calendars/primary/events?singleEvents=true&orderBy=startTime&maxResults=150&timeMin=${start.toISOString()}&timeMax=${end.toISOString()}`;
  const res = await api(url, token);
  return (res.items || []).filter((e) => e.status !== 'cancelled' &&
    !(e.attendees || []).some((a) => a.self && a.responseStatus === 'declined')).map((e) => ({
    id: e.id, title: e.summary || '(busy)',
    start: new Date(e.start.dateTime || e.start.date + 'T00:00:00').getTime(),
    end: new Date(e.end.dateTime || e.end.date + 'T00:00:00').getTime(),
    allDay: !e.start.dateTime, organizer: !!e.organizer?.self, location: e.location || '',
    joinUrl: e.hangoutLink || e.conferenceData?.entryPoints?.find((p) => p.entryPointType === 'video')?.uri || null,
    webLink: e.htmlLink,
  }));
}
