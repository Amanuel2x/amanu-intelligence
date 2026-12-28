/**
 * amanu-sentry-agent: Cloudflare Worker between sentry.io and the fix agent. Runbook: the README beside this file.
 *
 * Sentry alert rule → Internal Integration (any name) → POST /hook
 *   1. verify Sentry-Hook-Signature (HMAC-SHA256 of the raw body with the integration's client secret)
 *   2. post the alert in your Slack channel (your Slack bot)
 *   3. production only, once per Sentry issue, under the daily cap (KV): start .github/workflows/sentry-fix.yml,
 *      which runs `claude -p`, opens a PR and replies in the Slack thread.
 * The GitHub token here is fine-grained with Actions: write only: it can start the workflow, not push code.
 * Off switch: disable the workflow in GitHub (alerts still post; the dispatch fails and says so).
 *
 * Secrets (wrangler secret put): SENTRY_CLIENT_SECRET, SLACK_BOT_TOKEN, GH_DISPATCH_TOKEN. Vars: wrangler.toml.
 */

const enc = new TextEncoder();
const hexBytes = (h) => (/^[0-9a-f]{64}$/i.test(h) ? new Uint8Array(h.match(/../g).map((b) => parseInt(b, 16))) : null);

/** Constant-time check (crypto.subtle.verify), so the signature can't be guessed byte by byte. */
export async function verify(body, sig, secret) {
  const mac = hexBytes(sig || '');
  if (!secret || !mac) return false;
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  return crypto.subtle.verify('HMAC', key, mac, enc.encode(body));
}

/** Sentry `event_alert` webhook → what Slack and the agent need. null for anything else (installs, other resources). */
export function parse(payload) {
  const ev = payload?.data?.event;
  if (!ev || typeof ev !== 'object' || !ev.issue_id) return null;
  const lines = [];
  for (const ex of (ev.exception?.values ?? []).slice(-3)) {
    lines.push(`${ex.type ?? 'Error'}: ${ex.value ?? ''}`);
    for (const f of (ex.stacktrace?.frames ?? []).slice(-25)) {
      const where = f.filename ?? f.abs_path ?? f.module ?? '?';
      lines.push(`  at ${f.function ?? '?'} (${where}:${f.lineno ?? '?'})${f.in_app === false ? ' [lib]' : ''}`);
      if (f.context_line) lines.push(`      ${String(f.context_line).trim().slice(0, 200)}`);
    }
  }
  const tags = Object.fromEntries((ev.tags ?? []).filter((t) => Array.isArray(t) && t.length === 2));
  return {
    issue_id: String(ev.issue_id),
    title: String(ev.title ?? ev.message ?? 'Unknown error').slice(0, 300),
    culprit: String(ev.culprit ?? '').slice(0, 300),
    url: String(ev.web_url ?? ev.issue_url ?? ''),
    service: String(tags.service ?? tags.server_name ?? ''),
    environment: String(tags.environment ?? ev.environment ?? ''),
    rule: String(payload.data.triggered_rule ?? ''),
    stack: lines.join('\n').slice(0, 12000) || '(no stack trace in the event)',
  };
}

/**
 * Reserve a run for this issue. Returns why not, or null when reserved.
 * ponytail: KV is eventually consistent, so two alerts for one issue within a second could both pass; Sentry's
 * 1-hour action interval makes that rare and the cost is one extra PR. Durable Object if it ever matters.
 */
export async function claim(kv, issueId, today, cap) {
  if (await kv.get(`issue:${issueId}`)) return 'already handled';
  const runs = Number((await kv.get(`runs:${today}`)) ?? 0);
  if (runs >= cap) return `daily cap of ${cap} runs reached`;
  await kv.put(`runs:${today}`, String(runs + 1), { expirationTtl: 3 * 86400 });
  await kv.put(`issue:${issueId}`, new Date().toISOString(), { expirationTtl: 180 * 86400 });
  return null;
}

export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

async function slack(env, text, thread) {
  try {
    const r = await fetch('https://slack.com/api/chat.postMessage', {
      method: 'POST',
      headers: { 'content-type': 'application/json; charset=utf-8', authorization: `Bearer ${env.SLACK_BOT_TOKEN}` },
      body: JSON.stringify({ channel: env.SLACK_CHANNEL, text, unfurl_links: false, ...(thread ? { thread_ts: thread } : {}) }),
    });
    const j = await r.json();
    if (!j.ok) console.error(`slack: ${j.error}`);
    return j.ts ?? null;
  } catch (e) {
    console.error(`slack: ${e.message}`); // Slack down must not stop the run
    return null;
  }
}

async function dispatch(env, issue, ts) {
  const { rule: _rule, ...inputs } = issue;
  const r = await fetch(`https://api.github.com/repos/${env.GH_REPO}/actions/workflows/sentry-fix.yml/dispatches`, {
    method: 'POST',
    headers: { authorization: `Bearer ${env.GH_DISPATCH_TOKEN}`, accept: 'application/vnd.github+json', 'user-agent': 'amanu-sentry-agent' },
    body: JSON.stringify({ ref: 'main', inputs: { ...inputs, slack_ts: ts ?? '' } }),
  });
  return r.ok ? null : `GitHub said ${r.status}${r.status === 403 || r.status === 404 ? ' (workflow disabled, or the token lacks Actions: write)' : ''}`;
}

export async function handle(request, env) {
  const url = new URL(request.url);
  if (request.method === 'GET' && url.pathname === '/health') return new Response('ok');
  if (request.method !== 'POST' || url.pathname !== '/hook') return new Response('not found', { status: 404 });
  const body = await request.text();
  if (body.length > 1 << 20) return new Response('too big', { status: 413 });
  if (!(await verify(body, request.headers.get('sentry-hook-signature'), env.SENTRY_CLIENT_SECRET))) return new Response('bad signature', { status: 401 });
  let issue;
  try { issue = parse(JSON.parse(body)); } catch { return new Response('bad json', { status: 400 }); }
  if (!issue) return new Response(null, { status: 204 });

  const ts = await slack(env, `:rotating_light: *${esc(issue.title)}*\n${esc(issue.service)} · ${esc(issue.environment)} · ${esc(issue.culprit)}\n` +
    `${esc(issue.rule)} · <${issue.url}|Open in Sentry>`);
  if (issue.environment !== 'production') return new Response(null, { status: 202 }); // test/local errors: alert only, no agent
  const why = await claim(env.STATE, issue.issue_id, new Date().toISOString().slice(0, 10), Number(env.MAX_RUNS_PER_DAY ?? 5));
  if (why) {
    if (why !== 'already handled') await slack(env, `Agent skipped: ${why}.`, ts);
    return new Response(null, { status: 202 });
  }
  const failed = await dispatch(env, issue, ts);
  await slack(env, failed ? `Agent not started: ${esc(failed)}.` : 'Agent is on it.', ts);
  return new Response(null, { status: 202 });
}

export default { fetch: handle };
