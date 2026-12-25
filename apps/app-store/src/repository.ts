import { LISTING_FILE } from "@openmers/contract/appCatalog"
import { isAppFile } from "@openmers/contract/appFiles"
import { z } from "zod"
import { type Ask, github, type Load, orNull, readArchive } from "./github"
import { readTar } from "./tar"

const MAX_ARCHIVE_BYTES = 100 * 1024 * 1024
/** Of one app; the same limit a shop has. */
export const MAX_APP_BYTES = 512 * 1024

const repository = z.object({
  full_name: z.string(),
  private: z.boolean(),
  default_branch: z.string(),
  html_url: z.string(),
  owner: z.object({ login: z.string() }),
  license: z.object({ spdx_id: z.string().nullable() }).nullish(),
  permissions: z.object({ push: z.boolean() }).optional(),
})
export type Repository = z.infer<typeof repository>

/** The repositories the visitor gave this site, and may write to themselves. */
export async function listRepositories(ask: Ask): Promise<Repository[]> {
  const { installations } = await ask(
    "/user/installations?per_page=100",
    z.object({ installations: z.array(z.object({ id: z.number() })) }),
  )
  // shortcut: a hundred repositories of each account, add pages when someone gives more
  const lists = await Promise.all(
    installations.map(({ id }) =>
      ask(
        `/user/installations/${id}/repositories?per_page=100`,
        z.object({ repositories: z.array(repository) }),
      ),
    ),
  )
  return lists
    .flatMap(({ repositories }) => repositories)
    .filter(({ permissions }) => permissions?.push)
    .sort((a, b) => a.full_name.localeCompare(b.full_name, "en"))
}

/** NULL unless the visitor gave this site exactly this repository. */
export const findRepository = async (ask: Ask, name: string) =>
  (await listRepositories(ask)).find(({ full_name }) => full_name === name) ?? null

export type AppFolder = { folder: string; files: Record<string, string>; bytes: number }

/** Every folder of the repository with an `app.json`, and the files of the app in it. */
export async function readApps(load: Load, token: string, repo: Repository) {
  const ask = github(load, token)
  const head = await orNull(
    ask(
      `/repos/${repo.full_name}/commits/${encodeURIComponent(repo.default_branch)}`,
      z.object({ sha: z.string().regex(/^[0-9a-f]{40}$/) }),
    ),
  )
  if (!head) return null
  let kept = 0
  const { files } = await readTar(
    await readArchive(load, token, repo.full_name, head.sha),
    (path, bytes) => {
      if (!isAppFile(path.slice(path.indexOf("/") + 1)) || bytes > MAX_APP_BYTES) return false
      kept += bytes
      return kept <= 20 * MAX_APP_BYTES
    },
    MAX_ARCHIVE_BYTES,
  )
  const all = [...files].map(([path, text]) => [path.slice(path.indexOf("/") + 1), text] as const)
  const apps = all
    .filter(([name]) => name === "app.json" || name.endsWith("/app.json"))
    .map(([name]): AppFolder => {
      const folder = name.slice(0, -"app.json".length)
      const own = all
        .filter(([file]) => file.startsWith(folder))
        .map(([file, text]) => [file.slice(folder.length), text] as const)
      const bytes = own.reduce((sum, [, text]) => sum + new TextEncoder().encode(text).length, 0)
      return { folder: folder.replace(/\/$/, ""), files: Object.fromEntries(own), bytes }
    })
  return { commit: head.sha, apps }
}

/** What the author already wrote about the app beside it, as far as it can be read. */
export function readDraftListing(app: AppFolder): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(app.files[LISTING_FILE] ?? "{}")
    return value && typeof value === "object" ? (value as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}
