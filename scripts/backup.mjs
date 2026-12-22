// `pnpm backup`: copies the database, uploads and `.env` of a `pnpm start` shop into `backups/<time>`,
// also while the shop runs. `pnpm restore <folder>` puts such a copy back; what was there is kept aside.
import { cpSync, existsSync, mkdirSync, readFileSync, renameSync } from "node:fs"
import { createRequire } from "node:module"
import { basename, join } from "node:path"

const DATABASE = "shop.sqlite"

const stampOf = (now) => now.toISOString().slice(0, 19).replaceAll(":", "-")

function openDatabase(file) {
  const require = createRequire(new URL("../apps/api/package.json", import.meta.url))
  const Database = require("better-sqlite3")
  return new Database(file, { readonly: true, fileMustExist: true })
}

/** Refuses a damaged file, so a broken copy is noticed while the original still exists. */
function checkDatabase(file) {
  const db = openDatabase(file)
  try {
    const result = db.pragma("quick_check", { simple: true })
    if (result !== "ok") throw new Error(`${file} is damaged: ${result}`)
  } finally {
    db.close()
  }
}

export async function backup(root, now = new Date()) {
  const source = join(root, "data", DATABASE)
  if (!existsSync(source)) throw new Error(`There is no shop database at ${source}`)
  const target = join(root, "backups", stampOf(now))
  mkdirSync(join(target, "data"), { recursive: true, mode: 0o700 })
  const db = openDatabase(source)
  try {
    // Not a file copy: changes that are still in the write-ahead log would be missing from it.
    await db.backup(join(target, "data", DATABASE))
  } finally {
    db.close()
  }
  checkDatabase(join(target, "data", DATABASE))
  // After the database: an image added in between is an extra file, not a missing one.
  const uploads = join(root, "data/uploads")
  if (existsSync(uploads)) cpSync(uploads, join(target, "data/uploads"), { recursive: true })
  if (existsSync(join(root, ".env"))) cpSync(join(root, ".env"), join(target, ".env"))
  return target
}

export function restore(root, folder, now = new Date()) {
  checkDatabase(join(folder, "data", DATABASE))
  const aside = `before-restore-${stampOf(now)}`
  mkdirSync(join(root, "backups"), { recursive: true, mode: 0o700 })
  const kept = join(root, "backups", aside)
  mkdirSync(kept, { mode: 0o700 })
  // Copied first and swapped in by name, so a full disk leaves the shop as it was.
  const incoming = join(root, "data.restoring")
  cpSync(join(folder, "data"), incoming, { recursive: true, errorOnExist: true, force: false })
  if (existsSync(join(root, "data"))) renameSync(join(root, "data"), join(kept, "data"))
  renameSync(incoming, join(root, "data"))
  if (existsSync(join(folder, ".env"))) {
    if (existsSync(join(root, ".env"))) renameSync(join(root, ".env"), join(kept, ".env"))
    cpSync(join(folder, ".env"), join(root, ".env"))
  }
  return kept
}

async function isRunning(root) {
  const file = join(root, ".env")
  const env = existsSync(file) ? readFileSync(file, "utf8") : ""
  const port = process.env.PORT || env.match(/^PORT=(\d+)/m)?.[1] || "3000"
  return fetch(`http://127.0.0.1:${port}/healthz`).then(
    (response) => response.ok,
    () => false,
  )
}

async function main() {
  const root = join(import.meta.dirname, "..")
  const [command, folder] = process.argv.slice(2)
  const env = existsSync(join(root, ".env")) ? readFileSync(join(root, ".env"), "utf8") : ""
  if (/^OPENMERS_(DB|STORAGE_DIR)=\S/m.test(env)) {
    throw new Error(
      "`.env` moves the database or uploads out of `data/`; back those paths up yourself",
    )
  }
  if (command === "backup") {
    console.log(`Backup written to ${await backup(root)}`)
    console.log(
      "It holds your customers' data and secret keys: keep a copy off this computer, in a safe place.",
    )
  } else if (command === "restore" && folder) {
    if (await isRunning(root)) throw new Error("Stop the shop first, then run this again")
    const kept = restore(root, folder)
    console.log(
      `Restored ${basename(folder)}. The data it replaced is in ${kept}. Now run pnpm start.`,
    )
  } else {
    throw new Error("Usage: pnpm backup   or   pnpm restore <folder in backups/>")
  }
}

if (process.argv[1] === import.meta.filename) {
  await main().catch((error) => {
    console.error(error.message)
    process.exit(1)
  })
}
