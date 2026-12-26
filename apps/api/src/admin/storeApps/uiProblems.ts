import { isAppLibrary, SHOP_LIBRARIES } from "@openmers/contract/appLibraries"
import { MANIFEST_FILE, parseManifest } from "@openmers/core"
import { compileFile, PAGE_FILE, REQUIRE, shopFiles } from "./compile"

/** HTML that `@openmers/ui` has its own piece for. */
const ADMIN_PIECE: Record<string, string> = {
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
/** The same for `@openmers/shop-ui`, the shadcn/ui parts of the theme; it has none for headings. */
const SHOP_PIECE: Record<string, string> = {
  button: "Button",
  input: "Input, Checkbox or Switch",
  select: "NativeSelect or Select",
  textarea: "Textarea",
  table: "Table",
  style: "Tailwind classes",
}
/** What code apart from the page does not have. */
const PAGE_ONLY = /(?<![\w$.])(window|document|localStorage|sessionStorage|navigator)\s*\./g
const ELEMENT = /\b(?:jsxs?|createElement)(?:\.call)?\(\s*(?:void 0,\s*)?(['"])([a-z][a-z0-9]*)\1/g

/** What works in the admin's frame and not in the shop, where a view's code never touches the page. */
function apartProblems(name: string, code: string, imports: ReadonlySet<string | undefined>) {
  const names = new Set([...code.matchAll(PAGE_ONLY)].map(([, word = ""]) => word))
  return [
    ...[...imports]
      .filter((target = "") => isAppLibrary(target) && !SHOP_LIBRARIES.includes(target))
      .map((target) => `${name}: ${target} works in the admin only, not in what visitors see`),
    ...[...names].map((word) => `${name}: there is no ${word} in what visitors see`),
  ]
}

function inShop(files: Readonly<Record<string, string>>): ReadonlySet<string> {
  try {
    const manifest = parseManifest(files[MANIFEST_FILE] ?? "", Object.keys(files))
    return shopFiles(files, manifest)
  } catch {
    return new Set() // `draftProblems` says why
  }
}

/**
 * Pages that build their own controls instead of taking those of the kit, or take them from the wrong one: staff see
 * the admin's, visitors those of the theme. Asked of drafts only: a live app from before this rule goes on working.
 */
export function uiProblems(files: Readonly<Record<string, string>>): string[] {
  const shop = inShop(files)
  return Object.keys(files)
    .filter((name) => PAGE_FILE.test(name))
    .flatMap((name) => {
      let code: string
      try {
        code = compileFile(name, files[name] ?? "")
      } catch {
        return [] // `draftProblems` says why
      }
      const [kit, other, pieces, who] = shop.has(name)
        ? (["@openmers/shop-ui", "@openmers/ui", SHOP_PIECE, "visitors"] as const)
        : (["@openmers/ui", "@openmers/shop-ui", ADMIN_PIECE, "staff"] as const)
      const imports = new Set([...code.matchAll(REQUIRE)].map(([, , target]) => target))
      const used = new Set([...code.matchAll(ELEMENT)].map(([, , tag = ""]) => tag))
      return [
        ...(shop.has(name) ? apartProblems(name, code, imports) : []),
        ...(imports.has(other)
          ? [`${name}: ${who} see it, so use ${kit} instead of ${other}`]
          : []),
        ...[...used]
          .filter((tag) => Object.hasOwn(pieces, tag))
          .map((tag) => `${name}: use ${pieces[tag]} of ${kit} instead of <${tag}>`),
      ]
    })
}
