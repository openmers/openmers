// Pages opened just before an update still ask for the files of the previous build. Their names carry a
// hash, so both builds can be deployed side by side; only one build back is kept.
import { cpSync, existsSync, renameSync, rmSync } from "node:fs"

/** Adds the last deployed files to `assets`; call the result once the deploy has succeeded. */
export function withPreviousAssets(assets, store) {
  const next = `${store}.next`
  rmSync(next, { recursive: true, force: true })
  cpSync(assets, next, { recursive: true })
  if (existsSync(store)) cpSync(store, assets, { recursive: true, force: false })
  return () => {
    rmSync(store, { recursive: true, force: true })
    renameSync(next, store)
  }
}
