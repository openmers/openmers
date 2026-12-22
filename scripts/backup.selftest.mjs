// A backup taken while the shop writes holds every saved row, and a restore puts it back whole.
import assert from "node:assert/strict"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { backup, restore } from "./backup.mjs"

const require = createRequire(new URL("../apps/api/package.json", import.meta.url))
const Database = require("better-sqlite3")
const root = mkdtempSync(join(tmpdir(), "openmers-backup-"))
try {
  mkdirSync(join(root, "data/uploads"), { recursive: true })
  writeFileSync(join(root, "data/uploads/a.png"), "image")
  writeFileSync(join(root, ".env"), "OPENMERS_KEK=first\n")
  const file = join(root, "data/shop.sqlite")
  const live = new Database(file)
  live.pragma("journal_mode = WAL")
  live.exec("CREATE TABLE orders (id INTEGER); INSERT INTO orders VALUES (1), (2)")

  const folder = await backup(root, new Date(0))
  live.exec("DELETE FROM orders")
  live.close()
  writeFileSync(join(root, ".env"), "OPENMERS_KEK=second\n")
  rmSync(join(root, "data/uploads/a.png"))

  const kept = restore(root, folder, new Date(1000))
  const count = (path) => {
    const db = new Database(path, { readonly: true })
    const { n } = db.prepare("SELECT count(*) AS n FROM orders").get()
    db.close()
    return n
  }
  assert.equal(count(file), 2)
  assert.equal(count(join(kept, "data/shop.sqlite")), 0)
  assert.equal(readFileSync(join(root, "data/uploads/a.png"), "utf8"), "image")
  assert.match(readFileSync(join(root, ".env"), "utf8"), /first/)
  assert.match(readFileSync(join(kept, ".env"), "utf8"), /second/)

  writeFileSync(join(folder, "data/shop.sqlite"), "not a database")
  assert.throws(() => restore(root, folder, new Date(2000)))
  assert.equal(count(file), 2)
  assert.ok(!existsSync(join(root, "data.restoring")))
  console.log("backup self-test ok")
} finally {
  rmSync(root, { recursive: true, force: true })
}
