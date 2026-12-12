// Quick login for Gmail: uses the Google accounts already signed in to this
// Chrome profile (mail.google.com/mail/u/N). No OAuth app needed.
// Reads the inbox's unread mail via Gmail's built-in Atom feed (read-only).

const FEED = (i) => `https://mail.google.com/mail/u/${i}/feed/atom`;

const decode = (s = '') => s
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/&#39;|&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)).replace(/&amp;/g, '&');
const tag = (xml, name) => { const m = xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`)); return m ? decode(m[1].trim()) : ''; };

async function fetchFeed(i) {
  const res = await fetch(FEED(i), { credentials: 'include', cache: 'no-store', signal: AbortSignal.timeout(10000) });
  if (!res.ok) return null;
  const text = await res.text();
  if (!text.includes('<feed')) return null; // redirected to a sign-in page
  return text;
}

// Finds every signed-in Google account (u/0, u/1, …).
export async function detectAccounts(max = 8) {
  const found = [];
  for (let i = 0; i < max; i++) {
    let xml;
    try { xml = await fetchFeed(i); } catch { break; }
    if (!xml) break;
    const email = (tag(xml, 'title').match(/[\w.+-]+@[\w.-]+/) || [])[0]?.toLowerCase();
    if (!email || found.some((f) => f.email === email)) break; // Google repeats the last account
    found.push({ index: i, email });
  }
  return found;
}

export async function listInbox(account) {
  const xml = await fetchFeed(account.sessionIndex);
  if (!xml) throw Object.assign(new Error(`Not signed in to ${account.email} in this browser. Open Gmail and sign in, then sync.`), { name: 'AuthError' });
  const email = (tag(xml, 'title').match(/[\w.+-]+@[\w.-]+/) || [])[0]?.toLowerCase();
  if (email && email !== account.email) throw Object.assign(new Error(`Google account order changed: re-run "Detect accounts".`), { name: 'AuthError' });
  return [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(([, e]) => {
    const link = decode((e.match(/<link[^>]*href="([^"]+)"/) || [])[1] || '');
    const id = (link.match(/message_id=([\w]+)/) || [])[1] || tag(e, 'id').split(':').pop();
    const author = tag(e, 'author');
    return {
      id,
      threadId: id,
      from: { name: tag(author, 'name') || tag(author, 'email'), email: tag(author, 'email').toLowerCase() },
      to: account.email,
      replyTo: null,
      subject: tag(e, 'title') || '(no subject)',
      snippet: tag(e, 'summary'),
      date: new Date(tag(e, 'issued') || tag(e, 'modified')).getTime(),
      unread: true,
      labels: [], providerCategory: null, isSpam: false, flagged: false,
      messageId: '', references: '', authResults: '', unsubscribe: null, hasAttachments: false,
      webLink: link || `https://mail.google.com/mail/u/${account.sessionIndex}/#inbox`,
    };
  });
}

export function composeUrl(account, { to, subject, body }) {
  const p = new URLSearchParams({ view: 'cm', fs: '1', to, su: subject, body });
  return `https://mail.google.com/mail/u/${account.sessionIndex}/?${p}`;
}

export const signInUrl = 'https://accounts.google.com/AddSession?continue=https%3A%2F%2Fmail.google.com%2Fmail%2F';
