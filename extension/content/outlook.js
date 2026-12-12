// Quick login for Outlook on the web (work/school or Outlook.com).
// While an Outlook tab is open and signed in, this reads the visible message
// list and hands it to the control room. Read-only, best-effort: Outlook's page
// structure can change, so it relies on accessibility attributes where possible.
(() => {
  if (window.__icrOutlook) return;
  window.__icrOutlook = true;

  const TIME_RE = /^(\d{1,2}:\d{2}\s?(AM|PM)?|(Mon|Tue|Wed|Thu|Fri|Sat|Sun)\w*(\s\d{1,2}:\d{2}\s?(AM|PM)?)?|\d{1,2}[/.-]\d{1,2}([/.-]\d{2,4})?|(Mon|Tue|Wed|Thu|Fri|Sat|Sun)\s\d{1,2}[/.-]\d{1,2}|Yesterday|Today)$/i;

  function parseWhen(s) {
    if (!s) return Date.now();
    const now = new Date();
    let m = s.match(/^(\d{1,2}):(\d{2})\s?(AM|PM)?$/i);
    if (m) { let h = +m[1]; if (m[3]) h = (h % 12) + (/pm/i.test(m[3]) ? 12 : 0); const d = new Date(now); d.setHours(h, +m[2], 0, 0); return d.getTime(); }
    if (/yesterday/i.test(s)) return now.getTime() - 864e5;
    const days = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
    const di = days.indexOf(s.slice(0, 3).toLowerCase());
    if (di >= 0 && !/\d+[/.-]\d+/.test(s)) { const back = (now.getDay() - di + 7) % 7 || 7; return now.getTime() - back * 864e5; }
    const t = Date.parse(s); return isNaN(t) ? now.getTime() : t;
  }

  function accountInfo() {
    const emailEl = document.querySelector('[data-testid*="mectrl_currentAccount_secondary"], #mectrl_currentAccount_secondary');
    const email = emailEl?.textContent?.trim();
    const title = document.title.replace(/\s*[-–|]\s*Outlook.*$/i, '').replace(/^(Mail|Inbox)\s*[-–|]\s*/i, '').trim();
    const host = location.host.includes('live.com') ? 'outlook.live.com' : 'outlook.office.com';
    return { email: email && email.includes('@') ? email.toLowerCase() : null, name: title || 'Outlook', host };
  }

  function scrape() {
    if (!/\/mail\b/.test(location.pathname) && !/owa/.test(location.pathname)) return null;
    const items = [...document.querySelectorAll('[role="listbox"] [role="option"], [data-convid]')]
      .filter((el, i, arr) => arr.indexOf(el.closest('[role="option"]') || el) === i);
    if (!items.length) return null;
    const msgs = [];
    for (const el of items.slice(0, 120)) {
      const label = el.getAttribute('aria-label') || '';
      const lines = el.innerText.split('\n').map((l) => l.trim()).filter((l) => l && l.length > 1);
      if (lines.length < 2) continue;
      const emailSpan = el.querySelector('span[title*="@"]');
      const timeLine = lines.find((l) => TIME_RE.test(l));
      const rest = lines.filter((l) => l !== timeLine);
      const fromName = emailSpan?.textContent?.trim() || rest[0];
      const subject = rest.find((l) => l !== fromName) || '(no subject)';
      const snippet = rest.filter((l) => l !== fromName && l !== subject).sort((a, b) => b.length - a.length)[0] || '';
      const id = el.getAttribute('data-convid') || el.id || btoa(unescape(encodeURIComponent(fromName + subject))).slice(0, 40);
      msgs.push({
        id, threadId: id,
        from: { name: fromName, email: (emailSpan?.getAttribute('title') || '').toLowerCase() },
        subject, snippet,
        date: parseWhen(timeLine),
        unread: /^unread/i.test(label) || /\bunread\b/i.test(label.slice(0, 30)),
        flagged: /\bflagged\b/i.test(label),
        hasAttachments: /attachment/i.test(label),
      });
    }
    return msgs;
  }

  let timer, last = 0;
  function push() {
    if (timer) return;
    const wait = Math.max(1500, 20000 - (Date.now() - last));
    timer = setTimeout(async () => {
      timer = null; last = Date.now();
      const msgs = scrape();
      if (!msgs || !msgs.length) return;
      const info = accountInfo();
      const key = info.email || `${info.host}:${info.name}`;
      try {
        const all = (await chrome.storage.local.get('owaSnap')).owaSnap || {};
        const prev = all[key]?.messages || [];
        const byId = new Map(prev.map((m) => [m.id, m]));
        for (const m of msgs) byId.set(m.id, { ...byId.get(m.id), ...m });
        const merged = [...byId.values()].filter((m) => Date.now() - m.date < 30 * 864e5).slice(-400);
        all[key] = { ...info, key, at: Date.now(), messages: merged };
        await chrome.storage.local.set({ owaSnap: all });
      } catch (e) { /* extension reloaded; ignore */ }
    }, wait);
  }

  new MutationObserver(push).observe(document.documentElement, { childList: true, subtree: true });
  setInterval(push, 60000);
  push();
})();
