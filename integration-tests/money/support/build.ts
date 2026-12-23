import { execFileSync } from "node:child_process"
import { join } from "node:path"

/** Builds both programs once, before any test file starts one of them. */
export default function build() {
  const cwd = join(import.meta.dirname, "../../../apps/api")
  for (const script of ["build:node", "build:worker"]) {
    execFileSync("pnpm", ["run", script], { cwd, stdio: "pipe" })
  }
}
