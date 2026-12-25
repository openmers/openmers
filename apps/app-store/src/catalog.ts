import {
  type CatalogApp,
  catalogAppSchema,
  filesDigest,
  LISTING_FILE,
  listingSchema,
} from "@openmers/contract/appCatalog"
import { isAppFile } from "@openmers/contract/appFiles"
import { DEFAULT_APP_ICON } from "@openmers/contract/appIcon"
import { z } from "zod"
import { readTar } from "./tar"

const ARCHIVE = "https://codeload.github.com/openmers/apps/tar.gz/main"
const FRESH_MS = 5 * 60_000
const MAX_ARCHIVE_BYTES = 100 * 1024 * 1024
/** Of one file; the check of a pull request holds an app below this in all. */
const MAX_FILE_BYTES = 512 * 1024

export type StoreEntry = { app: CatalogApp; files: Record<string, string> }

/** What the list shows of `app.json`; the check of the pull request read all of it. */
const manifestSchema = z.object({
  name: z.string().trim().min(1).max(60),
  icon: z.unknown().optional(),
  permissions: z.array(z.string()).default([]),
  services: z.array(z.object({ host: z.string() })).default([]),
})

/** NULL when it is not an `app.json` at all; what exactly is wrong with one says the check. */
export function readManifest(text: string) {
  try {
    return manifestSchema.parse(JSON.parse(text))
  } catch {
    return null
  }
}

async function readEntry(key: string, all: Map<string, string>): Promise<StoreEntry> {
  const listing = listingSchema.parse(JSON.parse(all.get(LISTING_FILE) ?? ""))
  const files = Object.fromEntries([...all].filter(([name]) => name !== LISTING_FILE))
  const manifest = manifestSchema.parse(JSON.parse(files["app.json"] ?? ""))
  const app = catalogAppSchema.parse({
    key,
    ...listing,
    withdrawn: listing.withdrawn ?? null,
    name: manifest.name,
    icon: manifest.icon ?? DEFAULT_APP_ICON,
    permissions: manifest.permissions,
    services: [...new Set(manifest.services.map(({ host }) => host))],
    digest: await filesDigest(files),
  })
  return { app, files }
}

/** Reads every approved app: the folders under `apps/` of the repository's main branch. */
export async function readStore(load: typeof fetch): Promise<StoreEntry[]> {
  const answer = await load(ARCHIVE, { signal: AbortSignal.timeout(20_000) })
  if (!answer.ok || !answer.body) throw new Error(`GitHub answered ${answer.status}`)
  const plain = answer.body.pipeThrough(
    new DecompressionStream("gzip") as ReadableWritablePair<Uint8Array, Uint8Array>,
  )
  const inApp = /^[^/]+\/apps\/([^/]+)\/(.+)$/
  const wants = (path: string, bytes: number) =>
    bytes <= MAX_FILE_BYTES && isAppFile(inApp.exec(path)?.[2] ?? "")
  const { files } = await readTar(plain, wants, MAX_ARCHIVE_BYTES)
  const apps = new Map<string, Map<string, string>>()
  for (const [path, text] of files) {
    const [, key = "", name = ""] = inApp.exec(path) ?? []
    apps.set(key, (apps.get(key) ?? new Map()).set(name, text))
  }
  const entries: StoreEntry[] = []
  for (const [key, all] of apps) {
    try {
      entries.push(await readEntry(key, all))
    } catch (error) {
      // one bad folder must not empty the store
      console.error(`${key} is left out`, error)
    }
  }
  return entries.sort((a, b) => a.app.name.localeCompare(b.app.name, "en"))
}

/** Keeps the list for five minutes, and goes on with the last one while GitHub does not answer. */
export function cachedStore(load: typeof fetch) {
  let last: { at: number; entries: StoreEntry[] } | undefined
  return async (now: number): Promise<StoreEntry[]> => {
    if (last && now - last.at < FRESH_MS) return last.entries
    try {
      last = { at: now, entries: await readStore(load) }
    } catch (error) {
      if (!last) throw error
      console.error("the list could not be renewed", error)
    }
    return last.entries
  }
}
