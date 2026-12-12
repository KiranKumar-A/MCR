<p align="center">
  <img src="docs/assets/hero.png" alt="MCR – Mail Control Room" width="100%">
</p>

<p align="center">
  <b>Every inbox in one control room, sorted by what needs you.</b><br>
  A Chrome / Edge extension that pulls Gmail and Outlook into a single dashboard, strips out the clutter,<br>catches phishing, and drafts your replies with Claude.
</p>

<p align="center">
  <a href="#-try-it-in-60-seconds">Try it in 60 seconds</a> ·
  <a href="#-lives-beside-your-tabs">Side panel</a> ·
  <a href="#-how-mcr-removes-the-clutter">How it declutters</a> ·
  <a href="#-a-tour-of-the-control-room">Tour</a> ·
  <a href="#-connecting-your-mailboxes">Connect</a> ·
  <a href="#-privacy--security">Privacy</a>
</p>

<p align="center">
  <img alt="Manifest V3" src="https://img.shields.io/badge/Chrome-Manifest%20V3-4285F4?logo=googlechrome&logoColor=white">
  <img alt="Edge" src="https://img.shields.io/badge/Edge-supported-0078D7?logo=microsoftedge&logoColor=white">
  <img alt="Gmail" src="https://img.shields.io/badge/Gmail-supported-EA4335?logo=gmail&logoColor=white">
  <img alt="Outlook" src="https://img.shields.io/badge/Outlook%20%2F%20M365-supported-0A64D6">
  <img alt="Claude" src="https://img.shields.io/badge/AI-Claude-D97757">
  <img alt="No build step" src="https://img.shields.io/badge/build-none%2C%20vanilla%20JS-3ddc97">
  <img alt="License" src="https://img.shields.io/badge/license-MIT-blue">
</p>

---

## 😵 The problem: your inbox is not a to-do list

Most of us run two, three or four mailboxes: work, personal, side projects. Each one mixes **the five emails that actually need you** with newsletters, receipts, notifications, promotions, and now and then a phishing email dressed up as your IT helpdesk.

So the day goes like this: switch tabs, scan subjects, open things "just to check", and still miss the approval that was due yesterday.

**MCR flips the model.** Instead of showing you *mail*, it shows you *what the mail needs from you*.

<p align="center"><img src="docs/assets/story.png" alt="From inbox clutter to control" width="100%"></p>

---

## 🧩 Lives beside your tabs

Click the MCR icon and the control room docks as a **side panel widget** next to whatever you're working on. It holds the pressure gauge, the eight status tiles, your next meeting, and a **Do next** list where every card expands into quick actions: *Reply* (with an inline AI draft), *Done*, *Flag*, *Open in mail*, or *Full* to jump into the big dashboard at that exact email.

<table><tr>
<td width="68%"><img src="docs/assets/sidepanel-in-browser.png" alt="MCR side panel docked beside a web page"></td>
<td width="32%"><img src="docs/assets/sidepanel.gif" alt="Side panel widget: expand, AI reply, risk check"></td>
</tr></table>

Want the full screen instead? **Right-click the icon → Open full control room**, press <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>D</kbd>, or set *Settings → Toolbar icon opens → Full control room*. <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>M</kbd> toggles the panel.

---

## 🧹 How MCR removes the clutter

### 1 · Sort by *need*, not by date
Every email is classified on your device into a status: **Reply needed · Approve & act · Follow-up flags · To read · Waiting on others · New today · Done today**. Anything that needs no action (receipts, FYIs, notifications), often around half your mail, drops out of sight.

### 2 · Know exactly what to do next
**Do next** ranks the top three actions by urgency, age, due date and your VIPs, with *Reply / Open / Done* right on the card. The **inbox pressure** gauge (0 calm to 100 critical) and radar show the load at a glance, and an **AI daily brief** sums up the day in a few lines.

<p align="center"><img src="docs/assets/tour.gif" alt="Tour of the MCR dashboard" width="90%"></p>

### 3 · Let AI do the busywork
Open any email, add a one-line instruction ("yes, offer a 15-minute call") and Claude drafts the reply in your tone and signature. You always review before sending. **Summarize** turns long threads into bullets plus the one action you need to take. **AI triage** re-sorts and prioritises everything unread in one click.

<p align="center"><img src="docs/assets/ai-reply.gif" alt="AI-drafted reply" width="90%"></p>

### 4 · Catch the threats before you click
A built-in risk engine scores every email 0 to 100 and explains why in plain English: failed SPF/DKIM/DMARC checks, look-alike domains (`paypa1-support.com`), brand impersonation, reply-to redirects, gift-card and wire-transfer requests, risky attachments. High-risk mail is pulled out of your queues and flagged in red.

<p align="center"><img src="docs/assets/risk.gif" alt="Risk alerts" width="90%"></p>

### 5 · Unsubscribe in bulk, for good
The **Unsubscribe manager** groups every newsletter and promotion sender by volume. Select them, click once, and MCR uses the standard one-click unsubscribe (RFC 8058), an unsubscribe email, or the sender's page, and can archive everything they've already sent. In the demo, 36 emails become 26 in about three seconds.

<p align="center"><img src="docs/assets/declutter.gif" alt="Bulk unsubscribe" width="90%"></p>

---

## 🛰 A tour of the control room

| | |
|---|---|
| <img src="docs/assets/dashboard.png" alt="Dashboard"> **Dashboard**: status cards, Do next, inbox pressure, AI brief | <img src="docs/assets/board.png" alt="Board"> **Board + live feed**: kanban by status, next to a live mail feed |
| <img src="docs/assets/mail-by-status.png" alt="Mail by status"> **Mail by status**: triage lists and a reader with AI drafts | <img src="docs/assets/calendar.png" alt="Calendar"> **Calendar**: 7-day agenda, clash detection, meeting load |
| <img src="docs/assets/insights.png" alt="Insights"> **Insights**: mail flow, reply time, what fills your inbox | <img src="docs/assets/light.png" alt="Light theme"> **Light theme**, privacy blur for screen sharing, full screen |

**Also included:** a side panel widget beside any tab · world clocks for distributed teams · a live ticker of new mail, next meeting and replies owed · VIP senders and custom `keyword => Category` rules · desktop alerts for new high-risk mail · a toolbar badge with your reply count · keyboard shortcuts (`1–4`, `j/k`, `r`, `d`, `f`, `e`, `/`).

---

## 🚀 Try it in 60 seconds

1. **Download** this repo (green **Code** button → *Download ZIP*) and unzip it, or `git clone https://github.com/KiranKumar-A/MCR.git`
2. Open `chrome://extensions` (or `edge://extensions`) and switch on **Developer mode**
3. Click **Load unpacked** and select the **`extension`** folder
4. Click the MCR icon in the toolbar → the side panel opens → **Try demo data**
5. Hit **Open full control room ↗** (or right-click the icon) for the full dashboard

Demo mode uses realistic sample mail, works offline, and sends nothing. AI drafts and summaries are simulated until you add an API key.

---

## 🔌 Connecting your mailboxes

<p align="center"><img src="docs/assets/connect.png" alt="Connect dialog" width="80%"></p>

| | **Quick login** (no setup) | **Full access** (OAuth, ~10 min one-time) |
|---|---|---|
| How | Sign in on Google's / Microsoft's own page; MCR reads from that browser session | Your own Google OAuth client / Azure app registration |
| Gmail | ✅ every signed-in Google account, unread inbox | ✅ full inbox |
| Outlook | ✅ keep an Outlook-on-the-web tab open | ✅ via Microsoft Graph |
| Status board, categories, risk, AI drafts | ✅ | ✅ |
| Replying | Opens Gmail / Outlook compose with the draft filled in | Sends directly from MCR |
| Archive / trash / server-side flags | — (done in Gmail / Outlook) | ✅ |
| Full bodies · sent mail · calendar | Preview only · — · — | ✅ |

Step-by-step setup for both options, plus the Claude API key, is in **[docs/SETUP.md](docs/SETUP.md)**.

---

## 🔐 Privacy & security

- **No server, no account, no tracking.** MCR is a client-side extension. Mail is cached only in your browser (`chrome.storage.local`).
- **Your password never touches MCR.** Quick login uses the session you already have; Full access uses standard OAuth.
- **AI is opt-in.** Claude is called only with your own API key, and only with the emails you're acting on (or subject + preview for triage and the brief).
- **Tracking pixels blocked.** Remote images are off by default; email HTML renders in a script-free sandbox.
- **Risk scoring runs locally**, with no third-party lookups.
- **Work email:** check your organisation's policy on browser extensions that read company mail before connecting a work mailbox.

---

## 🏗 How it works

```mermaid
flowchart LR
  subgraph Sources
    G1[Gmail · Quick login<br/>signed-in session feed]
    O1[Outlook Web · Quick login<br/>content script]
    G2[Gmail API · Full access]
    O2[Microsoft Graph · Full access]
  end
  subgraph MCR["MCR extension (runs in your browser)"]
    E[Sync engine<br/>background service worker]
    C[Classifier<br/>categories + needs-reply]
    R[Risk engine<br/>SPF/DKIM/DMARC, look-alikes, fraud cues]
    S[Status model<br/>Do next · pressure · waiting-on]
    UI[Control room UI<br/>Side panel widget · Dashboard · Mail · Calendar · Insights]
  end
  AI[(Claude API<br/>your key, opt-in)]
  G1 & O1 & G2 & O2 --> E --> C --> R --> S --> UI
  UI <-->|drafts · summaries · triage · brief| AI
```

Plain JavaScript, Manifest V3, no build step and no dependencies. Read it, fork it, change it.

```
extension/
  manifest.json            MV3 manifest
  background.js            scheduled sync, badge, risk notifications
  dashboard.html|css|js    the full control room UI
  sidepanel.html|css|js    the compact side panel widget
  content/outlook.js       Outlook-on-the-web Quick login reader
  lib/engine.js            sync + actions for both connection modes, demo mode
  lib/status.js            status model, Do next, pressure score, daily brief rules
  lib/classify.js          categories + on-device phishing/fraud risk engine
  lib/ai.js                Claude drafts, summaries, triage, brief
  lib/providers/           gmail, outlook (OAuth) · gmail-session, outlook-session (Quick login)
docs/                      setup guide, README visuals and their sources
```

---

## 🗺 Roadmap

- [ ] Chrome Web Store / Edge Add-ons listing
- [ ] Snooze and "remind me if no reply"
- [ ] One-click "tidy up": archive everything FYI older than N days
- [ ] Shared mailboxes and delegated inboxes
- [ ] IMAP via a small local bridge (Yahoo, iCloud, Zoho)
- [ ] Local / self-hosted model option for AI features

Ideas and PRs are welcome. Open an issue.

## 📄 License

[MIT](LICENSE). Demo data is fictional; any resemblance to real people or companies is coincidental.
