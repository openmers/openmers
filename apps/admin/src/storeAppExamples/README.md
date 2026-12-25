# Ready examples of small apps

The agent starts from one of these when it fits a wish and adapts it. They are not part of the admin: `pnpm examples`
packs them into `apps/api/src/admin/storeApps/examples.json`, and a test keeps the two in step.
Functions are `.ts` in `functions/`, pages `.tsx` in `admin/` and `storefront/`, tests in `tests/` (`pnpm app test <folder>`), as
described in `apps/api/src/admin/storeApps/guide.ts`. Starters for developers are in `templates/`.
