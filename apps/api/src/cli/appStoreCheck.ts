#!/usr/bin/env node
import { appendFileSync, lstatSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import {
  type AppListing,
  catalogKey,
  filesDigest,
  isNewer,
  LISTING_FILE,
  listingSchema,
} from "@openmers/contract/appCatalog"
import { isAppFile } from "@openmers/contract/appFiles"
import {
  MAX_APP_BYTES,
  MAX_APP_FILES,
  moreRights,
  parseManifest,
  type StoreAppManifest,
} from "@openmers/core"
import { codeProblems } from "../admin/storeApps/check"
import { uiProblems } from "../admin/storeApps/uiProblems"

// Run by github.com/openmers/apps on every pull request: reads the files as text and never runs one of them.

type Folder = { files: Record<string, string>; listing: AppListing | null; problems: string[] }

function walk(dir: string, under = ""): string[] {
  return readdirSync(join(dir, under), { withFileTypes: true }).flatMap((entry) => {
    const name = under ? `${under}/${entry.name}` : entry.name
    return entry.isDirectory() ? walk(dir, name) : [name]
  })
}

function readFolder(dir: string): Folder {
  const problems: string[] = []
  const files: Record<string, string> = {}
  let bytes = 0
  for (const name of walk(dir)) {
    if (name === LISTING_FILE || name === "README.md") continue
    const stat = lstatSync(join(dir, name))
    if (!stat.isFile() || !isAppFile(name)) {
      problems.push(`${name} is not a file of an app; take it out`)
      continue
    }
    bytes += stat.size
    if (bytes <= MAX_APP_BYTES) files[name] = readFileSync(join(dir, name), "utf8")
  }
  if (bytes > MAX_APP_BYTES) problems.push(`the files are ${bytes} bytes; ${MAX_APP_BYTES} fit`)
  if (Object.keys(files).length > MAX_APP_FILES) {
    problems.push(`an app has at most ${MAX_APP_FILES} files`)
  }
  let listing: AppListing | null = null
  try {
    const parsed = listingSchema.safeParse(
      JSON.parse(readFileSync(join(dir, LISTING_FILE), "utf8")),
    )
    if (parsed.success) listing = parsed.data
    else {
      for (const { path, message } of parsed.error.issues) {
        problems.push(`${LISTING_FILE} at ${path.join(".") || "(root)"}: ${message}`)
      }
    }
  } catch {
    problems.push(`${LISTING_FILE} is missing or not valid JSON`)
  }
  return { files, listing, problems }
}

const folders = (root: string) =>
  readdirSync(join(root, "apps"), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)

const manifestOf = (files: Record<string, string>): StoreAppManifest | null => {
  try {
    return parseManifest(files["app.json"] ?? "", Object.keys(files))
  } catch {
    return null
  }
}

/** Addresses of the store itself. */
const RESERVED = ["tr", "en", "files", "assets", "publish"]

/** What a person should look at before approving, in plain words. */
function summary(key: string, now: Folder, before: Folder | null): string {
  const manifest = manifestOf(now.files)
  const old = before && manifestOf(before.files)
  if (!manifest || !now.listing) return `### ${key}\nCannot be read, see the problems.`
  const marked = (list: string[], had: string[] | undefined) =>
    list.map((item) => (had && !had.includes(item) ? `**${item} (new)**` : item)).join(", ") ||
    "nothing"
  const hosts = (from: StoreAppManifest) => from.services.map(({ host }) => host)
  const buyers = [
    manifest.buyers.orderInfo && "write lines on orders",
    manifest.buyers.mail && "send e-mail to buyers",
    manifest.buyers.credit && "give store credit",
  ].filter((text) => typeof text === "string")
  return [
    `### ${manifest.name} (${key}) ${before ? `${before.listing?.version} → ` : "new, "}${now.listing.version}`,
    `- By ${now.listing.publisher}, ${now.listing.source}, ${now.listing.license}`,
    `- May use: ${marked(manifest.permissions, old?.permissions)}`,
    `- Sends data to: ${marked(hosts(manifest), old ? hosts(old) : undefined)}`,
    `- Buyers: ${buyers.join(", ") || "nothing"}`,
    `- Visitors of the shop can run: ${manifest.storefront?.functions.join(", ") || "nothing"}`,
    manifest.sms
      ? `- ${marked(["Sends the shop's text messages"], old?.sms || !old ? undefined : [])}`
      : "",
    now.listing.withdrawn ? `- **Withdrawn:** ${now.listing.withdrawn}` : "",
  ]
    .filter(Boolean)
    .join("\n")
}

/** A new version by the same publisher that may do nothing its approved one could not. */
function isPlainUpdate(now: Folder, before: Folder | null): boolean {
  const [had, has] = [before && manifestOf(before.files), manifestOf(now.files)]
  if (!had || !has || !before?.listing || !now.listing) return false
  const kept = (["publisher", "source", "withdrawn"] as const).every(
    (field) => now.listing?.[field] === before.listing?.[field],
  )
  return (
    kept &&
    isNewer(now.listing.version, before.listing.version) &&
    moreRights(had, has).length === 0
  )
}

/**
 * Checks every app under `root`; against `base`, the approved state, also what a change may do: only its publisher sends
 * a new version, and other files need a higher number. `author` opened the request; maintainers may do both.
 */
export async function checkAppStore(input: {
  root: string
  base?: string
  author?: string
  maintainers?: readonly string[]
  /** `updatesOnly`: nothing but new versions that may do what the approved ones could, so nobody has to approve them. */
}): Promise<{ problems: string[]; report: string; updatesOnly: boolean }> {
  const { root, base, author } = input
  const known = base ? folders(base) : []
  const trusted = !author || (input.maintainers ?? []).includes(author)
  const problems: string[] = []
  const changed: string[] = []
  const plain: boolean[] = []
  const now = folders(root)
  for (const key of now) {
    const folder = readFolder(join(root, "apps", key))
    const { files, listing } = folder
    const before = base && known.includes(key) ? readFolder(join(base, "apps", key)) : null
    const own = [...folder.problems, ...codeProblems(files), ...uiProblems(files)]
    if (RESERVED.includes(key)) own.push("this name is taken by the store itself")
    if (!catalogKey.safeParse(key).success) own.push("the folder name needs 2-40 of a-z, 0-9, -")
    const same = before && (await filesDigest(files)) === (await filesDigest(before.files))
    const touched = !same || JSON.stringify(listing) !== JSON.stringify(before?.listing)
    if (listing && before?.listing && !same && !isNewer(listing.version, before.listing.version)) {
      own.push(`its files changed, so its version has to be above ${before.listing.version}`)
    }
    const owner = before?.listing?.publisher ?? listing?.publisher
    if (touched && !trusted && owner?.toLowerCase() !== author?.toLowerCase()) {
      own.push(`only ${owner} may send this app, not ${author}`)
    }
    if (touched && base) {
      changed.push(summary(key, folder, before))
      plain.push(isPlainUpdate(folder, before))
    }
    problems.push(...own.map((problem) => `${key}: ${problem}`))
  }
  const gone = known.filter((key) => !now.includes(key))
  if (!trusted) {
    problems.push(...gone.map((key) => `${key}: only a maintainer takes an app out`))
  }
  return {
    problems,
    report: changed.join("\n\n") || "No app changed.",
    updatesOnly:
      problems.length === 0 && gone.length === 0 && plain.length > 0 && plain.every(Boolean),
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [root = ".", base] = process.argv.slice(2)
  const { problems, report, updatesOnly } = await checkAppStore({
    root,
    base,
    author: process.env.PR_AUTHOR,
    maintainers: process.env.MAINTAINERS?.split(","),
  })
  console.log(report)
  if (problems.length > 0)
    console.log(`\n### Problems\n${problems.map((p) => `- ${p}`).join("\n")}`)
  else console.log("\nNo problems found.")
  if (updatesOnly) console.log("\nOnly new versions that ask for nothing new: no approval needed.")
  const { GITHUB_OUTPUT } = process.env
  if (GITHUB_OUTPUT) appendFileSync(GITHUB_OUTPUT, `updates-only=${updatesOnly}\n`)
  process.exit(problems.length > 0 ? 1 : 0)
}
