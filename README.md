**English** | [Türkçe](README.tr.md)

# OpenMers

Open-source, self-hostable B2C + B2B commerce platform. It targets Cloudflare Workers (D1, R2) and your own server (Node.js + SQLite) from the same codebase.

> **Status: early development, not ready for production.** Catalog, cart, checkout, orders, refunds, the admin and the storefront run on both Node.js + SQLite and Cloudflare Workers + D1, and the core integration tests run against both databases. On Cloudflare, e-mail does not work yet (SMTP is Node.js only). There is no release yet.

## Overview

- **Core model:** follows common multi-channel commerce concepts (channels, catalog, stock, orders).
- **Three extension tiers:** the core; built-in apps (in-process modules, compiled in); plug-and-run apps (external, installed from the admin).
- **Stack:** Hono (RPC + `hc`), Drizzle (SQLite), Zod, Better Auth; Astro storefront; React admin.
- **Working providers:** iyzico payments (tested in its sandbox), bank transfer, cash on delivery, SMTP e-mail (Node.js only). Stripe and Resend are planned next.
- **License:** MIT.

## Repository layout

```
apps/                 api · storefront · admin
packages/
  core/ contract/ db/ ui/ tokens/ theme-kit/ app-sdk/ app-bridge/ test-utils/ ...
  modules/            built-in apps (payment, shipping, invoice, İYS, ...)
  plugins/            plug-and-run apps shipped in the repo (pixel, erp)
  themes/             default theme
integration-tests/    api · core · race · contract
deploy/               Docker + Litestream, Caddy, systemd
```

## Roadmap

1. Complete one path end to end on both targets: product, cart, real payment, order, e-mail, refund (Stripe and iyzico, Resend).
2. Load payment and e-mail modules through one extension interface.
3. End-to-end tests for the money path in CI, plus load tests.
4. Release v0.1.

## Getting started

Setup, commands and code rules are in [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
