import type { DraftReview, StoreAppManifest } from "@openmers/core"
import { transform } from "sucrase"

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

/** The file an import points to, or `null`. The frame resolves names the same way. */
function resolves(from: string, target: string, names: readonly string[]): boolean {
  const { pathname } = new URL(target, `http://app/${from}`)
  const path = pathname.slice(1)
  return ["", ".tsx", ".ts", ".jsx"].some((end) => names.includes(path + end))
}

function importProblems(name: string, code: string, names: readonly string[]): string[] {
  return [...code.matchAll(/\brequire\((['"])(.+?)\1\)/g)].flatMap(([, , target = ""]) => {
    if (target.startsWith(".")) {
      return resolves(name, target, names) ? [] : [`${name}: no file for import "${target}"`]
    }
    const known = [...PAGE_IMPORTS].filter((entry) => entry !== "react/jsx-runtime").join(", ")
    return PAGE_IMPORTS.has(target) ? [] : [`${name}: "${target}" is not available; use ${known}`]
  })
}

/** Everything that keeps a draft from working, found without running it. */
export function draftProblems(review: Pick<DraftReview, "problem" | "files">): string[] {
  const problems = review.problem === null ? [] : [review.problem]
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

export function pageOf(app: { manifest: StoreAppManifest; files: Record<string, string> }) {
  const entry = app.manifest.page?.file
  return entry ? { name: app.manifest.name, entry, modules: compilePage(app.files) } : null
}
