# Third-party notices

The skills listed below are unmodified copies of their sources except frontmatter changes (`disable-model-invocation: true` is added to most, so they load on demand and are not listed each session) and frontmatter normalisation: `name`
set to the folder name, and `allowed-tools` removed (`inherit-legacy-style`, `videodb`) so that no
bundled skill pre-approves tools. `session-cleanup` also had one line naming private projects removed.
The ECC commands `plan` and `code-review` were moved to `skills/<name>/SKILL.md` with a `name` field added.

| Source | Skills | Version copied | License | URL |
|---|---|---|---|---|
| ECC | 282 | 2.2.1 | MIT, except those under Upstream credits | https://github.com/affaan-m/ECC |
| ponytail | 6 | 4.8.3 | MIT | https://github.com/DietrichGebert/ponytail |
| This project's author | 2 | local copy | MIT (this project's license) | this repository |

The `resume`, `compress` and `preserve` skills are this project's own, adapted and modified from CPR (https://github.com/EliaAlberti/cpr-compress-preserve-resume, MIT).

`hooks/vendor/gateguard.ts` is copied from ECC's GateGuard hook, which credits https://github.com/zunoworks/gateguard. The rules in `hooks/guard.ts` are this project's own.

## Upstream credits inside ECC

These ECC skills name an earlier source. ECC distributes them; the credit is kept here.

| Skill | Upstream | License |
|---|---|---|
| code-review (PR mode) | https://github.com/Wirasm/PRPs-agentic-eng | MIT |
| react-performance | Vercel `react-best-practices`, https://github.com/vercel-labs/agent-skills | MIT |
| postgres-patterns | Supabase Agent Skills | MIT |
| make-interfaces-feel-better | https://github.com/jakubkrehel/make-interfaces-feel-better | MIT |
| blueprint | inspired by https://github.com/antbotlab/blueprint | MIT |
| token-budget-advisor | https://github.com/Xabilimon1/Token-Budget-Advisor-Claude-Code- | MIT |
| ck | https://github.com/sreedhargs89/context-keeper | MIT |
| recsys-pipeline-architect | https://github.com/mturac/recsys-pipeline-architect | MIT (as stated in the skill) |
| flox-environments | https://github.com/flox/flox-agentic, Copyright (c) 2025 Flox Inc | Apache-2.0 |
| carrier-relationship-management, customs-trade-compliance, energy-procurement, inventory-demand-planning, logistics-exception-management, production-scheduling, quality-nonconformance, returns-reverse-logistics | author `evos` | Apache-2.0 |

The Apache-2.0 text is in `skills/LICENSE-Apache-2.0.txt`.

## Bundled skills by source

### ECC (282)

accessibility, agent-eval, agent-harness-construction, agent-introspection-debugging,
agent-payment-x402, agent-self-evaluation, agent-sort, agentic-engineering, agentic-os,
ai-first-engineering, ai-regression-testing, android-clean-architecture, angular-developer,
api-connector-builder, api-design, architecture-decision-records, article-writing,
automation-audit-ops, autonomous-agent-harness, autonomous-loops, backend-patterns, benchmark,
benchmark-methodology, benchmark-optimization-loop, blender-motion-state-inspection, blueprint,
brand-discovery, brand-voice, browser-qa, bun-runtime, canary-watch,
carrier-relationship-management, cisco-ios-patterns, ck, claude-devfleet, click-path-audit,
clickhouse-io, code-review, code-tour, codebase-onboarding, codehealth-mcp, coding-standards,
competitive-platform-analysis, competitive-report-structure, compose-multiplatform-patterns,
config-gc, configure-ecc, connections-optimizer, content-engine, content-hash-cache-pattern,
context-budget, continuous-agent-loop, continuous-learning, contract-first, cost-aware-llm-pipeline,
cost-tracking, council-multi-model, cpp-coding-standards, cpp-testing, crosspost, csharp-testing,
customer-billing-ops, customs-trade-compliance, dart-flutter-patterns, dashboard-builder,
data-scraper-agent, data-throughput-accelerator, database-migrations, deep-research,
defi-amm-security, delivery-gate, deployment-patterns, design-system, dev-team, django-celery,
django-patterns, django-security, django-tdd, django-verification, dmux-workflows, docker-patterns,
documentation-lookup, dotnet-patterns, dynamic-workflow-mode, e2e-testing, ecc-guide, ecc-recipes,
ecc-tools-cost-audit, email-ops, energy-procurement, enterprise-agent-ops, error-handling,
eval-harness, evm-token-decimals, exa-search, fal-ai-media, fastapi-patterns, finance-billing-ops,
flox-environments, flutter-dart-code-review, foundation-models-on-device, frontend-a11y,
frontend-design-direction, frontend-patterns, frontend-slides, fsharp-testing, gan-style-harness,
gateguard, generating-python-installer, git-workflow, github-ops, golang-patterns, golang-testing,
google-workspace-ops, growth-log, healthcare-cdss-patterns, healthcare-emr-patterns,
healthcare-eval-harness, healthcare-phi-compliance, hermes-imports, hexagonal-architecture,
hipaa-compliance, homelab-network-readiness, homelab-network-setup, homelab-pihole-dns,
homelab-vlan-segmentation, homelab-wireguard-vpn, hookify-rules, inherit-legacy-style,
intent-driven-development, inventory-demand-planning, investor-materials, investor-outreach,
ios-icon-gen, iterative-retrieval, ito-baskets, ito-compute, ito-inference, ito-training,
java-coding-standards, jira-integration, jpa-patterns, knowledge-ops, kotlin-coroutines-flows,
kotlin-exposed-patterns, kotlin-ktor-patterns, kotlin-patterns, kotlin-testing, kubernetes-patterns,
laravel-patterns, laravel-plugin-discovery, laravel-security, laravel-tdd, laravel-verification,
latency-critical-systems, lead-intelligence, liquid-glass-design, living-docs-governance,
llm-trading-agent-security, logistics-exception-management, loop-design-check,
mailtrap-email-integration, make-interfaces-feel-better, manim-video, market-research,
marketing-campaign, mcp-server-patterns, messages-ops, ml-adoption-playbook, mle-workflow,
motion-advanced, motion-foundations, motion-patterns, motion-ui, mysql-patterns, nanoclaw-repl,
nasiko-control-plane, nestjs-patterns, netmiko-ssh-automation, network-bgp-diagnostics,
network-config-validation, network-interface-health, nextjs-turbopack, nodejs-keccak256,
nutrient-document-processing, nuxt4-patterns, openclaw-persona-forge, opensource-pipeline,
orch-add-feature, orch-build-mvp, orch-change-feature, orch-fix-defect, orch-pipeline,
orch-refine-code, parallel-execution-optimizer, perl-patterns, perl-security, perl-testing, plan,
plan-canvas, plan-orchestrate, plankton-code-quality, postgres-patterns,
prediction-market-oracle-research, prediction-market-risk-review, prisma-patterns,
product-capability, product-lens, production-audit, production-scheduling, project-flow-ops,
prompt-optimizer, python-patterns, python-testing, pytorch-patterns, quality-nonconformance,
quarkus-patterns, quarkus-security, quarkus-tdd, quarkus-verification, ralphinho-rfc-pipeline,
react-native-patterns, react-patterns, react-performance, react-testing, recsys-pipeline-architect,
recursive-decision-ledger, redis-patterns, regex-vs-llm-structured-text, repo-scan, research-ops,
returns-reverse-logistics, rust-patterns, rust-testing, safety-guard, santa-method,
scientific-db-pubmed-database, scientific-db-uspto-database, scientific-pkg-gget,
scientific-thinking-literature-review, scientific-thinking-scholar-evaluation, search-first,
security-bounty-hunter, security-review, security-scan, seo, skill-comply, skill-scout,
social-graph-ranker, social-publisher, springboot-patterns, springboot-security, springboot-tdd,
springboot-verification, strategic-compact, swift-actor-persistence, swift-concurrency-6-2,
swift-protocol-di-testing, swiftui-patterns, taste, tasteforge-video, tdd-workflow,
team-agent-orchestration, team-builder, terminal-opener, terminal-ops, tinystruct-patterns,
token-budget-advisor, ui-demo, ui-to-vue, uncloud, unified-memory, unified-notifications-ops,
verification-loop, video-editing, videodb, visa-doc-translate, vite-patterns, vue-patterns,
windows-desktop-e2e, workspace-surface-audit, x-api

### ponytail (6)

ponytail, ponytail-audit, ponytail-debt, ponytail-gain, ponytail-help, ponytail-review

### This project's author (2)

council, session-cleanup

## Copyright lines

- ECC: Copyright (c) 2026 Affaan Mustafa
- ponytail: Copyright (c) 2026 DietrichGebert
- PRPs-agentic-eng: Copyright (c) 2025-2026 Rasmus Widing
- CPR: Copyright (c) 2026 Elia Alberti

## MIT License

The following text applies to each MIT source above.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
