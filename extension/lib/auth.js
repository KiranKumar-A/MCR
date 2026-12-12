// OAuth via chrome.identity.launchWebAuthFlow (implicit token flow).
// Works for multiple Google and Microsoft accounts side by side.
import { getAccounts, saveAccounts } from './store.js';

const hasIdentity = typeof chrome !== 'undefined' && chrome.identity && chrome.identity.launchWebAuthFlow;

export const SCOPES = {
  gmail: [
    'https://www.googleapis.com/auth/gmail.modify',
    'https://www.googleapis.com/auth/gmail.send',
    'https://www.googleapis.com/auth/calendar.readonly',
    'email',
  ],
  outlook: [
    'openid', 'profile', 'email',
    'https://graph.microsoft.com/User.Read',
    'https://graph.microsoft.com/Mail.ReadWrite',
    'https://graph.microsoft.com/Mail.Send',
    'https://graph.microsoft.com/Calendars.Read',
  ],
};

export class AuthError extends Error {}

export function redirectUrl() {
  return hasIdentity ? chrome.identity.getRedirectURL() : 'https://<your-extension-id>.chromiumapp.org/';
}

function buildUrl(provider, clientId, { loginHint, silent }) {
  const state = crypto.randomUUID();
  const p = new URLSearchParams({
    client_id: clientId,
    response_type: 'token',
    redirect_uri: redirectUrl(),
    scope: SCOPES[provider].join(' '),
    state,
  });
  if (loginHint) p.set('login_hint', loginHint);
  p.set('prompt', silent ? 'none' : 'select_account');
  if (provider === 'gmail') {
    p.set('include_granted_scopes', 'true');
    return { url: 'https://accounts.google.com/o/oauth2/v2/auth?' + p, state };
  }
  p.set('response_mode', 'fragment');
  return { url: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize?' + p, state };
}

export async function authorize(provider, clientId, { loginHint, interactive = true } = {}) {
  if (!hasIdentity) throw new AuthError('chrome.identity is only available inside the installed extension.');
  if (!clientId) throw new AuthError(`Add your ${provider === 'gmail' ? 'Google' : 'Microsoft'} OAuth client ID in Settings first.`);
  const { url, state } = buildUrl(provider, clientId, { loginHint, silent: !interactive });
  let responseUrl;
  try {
    responseUrl = await chrome.identity.launchWebAuthFlow({ url, interactive });
  } catch (e) {
    throw new AuthError(e.message || 'Sign-in was cancelled.');
  }
  const hash = new URLSearchParams(new URL(responseUrl).hash.slice(1));
  if (hash.get('error')) throw new AuthError(hash.get('error_description') || hash.get('error'));
  if (hash.get('state') !== state) throw new AuthError('OAuth state mismatch.');
  const token = hash.get('access_token');
  if (!token) throw new AuthError('No access token returned.');
  return { token, expiresAt: Date.now() + (Number(hash.get('expires_in') || 3600) - 60) * 1000 };
}

// Returns a valid token for the account, refreshing silently when possible.
export async function getToken(account, settings, { interactive = false } = {}) {
  if (account.token && account.expiresAt > Date.now()) return account.token;
  const clientId = account.provider === 'gmail' ? settings.googleClientId : settings.msClientId;
  let res;
  try {
    res = await authorize(account.provider, clientId, { loginHint: account.email, interactive: false });
  } catch (e) {
    if (!interactive) throw new AuthError(`Sign-in expired for ${account.email}. Click the account to reconnect.`);
    res = await authorize(account.provider, clientId, { loginHint: account.email, interactive: true });
  }
  account.token = res.token;
  account.expiresAt = res.expiresAt;
  const all = await getAccounts();
  const i = all.findIndex((a) => a.id === account.id);
  if (i >= 0) { all[i] = { ...all[i], token: res.token, expiresAt: res.expiresAt }; await saveAccounts(all); }
  return res.token;
}
