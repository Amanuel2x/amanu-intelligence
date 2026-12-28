# Persistent fix agent

An always-on agent that turns a production error into a pull request while you sleep.

```
Sentry alert → Cloudflare Worker → Slack alert
                     └→ GitHub workflow → claude -p → PR for review → Slack reply
```

It never merges and never deploys. A human reviews every fix.

## What is here

| File | Role |
|---|---|
| `worker.js` | Verifies the Sentry signature, posts the alert to Slack, and starts the workflow. Once per issue, production only, under a daily cap. |
| `sentry-fix.yml` | The GitHub workflow. Copy it to `.github/workflows/` in the repo you want fixed. |
| `wrangler.toml` | Worker config. Fill in the three placeholders. |
| `worker.test.mjs` | Tests. Run `node --test` in this folder. |

## Why it is safe to leave on

- The Worker's GitHub token can start a workflow and nothing else. It cannot push code.
- The fix job runs Claude on a read-only checkout. Its only secret is the Anthropic key.
- A second job on a fresh machine opens the PR. It never runs code from the fix job.
- Error text from production travels as data in env vars, never inside a shell command.
- Each run has a dollar cap, and each day has a run cap.
- To switch it off, disable the workflow in GitHub. Alerts keep posting.

## Setup

1. Create the KV namespace and paste its id into `wrangler.toml`.

```bash
npx wrangler kv namespace create amanu-sentry-agent
```

2. Set `GH_REPO` and `SLACK_CHANNEL` in `wrangler.toml`, then deploy.

```bash
npx wrangler deploy
```

3. Add the three secrets. Each one is typed at a hidden prompt.

```bash
npx wrangler secret put SENTRY_CLIENT_SECRET
```

```bash
npx wrangler secret put SLACK_BOT_TOKEN
```

```bash
npx wrangler secret put GH_DISPATCH_TOKEN
```

4. In Sentry, create an internal integration with the webhook URL set to `https://<your-worker>/hook`. Use its client secret for step 3. Add it as an action on the alert rules you care about.
5. Copy `sentry-fix.yml` into `.github/workflows/` of the target repo. Add the `ANTHROPIC_API_KEY` and `SLACK_BOT_TOKEN` secrets and the `SLACK_CHANNEL` variable there.
6. The GitHub token for step 3 is fine-grained, scoped to that one repo, with Actions set to read and write.

## Tuning

| Setting | Where | Default |
|---|---|---|
| `MAX_RUNS_PER_DAY` | `wrangler.toml` | 5 |
| `AGENT_MODEL` | repo variable | `haiku` |
| `MAX_USD_PER_RUN` | repo variable | 2 |

The prompt inside `sentry-fix.yml` is generic. Edit it to name your test commands and the paths the agent must never touch.
