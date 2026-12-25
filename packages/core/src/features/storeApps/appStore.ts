import {
  type CatalogApp,
  catalogFilesSchema,
  catalogSchema,
  filesDigest,
} from "@openmers/contract/appCatalog"
import { APP_STORE_URL } from "@openmers/contract/appFiles"
import type { z } from "zod"
import { StoreAppError } from "./types"

const TIMEOUT_MS = 15_000
/** Far above the files of one app and a list of thousands. */
const MAX_BYTES = 8 * 1024 * 1024

async function ask<T>(path: string, schema: z.ZodType<T>, load: typeof fetch): Promise<T> {
  const silent = () => new StoreAppError("UNREACHABLE", "the app store does not answer")
  let body: unknown
  try {
    const answer = await load(`${APP_STORE_URL}${path}`, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      // the store never redirects, and nothing else may answer for it
      redirect: "manual",
    })
    if (!answer.ok || Number(answer.headers.get("content-length") ?? 0) > MAX_BYTES) throw silent()
    body = await answer.json()
  } catch {
    throw silent()
  }
  const parsed = schema.safeParse(body)
  if (!parsed.success) throw silent()
  return parsed.data
}

/** Every app of the store as it is approved now, withdrawn ones too. */
export const readCatalog = async (load: typeof fetch): Promise<CatalogApp[]> =>
  (await ask("/index.json", catalogSchema, load)).apps

/** The approved files of an app; anything else than what the list names is refused. */
export async function readCatalogFiles(
  app: CatalogApp,
  load: typeof fetch,
): Promise<Record<string, string>> {
  const { files } = await ask(`/files/${app.key}/${app.digest}.json`, catalogFilesSchema, load)
  if ((await filesDigest(files)) !== app.digest) {
    throw new StoreAppError("UNREACHABLE", "the app store sent other files than were approved")
  }
  return files
}
