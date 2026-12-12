import { api, parseListUnsubscribe } from '../http.js';

const BASE = 'https://graph.microsoft.com/v1.0/me';

export async function profile(token) {
  const me = await api(BASE + '?$select=mail,userPrincipalName,displayName', token);
  return { email: (me.mail || me.userPrincipalName).toLowerCase(), name: me.displayName };
}

const SELECT = ['id', 'conversationId', 'subject', 'from', 'replyTo', 'toRecipients', 'receivedDateTime', 'bodyPreview',
  'isRead', 'inferenceClassification', 'hasAttachments', 'internetMessageId', 'internetMessageHeaders', 'webLink', 'flag'].join(',');

export async function listInbox(token, { max = 75, lookbackDays = 14 } = {}) {
  const since = new Date(Date.now() - lookbackDays * 864e5).toISOString();
  const url = `${BASE}/mailFolders/inbox/messages?$top=${Math.min(max, 100)}&$select=${SELECT}` +
    `&$filter=receivedDateTime ge ${since}&$orderby=receivedDateTime desc`;
  const res = await api(url, token);
  return (res.value || []).map(normalize);
}

function hdr(m, name) {
  return (m.internetMessageHeaders || []).find((h) => h.name.toLowerCase() === name.toLowerCase())?.value || '';
}

function addr(a) {
  if (!a?.emailAddress) return { name: 'Unknown', email: '' };
  return { name: a.emailAddress.name || a.emailAddress.address, email: (a.emailAddress.address || '').toLowerCase() };
}

function normalize(m) {
  return {
    id: m.id,
    threadId: m.conversationId,
    from: addr(m.from),
    to: (m.toRecipients || []).map((r) => r.emailAddress.address).join(', '),
    replyTo: m.replyTo?.length ? addr(m.replyTo[0]) : null,
    subject: m.subject || '(no subject)',
    snippet: m.bodyPreview || '',
    date: new Date(m.receivedDateTime).getTime(),
    unread: !m.isRead,
    labels: [],
    providerCategory: m.inferenceClassification === 'other' ? 'OTHER' : 'FOCUSED',
    isSpam: false,
    flagged: m.flag?.flagStatus === 'flagged',
    messageId: m.internetMessageId,
    references: '',
    authResults: hdr(m, 'Authentication-Results'),
    unsubscribe: parseListUnsubscribe(hdr(m, 'List-Unsubscribe'), hdr(m, 'List-Unsubscribe-Post')),
    hasAttachments: m.hasAttachments,
    webLink: m.webLink,
  };
}

export async function getBody(token, id) {
  const m = await api(`${BASE}/messages/${id}?$select=body&$expand=attachments($select=name)`, token);
  const isHtml = m.body?.contentType === 'html';
  return {
    html: isHtml ? m.body.content : null,
    text: isHtml ? null : m.body?.content,
    attachments: (m.attachments || []).map((a) => a.name),
  };
}

export const markRead = (token, id) => api(`${BASE}/messages/${id}`, token, { method: 'PATCH', body: { isRead: true } });
export const archive = (token, id) => api(`${BASE}/messages/${id}/move`, token, { method: 'POST', body: { destinationId: 'archive' } });
export const trash = (token, id) => api(`${BASE}/messages/${id}/move`, token, { method: 'POST', body: { destinationId: 'deleteditems' } });

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export async function reply(token, account, msg, body) {
  return api(`${BASE}/messages/${msg.id}/reply`, token, {
    method: 'POST',
    body: { comment: esc(body).replace(/\n/g, '<br>') },
  });
}

export async function sendSimple(token, account, to, subject, body) {
  return api(`${BASE}/sendMail`, token, {
    method: 'POST',
    body: { message: { subject, body: { contentType: 'Text', content: body }, toRecipients: [{ emailAddress: { address: to } }] } },
  });
}

export const setFlag = (token, id, on) => api(`${BASE}/messages/${id}`, token, { method: 'PATCH', body: { flag: { flagStatus: on ? 'flagged' : 'notFlagged' } } });

export async function listSent(token, { lookbackDays = 14, max = 60 } = {}) {
  const since = new Date(Date.now() - lookbackDays * 864e5).toISOString();
  const res = await api(`${BASE}/mailFolders/sentitems/messages?$top=${max}&$select=id,conversationId,subject,toRecipients,sentDateTime,bodyPreview&$filter=sentDateTime ge ${since}&$orderby=sentDateTime desc`, token);
  return (res.value || []).map((m) => ({ id: m.id, threadId: m.conversationId, to: (m.toRecipients || []).map((r) => r.emailAddress.address).join(', '), subject: m.subject || '', snippet: m.bodyPreview || '', date: new Date(m.sentDateTime).getTime() }));
}

export async function listEvents(token, { days = 8 } = {}) {
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const end = new Date(start.getTime() + days * 864e5);
  const res = await api(`${BASE}/calendarView?startDateTime=${start.toISOString()}&endDateTime=${end.toISOString()}&$top=150&$orderby=start/dateTime&$select=id,subject,start,end,isAllDay,isCancelled,isOrganizer,onlineMeeting,location,responseStatus,webLink`, token, { headers: { Prefer: 'outlook.timezone="UTC"' } });
  return (res.value || []).filter((e) => !e.isCancelled && e.responseStatus?.response !== 'declined').map((e) => ({
    id: e.id, title: e.subject || '(busy)',
    start: new Date(e.start.dateTime + 'Z').getTime(), end: new Date(e.end.dateTime + 'Z').getTime(),
    allDay: e.isAllDay, organizer: e.isOrganizer, location: e.location?.displayName || '',
    joinUrl: e.onlineMeeting?.joinUrl || null, webLink: e.webLink,
  }));
}
