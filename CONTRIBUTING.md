# Contributing to OpenMers

OpenMers is an open-source, self-hostable B2C + B2B commerce platform that runs on Node.js with SQLite or on Cloudflare Workers with D1 and R2 from one codebase.

## Prerequisites

- Node.js 22 (`engines` in `package.json`, `.nvmrc`)
- pnpm 10 (`packageManager` in `package.json`)

## Setup and run

```bash
pnpm install
pnpm build
```

Run the apps in separate terminals during development:

```bash
pnpm --filter @openmers/api-app seed:dev
pnpm --filter @openmers/api-app dev
pnpm --filter @openmers/admin-app dev
pnpm --filter @openmers/storefront-app dev
```

Local configuration uses `.env` and `.env.local` (see `.env.example` for the variable names). Never commit secrets or `.env` files.

## Run on Cloudflare

Locally, both Workers run in the Workers runtime with one local D1 database. Put `OPENMERS_AUTH_SECRET` and `OPENMERS_KEK` in `apps/api/.dev.vars` first.

```bash
pnpm build:cloudflare
pnpm dev:cloudflare      # storefront on http://localhost:8788
```

To deploy, create a D1 database, a KV namespace, an R2 bucket and a queue with `wrangler`, then:

1. Copy `apps/api/wrangler.jsonc` and `apps/storefront/wrangler.jsonc` to `wrangler.<name>.jsonc` (ignored by git) and fill in your ids, names and addresses.
2. Apply migrations: `pnpm exec wrangler d1 migrations apply DB --remote -c apps/api/wrangler.<name>.jsonc`
3. Build: `OPENMERS_WRANGLER_CONFIG=./wrangler.<name>.jsonc pnpm build:cloudflare`
4. Deploy the API, then the storefront: `pnpm exec wrangler deploy -c apps/api/wrangler.<name>.jsonc` and `pnpm exec wrangler deploy -c apps/storefront/dist-cloudflare/server/wrangler.json`

## Repository layout

```
apps/api              API for self-hosted and Workers targets
apps/admin            React admin SPA
apps/storefront       Astro storefront
packages/core         domain logic (no Node.js APIs, no process.env)
packages/contract     shared Zod schemas and RPC contract
packages/db           Drizzle schema, migrations, queries
packages/ui           shared admin component library (@openmers/ui)
packages/modules      built-in apps
packages/plugins      plug-and-run apps
packages/*            tokens, theme-kit, app-sdk, app-bridge, test-utils, generators
integration-tests     api, core, race, contract suites
scripts               repository gates and helpers
deploy                Docker, reverse proxy, service files
```

## The single gate: `pnpm verify`

Every pull request and push to `main` runs `pnpm install --frozen-lockfile` followed by the parts of `pnpm verify`, in parallel jobs. Locally it runs, in order:

- `pnpm lint` — Biome check.
- `pnpm check:size` — source files over 250 lines fail (migrations, generated files, and docs are excluded).
- `pnpm check:migrations` — migrations are add-only: applied `.sql` files and snapshots cannot be modified, deleted, or renamed; `_journal.json` only appends.
- `pnpm check:deps` — feature dependency manifest is declared and acyclic; browser packages contain no server code.
- `pnpm check:admin-ui` — admin UI contract check.
- `pnpm typecheck` — every workspace package with a `tsconfig.json`.
- `pnpm build` — workspace build.
- `pnpm --filter @openmers/ui size-check` — UI package size budget.
- `pnpm test` — Vitest unit and integration suite. Tests in `describeOnTargets` run on SQLite and on D1 in the local Workers runtime.

Other useful scripts: `pnpm format` (Biome auto-fix), `pnpm test:e2e` (end-to-end tests), `pnpm check:bundle` (post-build bundle sizes).

## Code rules

- Write comments and commit messages in English. Keep code identifiers and existing strings unchanged unless the change requires it.
- Admin and storefront styling uses Tailwind CSS 4 utility classes only. In admin, use `@openmers/ui` components and theme tokens: no raw colors, arbitrary Tailwind values, inline styles, `<style>` blocks, or other component libraries. No custom CSS; add a missing primitive to `packages/ui` first.
- Contract changes are additive-only. Add new fields, schemas, or procedures instead of removing or changing the meaning of existing ones.
- Admin and chat-agent tool parity: every admin procedure must carry `agentTool` metadata or be listed with a reason in `packages/contract/src/admin/agentExempt.ts`. A contract test enforces this; a new admin endpoint cannot merge without one of the two.
- Add tests for new logic. Unit tests sit next to the source as `*.test.ts` / `*.spec.ts`; integration tests live under `integration-tests/{api,core,race,contract}`.
- Keep files small: aim under 150 lines; 250 is the hard limit enforced by `check:size`.
- Every feature must work on both targets: Node.js + SQLite and Cloudflare Workers + D1. Do not use interactive transactions; use `atomic()`.
- `packages/core` must not import Node.js modules or read `process.env` (enforced by Biome).
- Never edit an applied migration. Add a new numbered migration and append its journal entry.

## Commits and pull requests

- Make small, focused commits that each do one thing.
- Start the subject with an imperative verb, for example `Add stock reservation guard`. Write the subject in English.
- In the PR description, state what changed, why, how it was tested, and link the related issue.
- The PR must pass `pnpm verify` in CI before merge. Run it locally before requesting review.
- Do not commit secrets, `.env` files, or local data directories.

## Reporting bugs and security issues

Open a GitHub issue for bugs and include steps to reproduce, expected and actual behavior, and your environment (Node version, self-hosted or Workers).

Report vulnerabilities privately as described in [SECURITY.md](SECURITY.md). Do not open a public issue for security problems.

## License

OpenMers is released under the MIT License. See `LICENSE` for the full license text, `package.json` for the license field, and `NOTICE` for the copyright line.
