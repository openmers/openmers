import { APP_LIBRARIES, isAppLibrary } from "@openmers/contract/appLibraries"
import {
  type DraftReview,
  type StoreAppCode,
  type StoreAppManifest,
  storefrontFile,
} from "@openmers/core"
import { transform } from "sucrase"
import type { AdminRouteMeta } from "../../rpc/adminRoute"
import { BUYER_CALLS } from "./toBuyer"

const PAGE_FILE = /\.(tsx|jsx|ts)$/
const RUN_FILE = /\.js$/

/** What a page may import beside its own files; the frame it is shown in provides these. */
const PAGE_IMPORTS = new Set([
  "react",
  "react/jsx-runtime",
  "@openmers/ui",
  "@openmers/ui/icons",
  "@openmers/app",
])

/** The page's files as scripts that call `require`, by their original names. */
export function compilePage(files: Readonly<Record<string, string>>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(files)
      .filter(([name]) => PAGE_FILE.test(name))
      .map(([name, text]) => [
        name,
        transform(text, {
          transforms: ["typescript", "jsx", "imports"],
          jsxRuntime: "automatic",
          production: true,
          filePath: name,
        }).code,
      ]),
  )
}

const REQUIRE = /\brequire\((['"])(.+?)\1\)/g

/** The file an import points to. The frame resolves names the same way. */
function resolves(from: string, target: string, names: readonly string[]): string | undefined {
  const { pathname } = new URL(target, `http://app/${from}`)
  const path = pathname.slice(1)
  return ["", ".tsx", ".ts", ".jsx"].map((end) => path + end).find((name) => names.includes(name))
}

function importProblems(name: string, code: string, names: readonly string[]): string[] {
  return [...code.matchAll(REQUIRE)].flatMap(([, , target = ""]) => {
    if (target.startsWith(".")) {
      return resolves(name, target, names) ? [] : [`${name}: no file for import "${target}"`]
    }
    const known = [...PAGE_IMPORTS, ...Object.keys(APP_LIBRARIES)]
      .filter((entry) => entry !== "react/jsx-runtime")
      .join(", ")
    return PAGE_IMPORTS.has(target) || isAppLibrary(target)
      ? []
      : [`${name}: "${target}" is not available; use ${known}`]
  })
}

type Routes = ReadonlyMap<string, AdminRouteMeta>
const CALL = /\bstore\(\s*(["'`])([A-Za-z]+(?:\.[A-Za-z]+)+)\1/g

/** Calls to the shop that this version does not have, or that the manifest does not ask a right for. */
function callProblems(
  files: Readonly<Record<string, string>>,
  manifest: StoreAppManifest,
  routes: Routes,
) {
  const problems = new Set<string>()
  for (const [name, text] of Object.entries(files)) {
    if (!RUN_FILE.test(name)) continue
    for (const [, , path = ""] of text.matchAll(CALL)) {
      if (path.startsWith("records.") || BUYER_CALLS.has(path)) continue
      const route = routes.get(`POST /admin/${path.replaceAll(".", "/")}`)
      if (!route?.agentTool) problems.add(`${name}: the shop has no call ${path}`)
      else if (!manifest.permissions.includes(route.access)) {
        problems.add(`${name}: ${path} needs "${route.access}" in app.json permissions`)
      }
    }
  }
  return [...problems]
}

/** A page puts files into the media library only when the manifest a person reviewed says so. */
function uploadProblems(
  files: Readonly<Record<string, string>>,
  { permissions }: StoreAppManifest,
) {
  if (permissions.includes("media:write")) return []
  return Object.entries(files)
    .filter(([name, text]) => PAGE_FILE.test(name) && /\bshop\s*\.\s*upload\b/.test(text))
    .map(([name]) => `${name}: shop.upload needs "media:write" in app.json permissions`)
}

/** Everything that keeps an app from working, found without running it. */
export function draftProblems(
  review: Pick<DraftReview, "problem" | "files" | "manifest">,
  routes: Routes,
): string[] {
  const problems = review.problem === null ? [] : [review.problem]
  if (review.manifest) {
    problems.push(...callProblems(review.files, review.manifest, routes))
    problems.push(...uploadProblems(review.files, review.manifest))
  }
  const pageFiles = Object.keys(review.files).filter((name) => PAGE_FILE.test(name))
  for (const [name, text] of Object.entries(review.files)) {
    try {
      if (RUN_FILE.test(name)) transform(text, { transforms: [], filePath: name })
      if (!PAGE_FILE.test(name)) continue
      const code = compilePage({ [name]: text })[name] ?? ""
      problems.push(...importProblems(name, code, pageFiles))
    } catch (error) {
      const message = error instanceof Error ? error.message : "cannot be read"
      problems.push(message.includes(name) ? message : `${name}: ${message}`)
    }
  }
  return problems
}

/** HTML that `@openmers/ui` has its own piece for. */
const OWN_PIECE: Record<string, string> = {
  button: "Button",
  input: "Input, Checkbox or Switch",
  select: "Select",
  textarea: "Textarea",
  table: "Table",
  dialog: "FocusModal or prompt",
  h1: "Heading",
  h2: "Heading",
  h3: "Heading",
  style: "Tailwind classes",
}
const ELEMENT = /\b(?:jsxs?|createElement)(?:\.call)?\(\s*(?:void 0,\s*)?(['"])([a-z][a-z0-9]*)\1/g

/**
 * Pages that build their own controls instead of taking those of `@openmers/ui`. Asked of drafts only: a live
 * app from before this rule goes on working.
 */
export function uiProblems(files: Readonly<Record<string, string>>): string[] {
  return Object.keys(files)
    .filter((name) => PAGE_FILE.test(name))
    .flatMap((name) => {
      let code: string
      try {
        code = compilePage({ [name]: files[name] ?? "" })[name] ?? ""
      } catch {
        return [] // `draftProblems` says why
      }
      const used = new Set([...code.matchAll(ELEMENT)].map(([, , tag = ""]) => tag))
      return [...used]
        .filter((tag) => Object.hasOwn(OWN_PIECE, tag))
        .map((tag) => `${name}: use ${OWN_PIECE[tag]} of @openmers/ui instead of <${tag}>`)
    })
}

/** A view's script with every file it imports, and no other: the rest of an app is not for visitors. */
export function viewCode(files: Readonly<Record<string, string>>, entry: string) {
  const all = compilePage(files)
  const modules: Record<string, string> = {}
  const add = (name: string) => {
    if (Object.hasOwn(modules, name)) return
    const code = all[name] ?? ""
    modules[name] = code
    for (const [, , target = ""] of code.matchAll(REQUIRE)) {
      const file = target.startsWith(".") ? resolves(name, target, Object.keys(all)) : undefined
      if (file) add(file)
    }
  }
  add(entry)
  return { entry, modules }
}

/** The admin page of an app, or one of its views in the shop. */
export function pageOf({ manifest, files, revision, draftId }: StoreAppCode, view?: string) {
  const entry = view ? storefrontFile(manifest, view) : manifest.page?.file
  if (!entry) return null
  const uploads = draftId === 0 && !view && manifest.permissions.includes("media:write")
  return { name: manifest.name, revision, uploads, ...viewCode(files, entry) }
}
