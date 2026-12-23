#!/usr/bin/env node
import { existsSync } from "node:fs"
import { pathToFileURL } from "node:url"
import {
  type CompatibilityInput,
  checkCompatibility,
  liveAppFiles,
  type Platform,
} from "@openmers/core"
import { codeProblems } from "../admin/storeApps/check"
import { compatibilityInput } from "../boot/compat"
import { openNodeSqlite } from "../platform/node/sqlite"

export type UpgradeCheckArgs = { check: true }

/** `openmers upgrade --check`: no other flags; a bare invocation is treated as `--check`. */
export function parseUpgradeCheckArgs(argv: readonly string[]): UpgradeCheckArgs {
  for (const arg of argv) {
    if (arg !== "--check") throw new Error(`unknown argument: ${arg}`)
  }
  return { check: true }
}

/**
 * Prints the compatibility report without changing anything. Returns 0 when compatible, 1 on the
 * first summary with every incompatibility listed (the operator updates the app or Node).
 */
export function runUpgradeCheck(
  input: CompatibilityInput,
  log: (line: string) => void = console.log,
  error: (line: string) => void = console.error,
): number {
  const result = checkCompatibility(input)
  if (result.ok) {
    log(`compatibility ok: core ${input.coreVersion}, node ${input.nodeVersion}`)
    return 0
  }
  for (const problem of result.problems) error(`compatibility: ${problem}`)
  return 1
}

/**
 * Reads the shop's own small apps from the database of the running shop and checks their code against this
 * version, before that version is started. Changes nothing.
 */
export async function runStoreAppsCheck(
  db: Platform["db"],
  log: (line: string) => void,
  error: (line: string) => void,
): Promise<number> {
  const apps = await liveAppFiles({ db })
  const broken = apps.flatMap(({ key, files }) =>
    codeProblems(files).map((problem) => `app ${key}: ${problem}`),
  )
  for (const problem of broken) error(problem)
  if (broken.length === 0) log(`own apps ok: ${apps.length} checked`)
  return broken.length > 0 ? 1 : 0
}

export async function main(
  argv: readonly string[] = process.argv.slice(2),
  log: (line: string) => void = console.log,
  error: (line: string) => void = console.error,
  input: CompatibilityInput = compatibilityInput(),
): Promise<number> {
  try {
    parseUpgradeCheckArgs(argv)
  } catch (cause) {
    error(cause instanceof Error ? cause.message : String(cause))
    return 2
  }
  const core = runUpgradeCheck(input, log, error)
  const path = process.env.OPENMERS_DB
  // before the first start there is no shop yet, and opening the path would create one
  if (!path || !existsSync(path)) return core
  const sqlite = openNodeSqlite(path)
  try {
    return Math.max(core, await runStoreAppsCheck(sqlite.db, log, error))
  } catch (cause) {
    // a shop from before small apps has no table for them
    if (String(cause instanceof Error ? (cause.cause ?? cause) : cause).includes("no such table"))
      return core
    throw cause
  } finally {
    sqlite.close()
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await main()
}
