import { storeAppFiles } from "@openmers/db"
import { inArray } from "drizzle-orm"
import type { Platform } from "../../platform"
import type { AtomicStatement } from "../../platform/atomic"
import { hashToken } from "../ids"
import { FILE_NAME } from "./manifest"
import { type FileMap, StoreAppError } from "./types"

export const MAX_APP_FILES = 50
/** All files of one app together, in bytes. */
export const MAX_APP_BYTES = 512 * 1024

const bytes = (text: string) => new TextEncoder().encode(text).length

/** Texts of the files, by name. */
export async function readFiles(
  p: Pick<Platform, "db">,
  files: FileMap,
): Promise<Record<string, string>> {
  const hashes = [...new Set(Object.values(files))]
  const rows = hashes.length
    ? await p.db.select().from(storeAppFiles).where(inArray(storeAppFiles.hash, hashes))
    : []
  const texts = new Map(rows.map((row) => [row.hash, row.content]))
  return Object.fromEntries(
    Object.entries(files).map(([name, hash]) => {
      const text = texts.get(hash)
      if (text === undefined) throw new Error(`store app file is missing: ${name}`)
      return [name, text]
    }),
  )
}

/** The file map after `changes` (`null` removes a file), and the statements that store new texts. */
export async function changeFiles(
  p: Pick<Platform, "db">,
  current: FileMap,
  changes: Readonly<Record<string, string | null>>,
  now: number,
): Promise<{ files: FileMap; store: AtomicStatement[] }> {
  const texts = await readFiles(p, current)
  const files = { ...current }
  const store: AtomicStatement[] = []
  for (const [name, content] of Object.entries(changes)) {
    if (!FILE_NAME.test(name)) throw new StoreAppError("INVALID_INPUT", `bad file name: ${name}`)
    if (content === null) {
      delete files[name]
      delete texts[name]
      continue
    }
    const hash = await hashToken(content)
    files[name] = hash
    texts[name] = content
    // shortcut: texts no draft or version uses any more stay; sweep them if the table ever matters.
    store.push(
      p.db
        .insert(storeAppFiles)
        .values({ hash, content, createdAt: now })
        .onConflictDoNothing()
        .toSQL(),
    )
  }
  if (Object.keys(files).length > MAX_APP_FILES) {
    throw new StoreAppError("INVALID_INPUT", `an app has at most ${MAX_APP_FILES} files`)
  }
  const total = Object.values(texts).reduce((sum, text) => sum + bytes(text), 0)
  if (total > MAX_APP_BYTES) {
    throw new StoreAppError("INVALID_INPUT", `the files are ${total} bytes; ${MAX_APP_BYTES} fit`)
  }
  return { files, store }
}
