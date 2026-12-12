export class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export async function api(url, token, opts = {}) {
  const headers = { Authorization: 'Bearer ' + token, ...(opts.headers || {}) };
  let body = opts.body;
  if (body && typeof body === 'object') { body = JSON.stringify(body); headers['Content-Type'] = 'application/json'; }
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(url, { method: opts.method || 'GET', headers, body });
    if (res.status === 429 || res.status === 503) {
      const wait = Number(res.headers.get('Retry-After') || 2) * 1000;
      await new Promise((r) => setTimeout(r, wait));
      continue;
    }
    if (!res.ok) {
      let msg = res.statusText;
      try { const j = await res.json(); msg = j.error?.message || j.error_description || JSON.stringify(j.error || j); } catch {}
      throw new ApiError(res.status, `${res.status}: ${msg}`);
    }
    if (res.status === 204 || res.status === 202) return null;
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  }
  throw new ApiError(429, 'Rate limited, try again shortly.');
}

// Run async fn over items with limited concurrency.
export async function pool(items, limit, fn) {
  const out = new Array(items.length);
  let i = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) { const idx = i++; out[idx] = await fn(items[idx], idx); }
  });
  await Promise.all(workers);
  return out;
}

export function parseAddress(raw = '') {
  const m = raw.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  if (m) return { name: m[1].trim() || m[2].trim(), email: m[2].trim().toLowerCase() };
  const e = raw.trim().toLowerCase();
  return { name: e, email: e };
}

export function parseListUnsubscribe(header = '', postHeader = '') {
  if (!header) return null;
  const parts = [...header.matchAll(/<([^>]+)>/g)].map((m) => m[1].trim());
  const http = parts.find((p) => /^https:\/\//i.test(p)) || null;
  const mailto = parts.find((p) => /^mailto:/i.test(p)) || null;
  if (!http && !mailto) return null;
  return { http, mailto, oneClick: /List-Unsubscribe=One-Click/i.test(postHeader) && !!http };
}

export function b64urlEncodeUtf8(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function b64urlDecodeUtf8(data = '') {
  const bin = atob(data.replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function b64Utf8(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin);
}
