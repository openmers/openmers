import { type AppListing, LISTING_FILE } from "@openmers/contract/appCatalog"
import { z } from "zod"
import { type Ask, orNull } from "./github"

export const STORE_REPO = "openmers/apps"
const MAX_OPEN = 5

const sha = z.object({ sha: z.string() })
const request = z.object({
  number: z.number(),
  html_url: z.string(),
  title: z.string(),
  head: z.object({ ref: z.string() }),
})
export type OpenRequest = z.infer<typeof request>

const branchOf = (publisher: string, key: string) => `submit/${publisher.toLowerCase()}/${key}`

/** Requests of a publisher that wait for a person. */
export async function openRequests(ask: Ask, publisher: string): Promise<OpenRequest[]> {
  const all = await ask(`/repos/${STORE_REPO}/pulls?state=open&per_page=100`, z.array(request))
  return all.filter(({ head }) => head.ref.startsWith(branchOf(publisher, "")))
}

export type Submission = {
  key: string
  name: string
  listing: AppListing
  files: Readonly<Record<string, string>>
  commit: string
  /** GitHub account that pressed the button; it may write to the source. */
  login: string
}

/**
 * Puts the app into a branch of the store's repository and asks a person to approve it. Sent again, the same request gets
 * the new files. NULL: too many of this publisher wait already.
 */
export async function submitApp(ask: Ask, app: Submission): Promise<OpenRequest | null> {
  const { publisher, version, source } = app.listing
  const repo = `/repos/${STORE_REPO}`
  const branch = branchOf(publisher, app.key)
  const waiting = await openRequests(ask, publisher)
  const same = waiting.find(({ head }) => head.ref === branch)
  if (!same && waiting.length >= MAX_OPEN) return null
  const post = (body: unknown, method = "POST"): RequestInit => ({
    method,
    body: JSON.stringify(body),
  })

  const main = await ask(`${repo}/git/ref/heads/main`, z.object({ object: sha }))
  const base = await ask(`${repo}/git/commits/${main.object.sha}`, z.object({ tree: sha }))
  const listing = `${JSON.stringify(app.listing, null, 2)}\n`
  const files = { ...app.files, [LISTING_FILE]: listing }
  // the folder is written whole, so a file the author deleted goes too
  const folder = await ask(
    `${repo}/git/trees`,
    sha,
    post({
      tree: Object.entries(files).map(([path, content]) => ({
        path,
        content,
        mode: "100644",
        type: "blob",
      })),
    }),
  )
  const tree = await ask(
    `${repo}/git/trees`,
    sha,
    post({
      base_tree: base.tree.sha,
      tree: [{ path: `apps/${app.key}`, mode: "040000", type: "tree", sha: folder.sha }],
    }),
  )
  const title = `${app.name} ${version}`
  const commit = await ask(
    `${repo}/git/commits`,
    sha,
    post({ message: title, tree: tree.sha, parents: [main.object.sha] }),
  )
  const known = await orNull(ask(`${repo}/git/ref/heads/${branch}`, z.object({ object: sha })))
  if (known) {
    const moved = post({ sha: commit.sha, force: true }, "PATCH")
    await ask(`${repo}/git/refs/heads/${branch}`, z.object({ object: sha }), moved)
  } else {
    const created = post({ ref: `refs/heads/${branch}`, sha: commit.sha })
    await ask(`${repo}/git/refs`, z.object({ object: sha }), created)
  }
  const body = `Sent on apps.openmers.com by @${app.login}, who may write to ${source}.\n\nFiles of commit ${app.commit}.`
  if (same) {
    return ask(`${repo}/pulls/${same.number}`, request, post({ title, body }, "PATCH"))
  }
  return ask(`${repo}/pulls`, request, post({ title, body, head: branch, base: "main" }))
}
