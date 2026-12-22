**English** | [Türkçe](README.tr.md)

# OpenMers

Open-source, self-hostable commerce platform for B2C and B2B. The same code runs on your own server (Node.js + SQLite) and on Cloudflare Workers (D1, R2).

> **Status: early development, no release yet.** The path from product to cart, payment, order, e-mail and refund works on both targets and is tested on both in CI. iyzico and Stripe have been tried in their sandboxes and Resend with a real account. Do not run a live shop on it yet.

## Try it

You need Node.js 22 or newer and pnpm 10.

```bash
git clone https://github.com/openmers/openmers.git
cd openmers
pnpm install
pnpm start
```

Open http://localhost:3000/admin and create the owner account. The setup asks for country, currency and language, then shows what is left before the first sale: a product, a delivery method and a payment method. The shop is at http://localhost:3000.

`pnpm start` creates `.env` with new secrets on the first run and keeps the database and uploads in `data/`. `pnpm backup` copies all of it into `backups/`, also while the shop runs; keep a copy on another computer. `pnpm restore backups/<folder>` puts one back. Without the `OPENMERS_KEK` in `.env`, stored payment keys cannot be read.

To update: stop the shop, run `pnpm backup`, `git pull`, `pnpm install`, then `pnpm start`. The database brings itself up to date at start.

## Put it online

**Your own server.** Run `pnpm start` behind a reverse proxy with HTTPS and set `OPENMERS_PUBLIC_URL` in `.env`, or use Docker with Caddy and continuous SQLite backups: see [deploy/docker](deploy/docker).

**Cloudflare.**

```bash
pnpm exec wrangler login
pnpm deploy:cloudflare my-shop
```

This creates the database, storage and queue, deploys the shop and prints its addresses. Open the admin address right away: whoever opens it first creates the owner account. Run the same command again to update. Use the Workers Paid plan for a real shop: the free one allows 10 ms of CPU per request, and busy moments end in errors. D1 keeps its own history: `pnpm exec wrangler d1 time-travel restore my-shop --timestamp=<time>` goes back up to 30 days.

## What works

| Area                                                                                 | State                                                   |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------- |
| Catalog, search, stock, prices, promotions, cart, checkout, orders, returns, refunds | Both targets                                            |
| Payments                                                                             | Stripe (cards), iyzico, bank transfer, cash on delivery |
| E-mail                                                                               | Resend on both targets, SMTP on Node.js only            |
| Channels, currencies, languages                                                      | Several per installation                                |
| Chat assistant in the admin                                                          | Works with your own OpenAI-compatible model endpoint    |
| Carrier, invoice, SMS and marketplace integrations                                   | Not built yet                                           |

Payment and e-mail providers are modules listed in `store.config.ts`; each one is a package under `packages/modules`.

## Repository layout

```
apps/                 api · storefront · admin
packages/             core · contract · db · ui · tokens · theme-kit · app-sdk · app-bridge · test-utils
packages/modules/     payment and e-mail providers
integration-tests/    api · core · race · contract · money path · load · chat agent
deploy/               Docker + Litestream, Caddy, systemd
```

Built with Hono, Drizzle, Zod, Better Auth, Astro and React.

## Contributing

Development setup, commands and code rules are in [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
