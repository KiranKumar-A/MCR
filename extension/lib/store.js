// Thin storage wrapper: chrome.storage.local inside the extension,
// localStorage when the dashboard is previewed outside Chrome.
const hasChrome = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;

export const DEFAULT_SETTINGS = {
  googleClientId: '',
  msClientId: '',
  anthropicKey: '',
  model: 'claude-sonnet-5-5',
  yourName: '',
  signature: '',
  syncMinutes: 10,
  maxPerAccount: 75,
  lookbackDays: 14,
  vipSenders: '',          // comma / newline separated emails or domains
  customRules: '',         // lines: keyword => Category
  loadRemoteImages: false,
  notifyHighRisk: true,
  demoMode: false,
  clocks: 'Bengaluru=Asia/Kolkata, Perth=Australia/Perth',
  theme: 'dark',
  iconOpens: 'panel',   // 'panel' (side panel widget) or 'full' (dashboard tab)
};

export async function get(key, fallback) {
  if (hasChrome) {
    const out = await chrome.storage.local.get(key);
    return out[key] === undefined ? fallback : out[key];
  }
  const raw = localStorage.getItem('icr:' + key);
  return raw === null ? fallback : JSON.parse(raw);
}

export async function set(obj) {
  if (hasChrome) return chrome.storage.local.set(obj);
  for (const [k, v] of Object.entries(obj)) localStorage.setItem('icr:' + k, JSON.stringify(v));
}

export async function getSettings() {
  return { ...DEFAULT_SETTINGS, ...(await get('settings', {})) };
}

export async function saveSettings(patch) {
  const s = await getSettings();
  const next = { ...s, ...patch };
  await set({ settings: next });
  return next;
}

export const getAccounts = () => get('accounts', []);
export const saveAccounts = (accounts) => set({ accounts });
export const getMessages = () => get('messages', []);
export const saveMessages = (messages) => set({ messages });
export const getSent = () => get('sent', []);
export const getEvents = () => get('events', []);

export function onChange(cb) {
  if (hasChrome) chrome.storage.onChanged.addListener((changes, area) => area === 'local' && cb(changes));
}
