#!/usr/bin/env node
// `npm create openmers-app my-shop`: fetches Openmers into a new folder and installs it. A git clone, so
// `git pull` updates the shop later, as the README says.
import { spawnSync } from "node:child_process"
import { existsSync, readdirSync } from "node:fs"

const REPOSITORY = "https://github.com/openmers/openmers.git"
const PNPM = "pnpm@10"
// npx and pnpm are scripts on Windows, which only a shell can start; the folder name is checked below.
const shell = process.platform === "win32"

function stop(message) {
  console.error(message)
  process.exit(1)
}
const works = (command) =>
  spawnSync(command, ["--version"], { stdio: "ignore", shell }).status === 0
function run(command, args, cwd) {
  if (spawnSync(command, args, { cwd, stdio: "inherit", shell }).status !== 0) {
    stop(`\nThis step failed: ${[command, ...args].join(" ")}`)
  }
}

const folder = process.argv[2] ?? "my-shop"
if (!/^[A-Za-z0-9_][\w.-]*$/.test(folder)) {
  stop("Usage: npm create openmers-app <folder>   (letters, digits, dots and dashes)")
}
if (Number(process.versions.node.split(".")[0]) < 22) {
  stop(`Openmers needs Node.js 22 or newer; this is ${process.versions.node}.`)
}
if (existsSync(folder) && readdirSync(folder).length > 0) stop(`The folder ${folder} is not empty.`)
if (!works("git")) stop("Openmers is fetched with git, which was not found: https://git-scm.com")

run("git", ["clone", "--depth", "1", REPOSITORY, folder])
const pnpm = works("pnpm") ? ["pnpm"] : ["npx", "--yes", PNPM]
run(pnpm[0], [...pnpm.slice(1), "install"], folder)

console.log(`
Your shop is ready. Start it:

  cd ${folder}
  ${pnpm.join(" ")} start

Then open http://localhost:3000/admin and create the owner account.
Going online and updating: ${folder}/README.md`)
