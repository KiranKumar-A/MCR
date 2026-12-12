// Local, private classification: categories, needs-reply and risk scoring.
// Everything here runs on-device with no network calls.

export const CATEGORIES = ['Priority', 'Work', 'Personal', 'Finance', 'Travel', 'Newsletters', 'Promotions', 'Social', 'Notifications'];

const FREEMAIL = ['gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'live.com', 'aol.com', 'icloud.com', 'proton.me', 'protonmail.com', 'gmx.com', 'yandex.com', 'rediffmail.com'];
const SOCIAL = ['linkedin.com', 'facebookmail.com', 'facebook.com', 'x.com', 'twitter.com', 'instagram.com', 'reddit.com', 'quora.com', 'medium.com', 'discord.com', 'pinterest.com', 'youtube.com'];
const BRANDS = {
  paypal: ['paypal.com'], microsoft: ['microsoft.com', 'office.com', 'live.com', 'outlook.com'],
  google: ['google.com', 'gmail.com', 'youtube.com'], apple: ['apple.com', 'icloud.com'],
  amazon: ['amazon.com', 'amazon.in', 'amazonses.com'], netflix: ['netflix.com'], dhl: ['dhl.com'],
  fedex: ['fedex.com'], docusign: ['docusign.net', 'docusign.com'], hdfc: ['hdfcbank.com', 'hdfcbank.net'],
  icici: ['icicibank.com'], sbi: ['sbi.co.in', 'onlinesbi.sbi'], linkedin: ['linkedin.com'], dropbox: ['dropbox.com'],
};
const URGENT = [
  /verify (your )?(account|identity)/i, /account (has been |will be )?(suspended|locked|disabled|closed)/i,
  /\burgent(ly)?\b/i, /immediate(ly)? action/i, /within 24 hours/i, /confirm your (password|details|identity)/i,
  /unusual (sign[- ]?in|activity)/i, /gift ?cards?/i, /wire transfer/i, /update (your )?payment/i,
  /password (will )?expire/i, /\bkyc\b/i, /claim your (prize|reward|refund)/i, /invoice (is )?(overdue|attached)/i,
  /bank details (have )?changed/i, /crypto|bitcoin|usdt/i,
];
const RISKY_ATTACH = /\.(exe|scr|js|vbs|bat|cmd|iso|img|html?|zip|rar|7z|docm|xlsm|lnk)$/i;

const domainOf = (email = '') => email.split('@')[1] || '';
const rootDomain = (d = '') => d.split('.').slice(-2).join('.');

function lookalike(domain) {
  const norm = domain.replace(/0/g, 'o').replace(/1/g, 'l').replace(/rn/g, 'm').replace(/vv/g, 'w');
  for (const [brand, legit] of Object.entries(BRANDS)) {
    if (legit.some((l) => domain.endsWith(l))) continue;
    if (norm.includes(brand) && !domain.includes(brand)) return brand;           // paypa1.com
    if (domain.includes(brand + '-') || domain.includes('-' + brand)) return brand; // paypal-secure.net
  }
  return null;
}

export function scoreRisk(m) {
  const reasons = [];
  let score = 0;
  const add = (pts, why) => { score += pts; reasons.push(why); };
  const fromDomain = domainOf(m.from.email);
  const text = `${m.subject} ${m.snippet}`;

  if (m.isSpam) add(40, 'Provider flagged as spam');
  const ar = (m.authResults || '').toLowerCase();
  if (/dmarc=fail/.test(ar)) add(35, 'DMARC check failed (sender may be spoofed)');
  else if (/spf=fail|dkim=fail/.test(ar)) add(25, 'SPF/DKIM authentication failed');
  else if (/spf=softfail/.test(ar)) add(10, 'SPF soft-fail');

  if (m.replyTo && rootDomain(domainOf(m.replyTo.email)) !== rootDomain(fromDomain))
    add(15, `Replies go to a different domain (${domainOf(m.replyTo.email)})`);

  const la = lookalike(fromDomain);
  if (la) add(30, `Look-alike domain impersonating "${la}"`);

  const nameLower = (m.from.name || '').toLowerCase();
  for (const [brand, legit] of Object.entries(BRANDS)) {
    if (nameLower.includes(brand) && !legit.some((l) => fromDomain.endsWith(l)) && !la) {
      add(25, `Display name says "${brand}" but sender is ${fromDomain}`); break;
    }
  }
  if (/@/.test(m.from.name) && m.from.name.toLowerCase() !== m.from.email) add(15, 'Display name contains a different email address');

  const hits = URGENT.filter((r) => r.test(text));
  if (hits.length) add(Math.min(30, hits.length * 12), 'Urgent / credential-seeking language');
  if (/gift ?cards?|wire transfer|send (me )?(the )?codes|bank details (have )?changed|pay (via|through|using) (crypto|gift)/i.test(text))
    add(25, 'Asks for gift cards, wire transfer or payment-detail changes (classic fraud pattern)');
  if (FREEMAIL.includes(fromDomain) && /invoice|payment|bank|transfer|payroll|salary/i.test(text))
    add(10, 'Financial request from a free email account');
  if ((m.attachments || []).some((a) => RISKY_ATTACH.test(a))) add(20, 'Risky attachment type');

  score = Math.min(100, score);
  return { score, level: score >= 60 ? 'high' : score >= 30 ? 'medium' : 'low', reasons };
}

function parseList(s = '') {
  return s.split(/[\n,;]+/).map((x) => x.trim().toLowerCase()).filter(Boolean);
}

export function parseRules(s = '') {
  return s.split('\n').map((l) => l.split('=>').map((x) => x.trim())).filter((p) => p.length === 2 && p[0] && p[1])
    .map(([kw, cat]) => ({ kw: kw.toLowerCase(), cat }));
}

export function categorize(m, account, settings) {
  const fromDomain = domainOf(m.from.email);
  const text = `${m.subject} ${m.snippet}`.toLowerCase();
  const vips = parseList(settings.vipSenders);
  if (vips.some((v) => m.from.email === v || fromDomain === v || fromDomain.endsWith('.' + v))) return 'Priority';
  for (const r of parseRules(settings.customRules)) {
    if (text.includes(r.kw) || m.from.email.includes(r.kw)) return r.cat;
  }
  if (SOCIAL.some((d) => fromDomain.endsWith(d)) || m.providerCategory === 'CATEGORY_SOCIAL') return 'Social';
  if (/invoice|receipt|payment|statement|transaction|debited|credited|refund|bill (is )?due|emi|tax|salary|payslip/.test(text)) return 'Finance';
  if (/flight|itinerary|booking|pnr|boarding|hotel|check-in|reservation|e-ticket/.test(text)) return 'Travel';
  if (m.providerCategory === 'CATEGORY_PROMOTIONS' || /% off|\bsale\b|deal|offer|coupon|discount|limited time|shop now/.test(text)) return 'Promotions';
  if (m.unsubscribe) return 'Newsletters';
  if (/no-?reply|notifications?@|alerts?@|mailer-daemon|donotreply/.test(m.from.email) || m.providerCategory === 'CATEGORY_UPDATES') return 'Notifications';
  const accDomain = domainOf(account.email);
  if (!FREEMAIL.includes(accDomain) && rootDomain(fromDomain) === rootDomain(accDomain)) return 'Work';
  if (/meeting|invitation:|agenda|review|deadline|proposal|project|contract|rfp|sow/.test(text)) return 'Work';
  return 'Personal';
}

export function needsReply(m, category) {
  if (['Newsletters', 'Promotions', 'Social', 'Notifications'].includes(category)) return false;
  if (/no-?reply|donotreply|notifications?@/.test(m.from.email)) return false;
  if (m.risk?.level === 'high') return false;
  const text = `${m.subject} ${m.snippet}`;
  return category === 'Priority' || /\?|please (let me know|confirm|review|advise|share|send)|can you|could you|would you|let me know|your thoughts|awaiting your|rsvp|kindly/i.test(text);
}

export function enrich(m, account, settings) {
  const risk = scoreRisk(m);
  const withRisk = { ...m, risk };
  const category = m.aiCategory || categorize(withRisk, account, settings);
  return { ...withRisk, category, needsReply: m.aiNeedsReply ?? needsReply(withRisk, category) };
}
