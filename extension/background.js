import { syncAll, syncOutlookSessions } from './lib/engine.js';
import { getSettings, getMessages } from './lib/store.js';
import { annotate } from './lib/status.js';

const DASHBOARD = chrome.runtime.getURL('dashboard.html');

async function openDashboard() {
  const [tab] = await chrome.tabs.query({ url: DASHBOARD + '*' });
  if (tab) { await chrome.tabs.update(tab.id, { active: true }); await chrome.windows.update(tab.windowId, { focused: true }); }
  else chrome.tabs.create({ url: DASHBOARD });
}

// Toolbar icon: side panel widget by default, or the full dashboard (Settings → Toolbar icon opens).
async function applyIconBehavior() {
  const s = await getSettings();
  await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: s.iconOpens !== 'full' }).catch(() => {});
}
chrome.action.onClicked.addListener(openDashboard); // fires only when the side panel isn't bound to the icon

function setupMenus() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: 'mcr-full', title: 'Open full control room', contexts: ['action'] });
    chrome.contextMenus.create({ id: 'mcr-panel', title: 'Open side panel widget', contexts: ['action'] });
  });
}
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === 'mcr-full') openDashboard();
  if (info.menuItemId === 'mcr-panel' && tab?.windowId) chrome.sidePanel.open({ windowId: tab.windowId });
});
chrome.commands.onCommand.addListener((cmd) => { if (cmd === 'open-dashboard') openDashboard(); });

async function schedule() {
  const s = await getSettings();
  await chrome.alarms.clear('sync');
  chrome.alarms.create('sync', { periodInMinutes: Math.max(5, Number(s.syncMinutes) || 10) });
}

chrome.runtime.onInstalled.addListener(() => { schedule(); updateBadge(); applyIconBehavior(); setupMenus(); });
chrome.runtime.onStartup.addListener(() => { schedule(); updateBadge(); applyIconBehavior(); });

let owaTimer;
chrome.storage.onChanged.addListener((changes) => {
  if (changes.settings) { schedule(); applyIconBehavior(); }
  if (changes.messages) updateBadge();
  if (changes.owaSnap) { clearTimeout(owaTimer); owaTimer = setTimeout(() => syncOutlookSessions().catch(() => {}), 2000); }
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== 'sync') return;
  try {
    const { newHighRisk } = await syncAll({ interactive: false });
    const s = await getSettings();
    if (s.notifyHighRisk && newHighRisk.length) {
      chrome.notifications.create('risk-' + Date.now(), {
        type: 'basic', iconUrl: 'icons/icon128.png', priority: 2,
        title: `${newHighRisk.length} high-risk email${newHighRisk.length > 1 ? 's' : ''} detected`,
        message: newHighRisk.slice(0, 3).map((m) => `${m.from.name}: ${m.subject}`).join('\n'),
      });
    }
  } catch (e) { console.warn('Background sync failed', e); }
});

chrome.notifications.onClicked.addListener(() => chrome.tabs.create({ url: DASHBOARD + '#status:risk' }));

async function updateBadge() {
  const msgs = annotate(await getMessages());
  const risky = msgs.filter((m) => m.risk?.level === 'high').length;
  const reply = msgs.filter((m) => m.status === 'reply').length;
  const n = risky || reply;
  await chrome.action.setBadgeText({ text: n ? String(n > 99 ? '99+' : n) : '' });
  await chrome.action.setBadgeBackgroundColor({ color: risky ? '#e5484d' : '#2f81f7' });
}
