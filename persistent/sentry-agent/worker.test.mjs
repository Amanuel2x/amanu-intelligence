// node --test persistent/sentry-agent/worker.test.mjs — the relay's guards: signature, parsing, production only, one run per issue, daily cap.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { handle, parse } from './worker.js';

const kv = () => { const m = new Map(); return { get: async (k) => m.get(k) ?? null, put: async (k, v) => void m.set(k, v) }; };
const env = () => ({ SENTRY_CLIENT_SECRET: 's3', SLACK_BOT_TOKEN: 'x', SLACK_CHANNEL: 'C1', GH_DISPATCH_TOKEN: 'g', GH_REPO: 'o/r', MAX_RUNS_PER_DAY: '2', STATE: kv() });

const event = (id, environment = 'production') => JSON.stringify({ action: 'triggered', data: { triggered_rule: 'New issue', event: {
  issue_id: id, title: 'TypeError: x is undefined <b>', culprit: 'GET /team', web_url: 'https://local-boost-networking.sentry.io/issues/1/',
  tags: [['service', 'portal'], ['environment', environment]],
  exception: { values: [{ type: 'TypeError', value: 'x is undefined', stacktrace: { frames: [
    { function: 'load', filename: 'src/lib/team.ts', lineno: 42, context_line: '  return x.name;', in_app: true }] } }] },
} } });
const req = (body, sig = createHmac('sha256', 's3').update(body).digest('hex')) =>
  new Request('https://w.example/hook', { method: 'POST', body, headers: { 'sentry-hook-signature': sig } });

let calls;
globalThis.fetch = async (url, init) => {
  calls.push({ url: String(url), body: JSON.parse(init.body) });
  return String(url).includes('slack') ? Response.json({ ok: true, ts: '111.1' }) : new Response(null, { status: 204 });
};
const slackTexts = () => calls.filter((c) => c.url.includes('slack')).map((c) => c.body.text);
const dispatches = () => calls.filter((c) => c.url.includes('api.github.com'));

test('parse keeps the issue, service and the in-app stack', () => {
  const i = parse(JSON.parse(event('1')));
  assert.equal(i.service, 'portal');
  assert.match(i.stack, /src\/lib\/team\.ts:42/);
  assert.match(i.stack, /return x\.name/);
  assert.equal(parse({ data: {} }), null);
});

test('unsigned or wrongly signed webhooks are dropped before anything posts', async () => {
  calls = [];
  const e = env();
  assert.equal((await handle(req(event('1'), 'nope'), e)).status, 401);
  assert.equal((await handle(req(event('1'), 'a'.repeat(64)), e)).status, 401);
  assert.equal(calls.length, 0);
});

test('one run per issue, a daily cap, production only, escaped Slack text', async () => {
  calls = [];
  const e = env();
  assert.equal((await handle(req(event('1')), e)).status, 202);
  assert.equal(dispatches().length, 1);
  const d = dispatches()[0];
  assert.equal(d.body.inputs.issue_id, '1');
  assert.equal(d.body.inputs.slack_ts, '111.1');
  assert.match(slackTexts()[0], /&lt;b&gt;/);

  await handle(req(event('1')), e); // same issue again
  assert.equal(dispatches().length, 1);

  await handle(req(event('2')), e);
  await handle(req(event('3')), e); // third issue today, cap is 2
  assert.equal(dispatches().length, 2);
  assert.match(slackTexts().at(-1), /daily cap of 2/);

  const before = slackTexts().length;
  await handle(req(event('4', 'setup-check')), e); // not production: alert posts, no agent
  assert.equal(dispatches().length, 2);
  assert.equal(slackTexts().length, before + 1);
});

test('a failed dispatch says so in the thread', async () => {
  calls = [];
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init) => (String(url).includes('api.github.com') ? new Response(null, { status: 404 }) : real(url, init));
  await handle(req(event('9')), env());
  globalThis.fetch = real;
  assert.match(slackTexts().at(-1), /Agent not started: GitHub said 404/);
});
