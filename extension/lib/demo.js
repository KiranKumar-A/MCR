// Sample data so the control room can be explored before connecting real accounts.
export function demoAccounts() {
  return [
    { id: 'demo-work', mode: 'oauth', provider: 'outlook', email: 'kiran@northwind-energy.com', color: '#4cc2ff', status: 'ok', lastSync: Date.now(), demo: true },
    { id: 'demo-personal', mode: 'session', provider: 'gmail', email: 'kiran.personal@gmail.com', color: '#3ddc97', status: 'ok', lastSync: Date.now(), demo: true },
    { id: 'demo-side', mode: 'oauth', provider: 'gmail', email: 'kiran.builds@gmail.com', color: '#c792ea', status: 'ok', lastSync: Date.now(), demo: true },
  ];
}

const H = 3600e3;
const unsub = (d) => ({ http: `https://${d}/unsubscribe?u=demo`, mailto: `mailto:unsub@${d}`, oneClick: true });
const W = 'demo-work', P = 'demo-personal', S = 'demo-side';

// [account, name, email, subject, snippet, hoursAgo, unread, extra]
const RAW = [
  [W, 'Priya Raman', 'priya.raman@northwind-energy.com', 'Agentic AI pilot – can you review the scope before Monday?', 'Hi Kiran, I have attached the revised scope for the maintenance-planning agent pilot. Could you review sections 3 and 4 and confirm if we can commit to the 8-week timeline?', 26, true],
  [W, 'Joseph Mendes', 'joseph.mendes@northwind-energy.com', 'Using Copilot Studio with a shared mailbox', 'Hi AI Team, I am looking for some guidance on using Copilot Studio with a shared mailbox. Is this supported, and what licence do we need?', 23 * 24, false],
  [W, 'Karl Tiu', 'karl.tiu@versa-consulting.com', 'ChatGPT Enterprise – licence request follow-up', 'Hi AI Team, I am a UX/UI consultant currently working with Northwind. Has my licence request arrived? Could you let me know the status?', 9 * 24, false],
  [W, 'Luke Harmon', 'luke.harmon@northwind-energy.com', 'Prompt Coach access', 'Hi team, I have noticed that Prompt Coach is no longer available among my agents. Could you look into it?', 2 * 24, false, { flagged: true }],
  [W, 'Meera Shah', 'meera.shah@northwind-energy.com', 'Approval needed: GPU quota for Q1 retraining', 'Hi Kiran, the forecasting team needs 4 more A100s for Q1 retraining. Please approve by Friday so procurement can proceed.', 5, true],
  [W, 'Legal – Contracts', 'contracts@northwind-energy.com', 'Action required: sign the vendor NDA by Wednesday', 'The NDA with Contoso Partners is ready for your signature. Please sign by Wednesday 16 Dec to keep the SOW on schedule.', 30, true],
  [W, 'Daniel Okafor', 'daniel.okafor@northwind-energy.com', 'Invitation: GenAI Steering Committee @ Tue 10:00', 'You have been invited to GenAI Steering Committee. Agenda: platform roadmap, LLM cost review, governance. Please RSVP.', 3, true],
  [W, 'IT Service Desk', 'it-support@northwind-energy-helpdesk.com', 'URGENT: Your password will expire within 24 hours', 'Your mailbox password will expire within 24 hours. Verify your account immediately to avoid losing access to email. Click here to keep your current password.', 2, true, { replyTo: { name: 'Helpdesk', email: 'reset@mail-secure-portal.ru' }, authResults: 'spf=fail smtp.mailfrom=northwind-energy-helpdesk.com; dmarc=fail' }],
  [W, 'Lakshmi Hari', 'lakshmi.hari@northwind-energy.com', 'Move to the Standard Cowork tier', 'Kiran, we moved 40 users to the Standard Cowork tier last week. Flagging so we can check usage in January.', 6 * 24, false, { flagged: true }],
  [W, 'Verity Hughes', 'verity.hughes@northwind-energy.com', 'Cowork credits answered', 'Thanks for answering the Cowork credits question. Use the internal FAQ link going forward.', 2 * 24, false, { flagged: true }],
  [W, '365 Service Alert', 'm365-alerts@northwind-energy.com', 'Copilot service health: 13 incident notices in 30 days', 'Summary of Microsoft 365 Copilot service health incidents for the last 30 days, with root causes and resolutions.', 24, true, { sizeEstimate: 36000 }],
  [W, 'Paul Gerhardt', 'paul.gerhardt@northwind-energy.com', 'T2MD dashboard lock-down query resolved', 'The T2MD dashboard lock-down query has been resolved by the data platform team. Details below for your records.', 2 * 24, true, { sizeEstimate: 18000 }],
  [W, 'Alex Morgan', 'alex.morgan@contoso-partners.com', 'Proposal: Predictive maintenance SOW v2', 'Kiran, attached is v2 of the SOW reflecting your comments. Would you be able to share feedback by Thursday so we can lock the contract?', 20, true],
  [W, 'Azure DevOps', 'azuredevops@microsoft.com', 'Build succeeded: rag-pipeline #482', 'Build rag-pipeline #482 succeeded. 214 tests passed. Duration 6m 12s.', 6, false],
  [W, 'Gartner', 'events@gartner-mail.com', 'Your invitation: Gartner Data & AI Summit 2027', 'Join 3,000+ data and AI leaders. Early-bird pricing ends Friday – register now and save 25%.', 9, false, { unsubscribe: unsub('gartner-mail.com') }],
  [W, 'Microsoft 365', 'no-reply@microsoft.com', 'Your weekly Viva Insights digest', 'You spent 62% of your week in meetings. Here are 3 ways to protect focus time.', 4 * 24, false],
  [W, 'Olivia Thomas', 'olivia.thomas@northwind-energy.com', 'Re: AI query regarding T2MD and locking data', 'Thanks Kiran, that sorted it. Closing this one on my side.', 3 * 24, false],
  [P, 'PayPaI Security', 'service@paypa1-support.com', 'Account suspended – confirm your identity', 'We noticed unusual sign-in activity. Your account has been suspended. Confirm your identity within 24 hours to restore access.', 1.5, true, { authResults: 'spf=softfail; dkim=none' }],
  [P, 'HDFC Bank', 'alerts@hdfcbank.net', 'Rs. 48,500 debited from your account', 'Dear Customer, Rs. 48,500.00 has been debited from account **4417 towards EMI on 12-12-2026.', 4, true],
  [P, 'Amma', 'lakshmi.k@gmail.com', 'Sunday lunch?', 'Kiran, are you and the kids coming on Sunday? Let me know so I can plan the food.', 7, true],
  [P, 'IndiGo', 'reservations@goindigo.in', 'Your e-ticket: BLR → PER, PNR K7XQ2D', 'Your booking is confirmed. Flight 6E 1043 departs Bengaluru 23:55 on 18 Dec. Web check-in opens 48 hours before departure.', 11, false, { flagged: true }],
  [P, 'Myntra', 'offers@myntra.com', 'End of Reason Sale: 50-80% off starts NOW', 'Biggest sale of the season. Extra 10% off with coupon. Shop now before stocks run out!', 3, true, { unsubscribe: unsub('myntra.com'), providerCategory: 'CATEGORY_PROMOTIONS' }],
  [P, 'Swiggy', 'noreply@swiggy.in', 'Flat ₹150 off on your next 3 orders', 'Hungry? Use code FEAST150 and get flat ₹150 off. Limited time offer.', 8, true, { unsubscribe: unsub('swiggy.in'), providerCategory: 'CATEGORY_PROMOTIONS' }],
  [P, 'Myntra', 'offers@myntra.com', 'Your wishlist items are now on sale', 'Prices dropped on 4 items in your wishlist. Grab them before they are gone.', 30, false, { unsubscribe: unsub('myntra.com'), providerCategory: 'CATEGORY_PROMOTIONS' }],
  [P, 'Myntra', 'offers@myntra.com', 'Flash sale: 3 hours only', 'Flash sale on top brands. Shop now.', 5 * 24, false, { unsubscribe: unsub('myntra.com'), providerCategory: 'CATEGORY_PROMOTIONS' }],
  [P, 'LinkedIn', 'messages-noreply@linkedin.com', 'You appeared in 87 searches this week', 'See who is looking at your profile. Plus 12 new jobs that match your preferences.', 10, false, { unsubscribe: unsub('linkedin.com'), providerCategory: 'CATEGORY_SOCIAL' }],
  [P, 'Rahul (Society)', 'rahul.menon@yahoo.com', 'Urgent – maintenance payment via gift cards', 'Hi Kiran, this is Rahul from the association. Due to bank issues please pay the maintenance via Amazon gift cards and send codes to this email today.', 2.5, true],
  [P, 'Netflix', 'info@account.netflix.com', 'New on Netflix this week', 'New arrivals picked for you. Watch now.', 40, false, { unsubscribe: unsub('netflix.com') }],
  [S, 'The Batch – DeepLearning.AI', 'thebatch@deeplearning.ai', 'The Batch: agents that plan, new open models, eval tooling', 'This week: planning agents in production, a new 70B open model, and why evals are the new unit tests.', 12, true, { unsubscribe: unsub('deeplearning.ai'), sizeEstimate: 54000 }],
  [S, 'GitHub', 'noreply@github.com', '[inbox-control-room] Issue #12 opened: Outlook sync timeout', 'sanjay-dev opened an issue: Outlook sync times out for mailboxes with >10k messages.', 5.5, true],
  [S, 'Sanjay Iyer', 'sanjay.iyer@gmail.com', 'Quick question on your RAG talk', 'Loved your talk at the Bangalore AI meetup! Could you share the slides? Also, would you be open to a 20 min chat next week about chunking strategies?', 16, true],
  [S, 'Medium Daily Digest', 'noreply@medium.com', 'Top stories: "Why most AI agents fail in production"', 'Stories picked for you based on your reading history.', 14, true, { unsubscribe: unsub('medium.com'), providerCategory: 'CATEGORY_SOCIAL' }],
  [S, 'Docu Sign', 'dse@docusign-envelope.net', 'Please review & sign: Contract_Final.html', 'You have received a document to review and sign. Invoice attached. Please sign urgently to avoid delays.', 6.5, true, { attachments: ['Contract_Final.html'] }],
  [S, 'Substack', 'no-reply@substack.com', 'Import AI 412: scaling laws for agents', 'Jack Clark on new research. Read in app.', 50, false, { unsubscribe: unsub('substack.com') }],
  [S, 'AWS Billing', 'aws-billing@amazon.com', 'Your AWS invoice for November is available', 'Total amount due: $41.27. Payment will be charged to your card on file.', 8 * 24, false],
  [S, 'Hugging Face', 'website@huggingface.co', 'Your Space has been running for 30 days', 'Your Space rag-demo has been running for 30 days on CPU basic.', 11 * 24, false],
];

export function demoMessages() {
  const now = Date.now();
  const accts = demoAccounts();
  return RAW.map(([accountId, name, email, subject, snippet, hoursAgo, unread, extra = {}], i) => ({
    id: 'd' + i, uid: `${accountId}:d${i}`, accountId,
    provider: accts.find((a) => a.id === accountId).provider, mode: accts.find((a) => a.id === accountId).mode,
    threadId: 't' + i, from: { name, email }, to: accts.find((a) => a.id === accountId).email,
    replyTo: null, subject, snippet, date: now - hoursAgo * H, unread, labels: [], providerCategory: null, flagged: false,
    isSpam: false, messageId: `<demo${i}@example>`, references: '', authResults: 'spf=pass; dkim=pass; dmarc=pass',
    unsubscribe: null, hasAttachments: false, attachments: [], webLink: null, ...extra,
  }));
}

export function demoSent() {
  const now = Date.now();
  const rows = [
    [W, 'olivia.thomas@northwind-energy.com', 'Re: AI query regarding T2MD and locking data', 'Hi Olivia, the lock is applied at workspace level. Can you retry now?', 2.9 * 24, 't16'],
    [W, 'verity.hughes@northwind-energy.com', 'Re: Cowork credits answered', 'Thanks Verity, noted.', 1.8 * 24, 't9'],
    [W, 'paul.gerhardt@northwind-energy.com', 'Re: T2MD dashboard lock-down query resolved', 'Great, thanks Paul.', 1.9 * 24, 't11'],
    [W, 'rohan.das@northwind-energy.com', 'Eval results for the drilling copilot?', 'Hi Rohan, could you share the eval results for the drilling copilot before our review?', 5 * 24, 'w1'],
    [W, 'procurement@northwind-energy.com', 'PO status for Azure OpenAI reserved capacity', 'Can you confirm when the PO for reserved capacity will be raised?', 3 * 24, 'w2'],
    [S, 'mentor@ai-collective.org', 'Speaker slot in January?', 'Would you have a speaker slot in January for a talk on agent evals?', 6 * 24, 'w3'],
  ];
  const out = rows.map(([accountId, to, subject, snippet, hAgo, threadId], i) => ({ id: 's' + i, accountId, to, subject, snippet, date: now - hAgo * H, threadId }));
  // Background volume for insights.
  for (let d = 0; d < 14; d++) {
    const n = [3, 1, 0, 4, 6, 2, 5, 1, 0, 8, 2, 3, 1, 4][d];
    for (let k = 0; k < n; k++) out.push({ id: `sx${d}-${k}`, accountId: W, to: 'team@northwind-energy.com', subject: 'Update', snippet: 'Thanks, noted.', date: now - d * 864e5 - (k + 2) * H, threadId: `x${d}${k}` });
  }
  return out;
}

export function demoEvents() {
  const day = (offset, h, m = 0) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + offset); d.setHours(h, m); return d.getTime(); };
  const E = (o, sh, sm, eh, em, title, org, join = true) => ({ id: `e${o}${sh}${sm}`, accountId: W, title, start: day(o, sh, sm), end: day(o, eh, em), allDay: false, organizer: org, joinUrl: join ? 'https://teams.microsoft.com/l/meetup-join/demo' : null, location: '' });
  return [
    E(2, 6, 30, 8, 0, 'AI Bar – Drop Ins', true, false),
    E(2, 7, 30, 8, 0, 'Nexus Design – Fortnightly', true),
    E(2, 10, 30, 11, 0, 'Digital OS Weekly Check-in', true),
    E(2, 14, 0, 15, 0, 'GenAI Steering Committee', false),
    E(3, 6, 30, 8, 0, 'AI Bar – Drop Ins', true, false),
    E(3, 10, 30, 11, 0, 'AI Enablement – Fortnightly', true),
    E(3, 16, 0, 17, 30, 'Vendor review: Contoso Partners', false),
    E(4, 9, 0, 9, 30, 'Priya 1:1', true),
    E(5, 6, 30, 8, 0, 'AI Bar – Drop Ins', true, false),
    E(5, 13, 0, 14, 0, 'Copilot licensing sync', false),
    E(6, 20, 30, 21, 30, 'Perth team handover', false),
  ];
}

export function demoBody(msg) {
  const paras = msg.snippet.split(/(?<=[.!?])\s+/).map((s) => `<p>${s.replace(/</g, '&lt;')}</p>`).join('');
  return {
    html: `<div style="font-family:Segoe UI,Arial,sans-serif;font-size:14px;line-height:1.55;color:#222">
      ${/^(hi|dear)\b/i.test(msg.snippet) ? '' : '<p>Hi Kiran,</p>'}${paras}<p>Thanks,<br>${msg.from.name.replace(/</g, '&lt;')}</p>
      <p style="color:#888;font-size:12px;margin-top:24px">(Demo email: connect a real account to see your own mail.)</p></div>`,
    text: null,
    attachments: msg.attachments || [],
  };
}
