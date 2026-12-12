// Quick login for Outlook on the web: reads the snapshot that content/outlook.js
// stores while an Outlook tab is open. Replies open Outlook's compose window.
import { get } from '../store.js';

export async function snapshots() {
  return Object.values((await get('owaSnap', {})) || {});
}

export async function listInbox(account) {
  const snap = ((await get('owaSnap', {})) || {})[account.sessionKey];
  if (!snap) throw Object.assign(new Error('Open Outlook on the web in a tab (and keep it open) to refresh this mailbox.'), { name: 'AuthError' });
  return snap.messages.map((m) => ({
    replyTo: null, labels: [], providerCategory: null, isSpam: false, messageId: '', references: '',
    authResults: '', unsubscribe: null, to: account.email,
    webLink: `https://${snap.host}/mail/inbox`, ...m,
  }));
}

export function composeUrl(account, { to, subject, body }) {
  const host = account.sessionHost || 'outlook.office.com';
  return `https://${host}/mail/deeplink/compose?` + new URLSearchParams({ to, subject, body });
}

export const signInUrls = {
  work: 'https://outlook.office.com/mail/',
  personal: 'https://outlook.live.com/mail/',
};
