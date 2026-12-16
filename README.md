[![CI](https://github.com/StellarCommons/Stellar-Explain/actions/workflows/ci.yml/badge.svg)](https://github.com/StellarCommons/Stellar-Explain/actions/workflows/ci.yml)
[![Backend](https://img.shields.io/badge/backend-live%20on%20Render-brightgreen)](https://stellar-explain-core.onrender.com/health)

# 🌌 Stellar Explain

**Stellar Explain** is an explainability-first backend for the Stellar blockchain.

It transforms raw Stellar Horizon data into **clear, human-readable explanations**, making transactions easier to understand for developers, analysts, and users — without digging through JSON responses.

This project is designed to grow incrementally, with a strong focus on **clarity, correctness, and contributor experience**.

---

## ✨ Why Stellar Explain?

Most blockchain explorers answer:
> "What happened?"

Stellar Explain answers:
> **"What does this mean?"**

It focuses on:
- Plain-English explanations
- Structured, machine-readable outputs
- Explainability over raw data exposure

---

## 🚀 Live Backend

The Rust backend is deployed and publicly accessible — no local setup required to start contributing to the frontend or CLI:

| Endpoint | URL |
|----------|-----|
| Health check | `GET https://stellar-explain-core.onrender.com/health` |
| Explain transaction | `GET https://stellar-explain-core.onrender.com/tx/:hash` |
| Explain account | `GET https://stellar-explain-core.onrender.com/account/:address` |

**Quick test:**
```bash
curl https://stellar-explain-core.onrender.com/health
# → {"status":"ok","horizon_reachable":true,"version":"..."}

curl https://stellar-explain-core.onrender.com/tx/b9d0b2292c4e09e8eb22d036171491e87b8d2086bf8b265874c8d182cb9c9020
```

> The backend runs on Render's free tier and is kept alive with a GitHub Actions keep-alive cron (every 5 min).

#### Cold starts and the external pinger fallback

GitHub's scheduled workflows are best-effort: runs can be delayed or skipped, so the free Render instance can still go to sleep and the first request after that takes 10s or more. The keep-alive workflow logs the `/health` response time for every run and raises a warning when it is slower than 5s; a warning means the schedule did not keep the instance warm.

To avoid cold starts reliably, also point an external uptime monitor at the health endpoint, for example [UptimeRobot](https://uptimerobot.com), [Better Stack](https://betterstack.com/uptime) or [cron-job.org](https://cron-job.org), with a 5 minute interval and a `GET` to `https://stellar-explain-core.onrender.com/health` (expect HTTP 200). If you run your own deployment, set the `BACKEND_HEALTH_URL` repository variable so the workflow pings your URL instead.

---

## 🖥️ CLI

Query the Stellar Explain backend directly from your terminal with the `@stellar-explain/cli` package.

### Install

```bash
npm install -g @stellar-explain/cli
```

Or use it on the fly with npx:

```bash
npx @stellar-explain/cli tx <hash>
```

### Usage Examples

```bash
# Explain a transaction
stellar-explain tx b9d0b2292c4e09e8eb22d036171491e87b8d2086bf8b265874c8d182cb9c9020

# Explain an account
stellar-explain account GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN7

# Check backend health
stellar-explain health
```

See `packages/cli/README.md` for full documentation.

---

## 🏗️ Architecture Overview

Stellar Explain is a **monorepo** with four packages:

```
packages/
├── core/       # Rust/Axum backend — the source of truth
├── ui/         # Next.js 15 frontend — proxies all API calls server-side
├── cli/        # Node.js CLI — query the backend from your terminal
└── analytics/  # TypeScript analytics client — powers anonymous usage metrics
```

| Layer | Tech | Role |
|-------|------|------|
| Backend | Rust + Axum | Fetches from Stellar Horizon, produces human-readable JSON |
| Frontend | Next.js 15 | Proxy routes keep the backend URL server-side only |
| CLI | Node.js | `stellar-explain tx <hash>` from your terminal |
| Analytics | TypeScript | Validates, queues, and delivers anonymous events to the backend |

### Key principles
- Backend is the primary product
- Frontend consumes the backend API via server-side proxy routes
- Business logic lives outside HTTP handlers
- Explanation logic is deterministic and testable

---

## 🧱 Feature Roadmap

| Phase | Feature | Status |
|-------|---------|--------|
| 1 | Payment transaction explainability (`GET /tx/:hash`) | ✅ Done |
| 1 | Account explainability (`GET /account/:address`, history routes) | ✅ Done |
| 2 | Multi-operation transactions | ✅ Done |
| 2 | Improved error explanations | 🚧 Planned |
| 3 | Trustlines, account creation, account merge, offers | 🔲 Future |
| 4 | Rich frontend experience & educational UI | 🔲 Future |

---

## 🤝 Contributing

We welcome contributions of all kinds:
- Backend features (Rust)
- Frontend UI (Next.js)
- CLI improvements
- Tests and documentation

**Before contributing:**
- Read [`DEVELOPMENT.md`](./DEVELOPMENT.md) — setup guide, both quick (Render) and local (Rust)
- Read `CONTRIBUTING.md` for workflow guidelines
- Check existing issues and milestones
- Work on issues in dependency order when specified

> All backend issues include tests and clear acceptance criteria.

### 💬 Maintainer Support
Join the Telegram group to ask questions or coordinate with maintainers:  
👉 **https://t.me/+n10W2fqjxBhmNDM0**

---



## 📊 Analytics

Stellar Explain collects **anonymous** usage analytics. No PII is collected,
and session IDs are ephemeral.

The **`@stellar-explain/analytics`** package is the TypeScript client that
validates, queues, and delivers these events to the backend. See
[`packages/analytics/README.md`](./packages/analytics/README.md) for its API,
configuration, and development guide.

### What is tracked?

- Page views, button clicks, form submissions, API calls
- Error occurrences (type and count only)
- Login/logout, search, purchase, refund

### What is NOT tracked?

- IP addresses, email addresses, or names
- Cookies or cross-site behavior

### How to opt out

The `@stellar-explain/analytics` package includes an `OptOutManager` utility, but end-to-end opt-out via the `DNT` header or a CLI `--no-analytics` flag is not wired up yet.

### Privacy

See [PRIVACY.md](./PRIVACY.md) for the full privacy policy.

## 📄 License

MIT License.  
You're free to use, modify, and redistribute this project.

---

## ❤️ Community

Stellar Explain is part of the **StellarCommons** open-source initiative.

We value:
- clarity over cleverness
- small, meaningful contributions
- respectful collaboration
