import { spawn } from "node:child_process"
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"

// What a package exports, read from the declarations the compiler writes; `docs-code.ts` and `docs-ui.ts` print it.

const root = join(import.meta.dirname, "..")

export type Kind = "function" | "type" | "const" | "class"
export type Declared = {
  from: string
  name: string
  kind: Kind
  doc: string
  code: string
  exported: boolean
}
type File = { own: Map<string, Declared>; lines: string[] }

/** Writes the declarations of the packages into a folder of its own, gives it to `use` and removes it. */
export async function withDeclarations(packages: string[], use: (dir: string) => Promise<void>) {
  const dir = mkdtempSync(join(tmpdir(), "openmers-declarations-"))
  const emit = (name: string) =>
    new Promise<void>((done, fail) => {
      const flags = "--noEmit false --declaration --emitDeclarationOnly --rootDir".split(" ")
      const child = spawn(
        join(root, "node_modules/.bin/tsc"),
        ["-p", ".", ...flags, root, "--outDir", dir],
        { cwd: join(root, "packages", name), stdio: "ignore" },
      )
      child.on("error", fail)
      // Types that cannot be named are reported in test files; `pnpm typecheck` finds real errors.
      child.on("close", () => done())
    })
  try {
    await Promise.all(packages.map(emit))
    await use(join(dir, "packages"))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

const KINDS = { function: "function", const: "const", let: "const", class: "class" } as const
const DECLARES =
  /^(export )?(?:declare )?(?:abstract )?(function|const|let|class|type|interface|enum) ([\w$]+)/

const files = new Map<string, File>()
function read(path: string): File {
  const known = files.get(path)
  if (known) return known
  const own = new Map<string, Declared>()
  const statements: string[] = []
  let doc: string[] = []
  let current: string[] = []
  let inDoc = false
  const close = () => {
    const code = current.join("\n")
    const found = DECLARES.exec(code)
    if (found) {
      const [, exported, word = "", name = ""] = found
      const before = own.get(name)
      const text = code.replace(/^(export )?(declare )?/, "")
      own.set(name, {
        from: path,
        name,
        kind: KINDS[word as keyof typeof KINDS] ?? "type",
        doc: before?.doc || docText(doc),
        code: before ? `${before.code}\n${text}` : text,
        exported: exported !== undefined,
      })
    } else if (code) statements.push(code)
    if (code) doc = []
    current = []
  }
  for (const line of readFileSync(path, "utf8").split("\n")) {
    if (inDoc || line.startsWith("/**")) {
      if (!inDoc) {
        close()
        doc = []
      }
      doc.push(line)
      inDoc = !line.includes("*/")
    } else {
      if (/^(export|declare|type|interface|import|class|function|const)\b/.test(line)) close()
      if (line) current.push(line)
    }
  }
  close()
  const file = { own, lines: statements }
  files.set(path, file)
  return file
}

const pathOf = (from: string, target: string) =>
  [`${join(dirname(from), target)}.d.ts`, join(dirname(from), target, "index.d.ts")].find(
    existsSync,
  )

/** The exports of a file by name, also the ones it hands on from other files. */
export function exportsOf(path: string): Map<string, Declared> {
  const { own, lines } = read(path)
  const found = new Map<string, Declared>()
  for (const one of own.values()) if (one.exported) found.set(one.name, one)
  for (const line of lines) {
    const [, list, target] =
      /^export (?:type )?(\*|\{[\s\S]*\})(?: from "([^"]+)")?;$/.exec(line) ?? []
    if (!list) continue
    const file = target?.startsWith(".") ? pathOf(path, target) : undefined
    if (target && !file) continue
    const source = file ? exportsOf(file) : own
    if (list === "*") for (const [name, one] of source) found.set(name, one)
    for (const entry of list.replace(/[{}*]/g, "").split(",")) {
      const [name = "", as = name] = entry
        .trim()
        .replace(/^type /, "")
        .split(" as ")
      const one = source.get(name)
      if (one)
        found.set(as, {
          ...one,
          name: as,
          code: one.code.replaceAll(new RegExp(`\\b${name}\\b`, "g"), as),
        })
    }
  }
  return found
}

/** What the file of an export declares for itself only. */
export function privateOf(path: string): Map<string, Declared> {
  const all = new Map<string, Declared>()
  for (const [name, one] of read(path).own) if (!one.exported) all.set(name, one)
  return all
}

const REFERENCE =
  /§|\b\d\d-(?!minute|hour|second|day|digit|char|bit)[a-z]{2,}|roadmap|\bSIRA\b|\bitems? \d|\b(decision|stage) \d|\bK\d|\b\d\d\.md|catalog decision|shortcut:/

/** A comment without its stars and without the notes to our own plans. */
export const cleanText = (text: string) =>
  text
    .replace(/ ?\([^()]*\)/g, (part) => (REFERENCE.test(part) ? "" : part))
    .split(/(?<=[.;:]) (?=[A-Z`])/)
    .filter((sentence) => !REFERENCE.test(sentence))
    .join(" ")
    .trim()

function docText(lines: string[]) {
  const text = lines
    .join("\n")
    .replace(/^\/\*\*\s?|\s*\*\/$/g, "")
    .replace(/^ \* ?/gm, "")
    .replace(/\{@link ([^}]+)\}/g, "`$1`")
    .trim()
  return text
    .split(/\n{2,}|\n(?=@|- )/)
    .map((part) =>
      cleanText(
        part
          .replaceAll("\n", " ")
          .replace(/^@param (\w+)/, "`$1`: ")
          .replace(/^@returns?/, "Returns"),
      ),
    )
    .filter(Boolean)
    .join("\n\n")
}

/** Text safe in MDX: outside of code, signs that would start a tag or an expression. */
export const prose = (text: string) =>
  text
    .split(/(`[^`]*`)/)
    .map((part, i) =>
      i % 2 ? part : part.replace(/[{}<>*_]/g, (sign) => `&#${sign.charCodeAt(0)};`),
    )
    .join("")

const LONGEST = 60
/** A code block; what is very long is cut. */
export function codeBlock(code: string, lang = "ts") {
  const lines = code
    .replace(/import\("[^"]+"\)\./g, "")
    .replace(/^( {4})+/gm, (space) => (lang === "ts" ? " ".repeat(space.length / 2) : space))
    .split("\n")
  const kept = lines.length > LONGEST ? [...lines.slice(0, LONGEST), "// …"] : lines
  return `\`\`\`${lang}\n${kept.join("\n")}\n\`\`\``
}
