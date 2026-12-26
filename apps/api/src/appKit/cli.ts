#!/usr/bin/env node
import { spawnSync } from "node:child_process"
import { existsSync, watch } from "node:fs"
import { isAbsolute, join, relative, resolve } from "node:path"
import { loadEnvFile } from "node:process"
import { createNodePlatform } from "../platform/node"
import { openNodeSqlite } from "../platform/node/sqlite"
import { appFolderOf, appKeyOf, problemsOf, readAppFolder } from "./folder"
import { pushFolder } from "./link"
import { newApp } from "./newApp"
import { installSkills } from "./skills"

// `pnpm app <command> <folder>`: what a developer of small apps needs beside an editor. pnpm runs it in the folder
// of the shop, whatever folder it was called from.

const root = join(import.meta.dirname, "../../../..")
const from = process.env.INIT_CWD ?? process.cwd()
const show = (folder: string) => {
  const short = relative(root, folder)
  return short.startsWith("..") || isAbsolute(short) ? folder : short
}

const USAGE = `pnpm app new <name>       a new app in my-apps/<name>
pnpm app dev <folder>     puts every saved change live in the shop on this computer
pnpm app test <folder>    runs the tests in tests/ (more words go to vitest, e.g. --watch)
pnpm app check <folder>   says what a shop would refuse
pnpm app skills <folder>  installs the skills for coding agents, or brings them up to date`

/** The database `pnpm start` uses, or the one named in the settings. */
function openShopHere() {
  const env = join(root, ".env")
  if (existsSync(env)) loadEnvFile(env)
  const file = process.env.OPENMERS_DB
    ? resolve(root, "apps/api", process.env.OPENMERS_DB)
    : join(root, "data/shop.sqlite")
  if (!existsSync(file)) {
    throw new Error(
      `there is no shop at ${file}: run "pnpm start --apps" in another terminal first`,
    )
  }
  return createNodePlatform({ sqlite: openNodeSqlite(file) })
}

const time = () => new Date().toLocaleTimeString("sv-SE")

async function dev(folder: string): Promise<void> {
  const key = appKeyOf(folder)
  const platform = openShopHere()
  let last = ""
  const push = async () => {
    const files = readAppFolder(folder)
    const text = JSON.stringify(files)
    if (text === last) return
    last = text
    const problems = problemsOf(files)
    if (problems.length > 0) {
      console.log(`${time()} not live:\n${problems.map((line) => `  - ${line}`).join("\n")}`)
      return
    }
    const pushed = await pushFolder(platform, key, files, Date.now())
    console.log(`${time()} ${pushed ? `live as version ${pushed.version}` : "live already"}`)
    for (const problem of pushed?.missing ?? []) console.log(`  - ${problem}`)
  }
  await push()
  const port = process.env.PORT || "3000"
  console.log(`Page: http://localhost:${port}/admin/apps/${key}  Stop with Ctrl+C.`)
  let waiting: NodeJS.Timeout | undefined
  let work = Promise.resolve()
  watch(folder, { recursive: true }, () => {
    // an editor writes a file in several steps
    clearTimeout(waiting)
    waiting = setTimeout(() => {
      work = work.then(push).catch((error) => console.error(`${time()} ${error.message}`))
    }, 150)
  })
}

function test(folder: string, more: string[]): never {
  const config = join(root, "templates/vitest.app.config.ts")
  const words = more.includes("--watch")
    ? more.filter((word) => word !== "--watch")
    : ["run", ...more]
  const vitest = join(root, "node_modules/vitest/vitest.mjs")
  const args = [vitest, ...words, "--config", config, "--root", folder]
  process.exit(spawnSync(process.execPath, args, { stdio: "inherit", cwd: folder }).status ?? 1)
}

/** The rules about needless effects, as advice: a shop does not refuse an app for them. */
function lintEffects(folder: string): void {
  const args = [join(root, "node_modules/oxlint/bin/oxlint"), "--no-ignore", "--format=unix"]
  const { stdout } = spawnSync(
    process.execPath,
    [...args, "-c", join(root, "oxlint.config.ts"), "."],
    { cwd: folder, encoding: "utf8" },
  )
  const found = stdout.split("\n").filter((line) => /^\S.*:\d+:\d+: /.test(line))
  if (found.length === 0) return
  console.log("Better without an effect, though a shop takes it:")
  for (const line of found) console.log(`- ${line}`)
}

async function main([command, name, ...more]: string[]): Promise<void> {
  if (!name || !["new", "dev", "test", "check", "skills"].includes(command ?? "")) {
    console.log(USAGE)
    process.exit(command ? 1 : 0)
  }
  if (command === "new") {
    const folder = /[\\/]/.test(name) ? resolve(from, name) : join(root, "my-apps", name)
    newApp(folder)
    const at = show(folder)
    console.log(`Your app is in ${at}. Next:\n\n  pnpm app dev ${at}\n  pnpm app test ${at}`)
    return
  }
  const folder = appFolderOf([resolve(from, name), join(root, name)].find(existsSync) ?? name)
  if (command === "dev") return dev(folder)
  if (command === "test") return test(folder, more)
  if (command === "skills") {
    installSkills(folder)
    console.log(`The skills are in ${show(join(folder, ".claude/skills"))}.`)
    return
  }
  lintEffects(folder)
  const problems = problemsOf(readAppFolder(folder))
  console.log(problems.map((line) => `- ${line}`).join("\n") || "No problems found.")
  if (problems.length > 0) process.exit(1)
}

main(process.argv.slice(2)).catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
