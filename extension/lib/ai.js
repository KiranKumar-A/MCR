// Claude-powered helpers. Calls the Anthropic Messages API directly with the
// user's own API key (stored only in chrome.storage.local on this device).
import { CATEGORIES } from './classify.js';

async function callClaude(settings, system, user, maxTokens = 1024) {
  if (!settings.anthropicKey) throw new Error('Add your Anthropic API key in Settings to use AI features.');
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': settings.anthropicKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
      'content-type': 'application/json',
    },
    body: JSON.stringify({ model: settings.model, max_tokens: maxTokens, system, messages: [{ role: 'user', content: user }] }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error?.message || `Claude API error ${res.status}`);
  return data.content.filter((c) => c.type === 'text').map((c) => c.text).join('').trim();
}

export function htmlToText(html = '') {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('style,script,head').forEach((n) => n.remove());
  return (doc.body?.innerText || doc.body?.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
}

function emailContext(msg, bodyText) {
  return `From: ${msg.from.name} <${msg.from.email}>\nTo: ${msg.to}\nSubject: ${msg.subject}\nDate: ${new Date(msg.date).toString()}\n\n${(bodyText || msg.snippet).slice(0, 8000)}`;
}

export const TONES = {
  professional: 'Professional, clear and courteous.',
  friendly: 'Warm and friendly, still concise.',
  brief: 'Very brief: 1-3 sentences.',
  accept: 'Positive: accept / agree to what is asked.',
  decline: 'Politely decline what is asked, keeping the relationship warm.',
  followup: 'Acknowledge receipt and say a detailed response will follow by a specific reasonable time.',
};

export async function draftReply(settings, msg, bodyText, { tone = 'professional', instructions = '' } = {}) {
  const system = `You write email replies on behalf of ${settings.yourName || 'the user'}. ` +
    'Return ONLY the reply body as plain text: no subject line, no markdown, no placeholders like [Name] unless truly unknown. ' +
    'Match the language of the incoming email. Never invent facts, commitments, dates or numbers that are not in the email or the instructions; ' +
    'if information is missing, phrase the reply so the user can fill it in or ask a clarifying question. ' +
    (settings.signature ? `End with this signature exactly:\n${settings.signature}` : `Sign off with ${settings.yourName || 'a simple sign-off'}.`);
  const user = `Tone: ${TONES[tone] || tone}\n${instructions ? `Extra instructions from me: ${instructions}\n` : ''}\nEmail to reply to:\n---\n${emailContext(msg, bodyText)}\n---`;
  return callClaude(settings, system, user, 1200);
}

export async function summarize(settings, msg, bodyText) {
  const system = 'Summarize the email for a busy executive. Output 2-4 short bullet lines starting with "• ", then a final line "Action: ..." stating what (if anything) the recipient needs to do and by when. Plain text only.';
  return callClaude(settings, system, emailContext(msg, bodyText), 400);
}

export async function triage(settings, messages) {
  const items = messages.slice(0, 30).map((m, i) => `#${i} | from: ${m.from.name} <${m.from.email}> | subject: ${m.subject} | preview: ${m.snippet.slice(0, 220)}`).join('\n');
  const system = `You triage an inbox. For each email return JSON only: an array of objects {"i": number, "category": one of ${JSON.stringify(CATEGORIES)}, "needsReply": boolean, "priority": 1-5 (5 = most urgent), "why": short reason under 12 words}. No prose, no code fences.`;
  const out = await callClaude(settings, system, items, 3000);
  const json = out.slice(out.indexOf('['), out.lastIndexOf(']') + 1);
  return JSON.parse(json);
}

export async function dailyBrief(settings, { items, waiting, events }) {
  const lines = items.slice(0, 40).map((m) => `[${m.status}${m.risk?.level !== 'low' ? ', risk ' + m.risk.level : ''}] ${new Date(m.date).toDateString()} | ${m.from.name} | ${m.subject} | ${m.snippet.slice(0, 160)}`).join('\n');
  const w = waiting.slice(0, 10).map((s) => `${new Date(s.date).toDateString()} | to ${s.to} | ${s.subject}`).join('\n');
  const ev = events.slice(0, 20).map((e) => `${new Date(e.start).toString().slice(0, 21)} - ${e.title}`).join('\n');
  const system = 'You write a daily inbox brief for a busy executive. Return 3-5 bullet lines, each starting with "• ". Each bullet is one or two sentences, concrete (names, subjects, dates, ages), and ends with what to do. Prioritise: overdue replies, approvals/deadlines, risky emails, things the user is waiting on, calendar clashes, then patterns. Plain text, no headings, no markdown. Never invent facts.';
  const out = await callClaude(settings, system, `Today is ${new Date().toDateString()}.\n\nEmails needing attention:\n${lines || '(none)'}\n\nWaiting on others:\n${w || '(none)'}\n\nCalendar:\n${ev || '(none)'}`, 700);
  return out.split('\n').map((l) => l.replace(/^[•\-*]\s*/, '').trim()).filter(Boolean);
}
