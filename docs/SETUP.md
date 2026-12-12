# MCR setup guide

## Install

1. Unzip somewhere permanent. Go to `chrome://extensions` (or `edge://extensions`), turn on **Developer mode**, click **Load unpacked**, and select the `extension` folder.
2. Click the toolbar icon. Click **Try demo data** to explore, or **Connect**.

## Connecting: two ways

### Quick login (no setup)
Sign in on Google's or Microsoft's own page as usual; the control room reads from that browser session. The extension never sees your password.

- **Gmail**: Connect → *Sign in / add account* (add as many Google accounts as you like), then *Detect my Gmail accounts*. It reads each account's **unread** inbox mail from Gmail's built-in feed.
- **Outlook**: Connect → *Work / school* or *Outlook.com*. Sign in and **keep that Outlook tab open** (pin it). The extension reads the visible inbox list every ~20 s and adds the mailbox automatically.

What Quick login can do: status board, categories, risk scoring, AI drafts/summaries/brief, Done and local flags. **Reply** opens Gmail / Outlook's compose window with your draft filled in, ready to send there.
What it can't do: send or archive in place, full email bodies (it shows the preview; *Open* reads the full mail), sent mail ("Waiting on others"), calendar, unsubscribe-by-email. Outlook Quick login reads Outlook's page, so a big Outlook redesign could break it until it's updated.

> **Company mailboxes:** check your organisation's policy on browser extensions that read work email before connecting one.

### Full access (OAuth, optional, ~10 min one-time)
Adds send/archive/trash in place, flags synced to the server, full bodies, sent mail, calendar and unsubscribe-by-email. Copy the **Redirect URI** from Settings first.

**Google:** console.cloud.google.com → new project → enable **Gmail API** and **Google Calendar API** → OAuth consent screen (External, add your addresses as Test users; scopes `gmail.modify`, `gmail.send`, `calendar.readonly`) → Credentials → OAuth client ID → **Web application** → add the redirect URI → paste the Client ID into Settings → Connect → Gmail Full access.

**Microsoft:** entra.microsoft.com → App registrations → New (any org directory + personal accounts) → Redirect URI platform **Web** = the redirect URI → Authentication: tick **Access tokens** (implicit) → API permissions (Delegated): `User.Read`, `Mail.ReadWrite`, `Mail.Send`, `Calendars.Read` → paste the Application ID into Settings → Connect → Outlook Full access. Company tenants usually need an admin to grant consent.

## AI
Settings → Anthropic API key (console.anthropic.com). Default model `claude-sonnet-5-5`; `claude-haiku-5-5` is faster and cheaper. Claude powers reply drafts (tone + your instructions), summaries, AI triage (toolbar ✦) and the daily brief. Only the emails involved are sent to the API; the key stays in this browser profile.

## Side panel vs full view
Clicking the toolbar icon opens the **side panel widget**. Right-click the icon → *Open full control room* (or <kbd>Alt+Shift+D</kbd>) for the dashboard. Change the default in Settings → *Toolbar icon opens*. Side panels need Chrome 114+ or a recent Edge.

## Shortcuts
`Alt+Shift+M` toolbar action (side panel) · `Alt+Shift+D` full control room · `1`–`4` tabs · `/` search · `j`/`k` next/prev · `r` reply · `d` done · `f` flag · `e` archive · `#` trash · `Esc` close

## Files (inside `extension/`)
```
manifest.json               MV3 manifest
background.js               scheduled sync, badge, risk notifications, Outlook Quick-login refresh
dashboard.html/.css/.js     the full control room UI
sidepanel.html/.css/.js     the side panel widget
content/outlook.js          Quick login reader for Outlook on the web
lib/providers/gmail-session.js    Quick login for Gmail (signed-in session feed + compose links)
lib/providers/outlook-session.js  Quick login for Outlook (snapshot + compose deeplinks)
lib/providers/gmail.js, outlook.js  Full access via Gmail API / Microsoft Graph (+ sent, calendar, flags)
lib/status.js               status model, Do next, pressure score, waiting-on-others, rule brief
lib/classify.js             categories + phishing/fraud risk engine (on-device)
lib/ai.js                   Claude drafts, summaries, triage, daily brief
lib/engine.js               sync + actions for both connection modes, demo mode
lib/auth.js, store.js, http.js, demo.js
```

## Notes
- To keep the extension ID (and redirect URI) stable when moving the folder, pack it once and copy the public key into `"key"` in manifest.json.
- Risk scoring is a heuristic aid, not a guarantee. Verify unexpected payment or credential requests out of band.
