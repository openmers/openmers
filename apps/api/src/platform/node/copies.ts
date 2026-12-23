import { existsSync } from "node:fs"
import { mkdtemp, readdir, rm, statfs } from "node:fs/promises"
import { basename, dirname, join } from "node:path"
import { type Copies, CopyError, LEFT_OUT_OF_COPIES } from "@openmers/core"
import type Database from "better-sqlite3"
import { nodeAtomic, nodeBatch } from "./atomic"
import { openNodeSqlite } from "./sqlite"

/**
 * Copies of the live database in a folder beside it, readable by this user only. SQLite's own backup
 * copies page by page between other work, so the shop goes on meanwhile.
 */
export function nodeCopies(live: Database.Database): Copies {
  const parent = dirname(live.name)
  const prefix = `.${basename(live.name)}-trial-`
  let busy = false

  async function make(folder: string) {
    const file = join(folder, "copy.sqlite")
    await live.backup(file)
    const copy = openNodeSqlite(file)
    try {
      for (const table of LEFT_OUT_OF_COPIES) copy.write.exec(`DELETE FROM "${table}"`)
    } catch (error) {
      copy.close()
      throw error
    }
    return copy
  }

  return {
    async open() {
      if (busy) throw new CopyError("another trial is running; try again in a moment")
      busy = true
      let folder: string | undefined
      const end = async () => {
        if (folder) await rm(folder, { recursive: true, force: true })
        busy = false
      }
      try {
        // what a crash in the middle of a trial left behind
        for (const name of existsSync(parent) ? await readdir(parent) : []) {
          if (name.startsWith(prefix))
            await rm(join(parent, name), { recursive: true, force: true })
        }
        const size = Number(live.pragma("page_count", { simple: true })) * pageSize(live)
        const { bavail, bsize } = await statfs(parent)
        if (bavail * bsize < size * 3) {
          throw new CopyError("there is not enough free disk space for a copy of the shop")
        }
        folder = await mkdtemp(join(parent, prefix))
        const copy = await make(folder)
        return {
          db: copy.db,
          readDb: copy.readDb,
          atomic: nodeAtomic(copy.write),
          batch: nodeBatch(copy.write),
          async close() {
            copy.close()
            await end()
          },
        }
      } catch (error) {
        await end()
        throw error
      }
    },
  }
}

const pageSize = (db: Database.Database) => Number(db.pragma("page_size", { simple: true }))
