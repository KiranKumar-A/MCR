// Mail-by-status model: what each email needs from you, plus the derived
// "Do next" ranking, inbox pressure score, waiting-on-others and a rule-based brief.

export const STATUSES = [
  { id: 'reply', label: 'Reply needed', sub: 'People waiting for an answer', color: '#ff4d5e', icon: 'reply' },
  { id: 'approve', label: 'Approve & act', sub: 'Requests, approvals and deadlines', color: '#ffb020', icon: 'bolt' },
  { id: 'flag', label: 'Follow-up flags', sub: 'Flagged across your mailboxes', color: '#a78bfa', icon: 'flag' },
  { id: 'toread', label: 'To read', sub: 'Worth reading, not urgent', color: '#4cc2ff', icon: 'book' },
  { id: 'waiting', label: 'Waiting on others', sub: 'You asked, no answer yet', color: '#94a3b8', icon: 'clock' },
  { id: 'new', label: 'New today', sub: 'Arrived since midnight', color: '#22d3ee', icon: 'mail' },
  { id: 'done', label: 'Done today', sub: 'Answered or completed today', color: '#34d399', icon: 'check' },
];
export const STATUS = Object.fromEntries(STATUSES.map((s) => [s.id, s]));

const APPROVE_RE = /\b(approv(e|al)|sign[- ]?off|please sign|signature (required|needed)|authori[sz]e|action required|deadline|due (by|on|date|today|tomorrow)|by (eod|cob|end of (day|week))|expir(es|ing|y)|renewal|confirm by|submit by|respond by|asap)\b/i;
const BULK = ['Newsletters', 'Promotions', 'Social', 'Notifications'];

export const startOfToday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); };
export const ageDays = (ts) => Math.max(0, Math.floor((Date.now() - ts) / 864e5));

export function dueHint(m) {
  const t = `${m.subject} ${m.snippet}`;
  const d = t.match(/\b(today|tomorrow|eod|cob|end of (day|week)|(mon|tues|wednes|thurs|fri|satur|sun)day|\d{1,2}\s(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\w*)\b/i);
  return d ? d[0] : null;
}

export function statusOf(m) {
  if (m.doneAt && m.doneAt >= startOfToday()) return 'done';
  if (m.replied && m.replied >= startOfToday()) return 'done';
  if (m.doneAt || m.replied) return 'fyi';
  if (m.risk?.level === 'high') return 'fyi';
  const bulk = BULK.includes(m.category);
  if (!bulk && APPROVE_RE.test(`${m.subject} ${m.snippet}`) && !/no-?reply/.test(m.from.email)) return 'approve';
  if (m.needsReply) return 'reply';
  if (m.flagged || m.localFlag) return 'flag';
  if (m.unread && !['Promotions', 'Social'].includes(m.category)) return 'toread';
  return 'fyi';
}

export function readMinutes(m) {
  if (m.sizeEstimate) return Math.min(15, Math.max(1, Math.round(m.sizeEstimate / 9000)));
  return Math.min(8, Math.max(1, Math.round(m.snippet.length / 90)));
}

export function annotate(messages) {
  const today = startOfToday();
  return messages.map((m) => ({ ...m, status: statusOf(m), isNew: m.date >= today }));
}

// Sent mail that asked something and has had no inbound reply in the same thread.
export function waitingOnOthers(sent, messages) {
  return sent.filter((s) => {
    if (Date.now() - s.date < 864e5) return false;
    if (!/\?|please|could you|can you|let me know|kindly|awaiting/i.test(`${s.subject} ${s.snippet}`)) return false;
    return !messages.some((m) => m.accountId === s.accountId && m.threadId === s.threadId && m.date > s.date);
  }).sort((a, b) => a.date - b.date);
}

export function firstName(n = '') { return (n.split(/[\s,(]/)[0] || n).replace(/[^\p{L}'-]/gu, '') || n; }

export function actionTitle(m) {
  const subj = m.subject.replace(/^(re|fw|fwd):\s*/gi, '');
  if (m.status === 'reply') return `Reply to ${firstName(m.from.name)}: ${subj}`;
  if (m.status === 'approve') return `Act on: ${subj.replace(/^(approval needed|action required|please (approve|sign)|reminder)\s*[:\-–]\s*/i, '')}`;
  if (m.status === 'flag') return `Follow up: ${subj}`;
  return subj;
}

export function doNext(ms, vipTest = () => false) {
  const w = { reply: 50, approve: 48, flag: 28 };
  return ms.filter((m) => w[m.status]).map((m) => ({
    m, score: w[m.status] + Math.min(40, ageDays(m.date) * 2) + (m.category === 'Priority' || vipTest(m) ? 20 : 0) + (m.aiPriority || 0) * 6 + (m.unread ? 4 : 0),
  })).sort((a, b) => b.score - a.score).map((x) => x.m);
}

export function pressure(ms, waiting = [], events = []) {
  const reply = ms.filter((m) => m.status === 'reply');
  const parts = {
    'replies owed': reply.length * 5 + reply.reduce((s, m) => s + Math.min(5, Math.max(0, ageDays(m.date) - 2) / 2), 0),
    'approvals and deadlines': ms.filter((m) => m.status === 'approve').length * 6,
    'follow-up flags': ms.filter((m) => m.status === 'flag').length * 2,
    'high-risk emails': ms.filter((m) => m.risk?.level === 'high').length * 5,
    'unread backlog': Math.min(8, ms.filter((m) => m.unread).length * 0.3),
    'meeting clashes': clashes(events).length * 3,
  };
  const raw = Object.values(parts).reduce((a, b) => a + b, 0);
  const score = Math.min(100, Math.round(100 * (1 - Math.exp(-raw / 75))));
  const top = Object.entries(parts).sort((a, b) => b[1] - a[1])[0];
  const n = top[0] === 'replies owed' ? reply.length : null;
  return {
    score,
    label: score < 25 ? 'CALM' : score < 50 ? 'STEADY' : score < 75 ? 'BUSY' : 'CRITICAL',
    driver: top[1] > 0 ? `Driven by ${n !== null ? n + ' ' : ''}${top[0]}` : 'Nothing pressing',
  };
}

export function clashes(events) {
  const ev = events.filter((e) => !e.allDay).sort((a, b) => a.start - b.start);
  const out = [];
  for (let i = 0; i < ev.length; i++) for (let j = i + 1; j < ev.length && ev[j].start < ev[i].end; j++) out.push([ev[i], ev[j]]);
  return out;
}

export function ruleBrief(ms, waiting, events) {
  const out = [];
  const reply = ms.filter((m) => m.status === 'reply').sort((a, b) => a.date - b.date);
  if (reply.length) out.push(`${reply.length} ${reply.length === 1 ? 'person is' : 'people are'} waiting for your reply; the oldest is ${firstName(reply[0].from.name)}'s "${reply[0].subject}" (${ageDays(reply[0].date)}d).`);
  const appr = ms.filter((m) => m.status === 'approve');
  if (appr.length) out.push(`${appr.length} approval or deadline item${appr.length > 1 ? 's' : ''}: ${appr.slice(0, 2).map((m) => `"${m.subject}"`).join(', ')}.`);
  const high = ms.filter((m) => m.risk?.level === 'high');
  if (high.length) out.push(`${high.length} high-risk email${high.length > 1 ? 's look' : ' looks'} like phishing or fraud. Don't click links in them; verify the senders separately.`);
  if (waiting.length) out.push(`You're waiting on ${waiting.length} answer${waiting.length > 1 ? 's' : ''}; the oldest is "${waiting[0].subject}" (${ageDays(waiting[0].date)}d).`);
  const c = clashes(events);
  if (c.length) out.push(`Calendar clash: "${c[0][0].title}" overlaps "${c[0][1].title}" on ${new Date(c[0][1].start).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}.`);
  if (!out.length) out.push('Nothing urgent: no replies owed, approvals or risky mail right now.');
  return out;
}
