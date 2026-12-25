import { isAppFile } from "@openmers/contract/appFiles"
import type { StoreAppSource } from "@openmers/db"
import { MAX_APP_BYTES } from "./files"
import { MANIFEST_FILE } from "./manifest"
import { readTar } from "./tar"
import { StoreAppError } from "./types"

/** Where an app lives on GitHub; `ref` NULL means the default branch, `folder` is empty for the root. */
export type AppPlace = Omit<StoreAppSource, "commit">

const ADDRESS =
  /^(?:(?:https?:\/\/)?(?:www\.)?github\.com\/)?([A-Za-z0-9][A-Za-z0-9-]{0,38}\/[\w.-]{1,100}?)(?:\.git)?(?:\/tree\/([^/]+)(?:\/(.+))?)?\/?$/
const MAX_ARCHIVE_BYTES = 100 * 1024 * 1024
const TIMEOUT_MS = 30_000

/** Reads a pasted address: `owner/name`, a link to the repository, or one to a branch, tag or folder of it. */
export function readAddress(address: string): AppPlace {
  const wrong = () =>
    new StoreAppError(
      "INVALID_INPUT",
      "not a GitHub address; use https://github.com/owner/name, or the link of a branch or folder in it",
    )
  let text: string
  try {
    text = decodeURIComponent(address.trim().replace(/[?#].*$/, ""))
  } catch {
    throw wrong()
  }
  const [, repo, ref, rest] = ADDRESS.exec(text) ?? []
  const folder = (rest ?? "").replace(/\/+$/, "")
  const parts = [...(repo ?? "").split("/"), ref ?? "x", ...folder.split("/")]
  if (!repo || parts.some((part) => part === "." || part === "..")) throw wrong()
  return { repo, ref: ref ?? null, folder }
}

/** The key an app gets from its folder, or from its repository. */
export const keyOf = ({ repo, folder }: AppPlace) =>
  (folder || repo)
    .split("/")
    .at(-1)
    ?.toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") ?? ""

const answered = (status: number, { repo, ref }: AppPlace) => {
  if (status === 404) {
    const at = ref ? ` with a branch or tag ${ref}` : ""
    return new StoreAppError("NOT_FOUND", `GitHub has no public repository ${repo}${at}`)
  }
  return new StoreAppError("UNREACHABLE", `GitHub answered ${status}; try again later`)
}

/**
 * The app's files as they are on GitHub now, with their commit. Taken from the archive of the repository, which
 * unlike GitHub's API has no hourly limit per address: on Cloudflare many shops share one.
 */
export async function readGithubApp(
  place: AppPlace,
  load: typeof fetch,
): Promise<{ source: StoreAppSource; files: Record<string, string> }> {
  const { repo, ref, folder } = place
  const url = `https://codeload.github.com/${repo}/tar.gz/${encodeURIComponent(ref ?? "HEAD")}`
  // the archive puts everything into one folder of its own
  const nameOf = (path: string) => path.slice(path.indexOf("/") + 1)
  const start = folder && `${folder}/`
  const manifests: string[] = []
  let bytes = 0
  const wants = (path: string, size: number) => {
    const name = nameOf(path)
    if (`/${name}`.endsWith(`/${MANIFEST_FILE}`)) {
      manifests.push(name.slice(0, -MANIFEST_FILE.length).replace(/\/$/, ""))
    }
    if (!name.startsWith(start) || !isAppFile(name.slice(start.length))) return false
    bytes += size
    return bytes <= MAX_APP_BYTES
  }
  let archive: Awaited<ReturnType<typeof readTar>>
  try {
    const answer = await load(url, { signal: AbortSignal.timeout(TIMEOUT_MS) })
    if (!answer.ok || !answer.body) throw answered(answer.status, place)
    const plain = answer.body.pipeThrough(
      new DecompressionStream("gzip") as ReadableWritablePair<Uint8Array, Uint8Array>,
    )
    archive = await readTar(plain, wants, MAX_ARCHIVE_BYTES)
  } catch (error) {
    if (error instanceof StoreAppError) throw error
    if (error instanceof RangeError) {
      throw new StoreAppError(
        "INVALID_INPUT",
        "the repository is too large; give the app one of its own",
      )
    }
    throw new StoreAppError("UNREACHABLE", "GitHub could not be read; try again later")
  }
  const { comment, files } = archive
  if (!comment) throw new StoreAppError("UNREACHABLE", "GitHub sent no commit; try again later")
  if (!manifests.includes(folder)) throw noManifest(manifests)
  if (bytes > MAX_APP_BYTES) {
    throw new StoreAppError("INVALID_INPUT", `the files are ${bytes} bytes; ${MAX_APP_BYTES} fit`)
  }
  return {
    source: { ...place, commit: comment },
    files: Object.fromEntries(
      [...files].map(([path, text]) => [nameOf(path).slice(start.length), text]),
    ),
  }
}

/** Two are enough of a hint, and the panel shows no reason longer than one line. */
const noManifest = (elsewhere: readonly string[]) =>
  new StoreAppError(
    "INVALID_INPUT",
    elsewhere.length > 0
      ? `there is no ${MANIFEST_FILE} here; use the link of a folder that has one: ${elsewhere.slice(0, 2).join(", ")}`
      : `there is no ${MANIFEST_FILE} in it, so it is not an app for Openmers`,
  )
