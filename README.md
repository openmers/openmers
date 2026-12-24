**English** | [Türkçe](README.tr.md)

# Openmers

**Documentation: [docs.openmers.com](https://docs.openmers.com)**

Open-source, self-hostable commerce platform for B2C and B2B. The same code runs on your own server (Node.js + SQLite) and on Cloudflare Workers (D1, R2).

> **Status: early development, v0.1.** The path from product to cart, payment, order, e-mail and refund works on both targets and is tested on both in CI. iyzico and Stripe have been tried in their sandboxes and Resend with a real account. Nobody has run a real shop on it so far: try it, but do not run your live shop on it yet.

## Try it

You need Node.js 22 or newer and git.

```bash
npm create openmers-app my-shop
```

It fetches the source, installs it and says how to start the shop. The same by hand, with pnpm 10:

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

This creates the database, storage and queue, deploys the shop and prints its addresses. The admin is at `/admin` on the shop's address, as on your own server. Open it right away: whoever opens it first creates the owner account. Run the same command again to update. For a domain of your own, add `"routes": [{ "pattern": "shop.example.com", "custom_domain": true }]` and `"workers_dev": true` to the shop's wrangler file in `apps/storefront`, write `https://shop.example.com` as `OPENMERS_PUBLIC_URL` and `OPENMERS_STOREFRONT_URL` in the one in `apps/api`, and deploy again. Use the Workers Paid plan for a real shop: the free one allows 10 ms of CPU per request, and busy moments end in errors. D1 keeps its own history: `pnpm exec wrangler d1 time-travel restore my-shop --timestamp=<time>` goes back up to 30 days.

## What works

| Area                                                                                 | State                                                   |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------- |
| Catalog, search, stock, prices, promotions, cart, checkout, orders, returns, refunds | Both targets                                            |
| Payments                                                                             | Stripe (cards), iyzico, bank transfer, cash on delivery |
| E-mail                                                                               | Resend on both targets, SMTP on Node.js only            |
| Channels, currencies, languages                                                      | Several per installation                                |
| Chat assistant in the admin                                                          | Works with your own OpenAI-compatible model endpoint    |
| Outside AI agents (MCP) at `/api/mcp`                                                | With an API key; risky steps wait for your approval     |
| SMS (order messages, phone check for cash on delivery)                               | NetGSM, tried in its sandbox only                       |
| Parcel tracking                                                                      | Links to the pages of well-known carriers               |
| Small apps written for your shop by the chat assistant                               | New; needs `workerd` or Workers Paid, see below         |
| Carrier shipments, e-invoice and marketplace integrations                            | Not built yet                                           |

**Small apps.** Ask the assistant for something the shop does not do ("a page of orders to pack, with a button and who packed them"). It writes a small app in a draft; you review what the app may do, try it and apply it. The code runs apart from the shop, without network or files. On your own server install `bubblewrap`, run `npm i --prefix ~/workerd workerd` and set `OPENMERS_WORKERD` in `.env` to the full path of `~/workerd/node_modules/@cloudflare/workerd-linux-64/bin/workerd` (`-linux-arm64` on ARM); with Docker add `-f docker-compose.apps.yml` to the command, which says what it lifts and the one more step Ubuntu needs; on Cloudflare take the slashes off the `worker_loaders` line in the API's wrangler file. Without them this part stays off.

**Your own AI agent.** Any agent that speaks MCP can work in your shop: create an API key under Settings → API keys with the permissions you want to give, then for example `claude mcp add --transport http shop https://your-shop.com/api/mcp --header "Authorization: Bearer <key>"`. It sees only the tools the key allows, customers' e-mails and phones are masked, and deleting, moving money or sending things out waits for your approval in the admin chat (so the chat assistant has to be set up for those).

Payment, e-mail and SMS providers are modules listed in `store.config.ts`; each one is a package under `packages/modules`.

## Repository layout

```
apps/                 api · storefront · admin · docs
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
