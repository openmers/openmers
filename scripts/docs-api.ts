import { errorStatusMap } from "../apps/api/src/rpc/base"
import { contract } from "../packages/contract/src"
import { errorCodes } from "../packages/contract/src/shared/errors"
import { type AnyProcedure, isProcedure } from "../packages/contract/src/shared/procedure"
import { domainStatus } from "../packages/core/src"
import { SHOP_CALLS } from "./docs-api-texts"

// The reference pages of the Shop and Admin API, written from the contract; `docs-reference.ts` runs it.

type Json = {
  type?: string | string[]
  enum?: unknown[]
  const?: unknown
  anyOf?: Json[]
  oneOf?: Json[]
  allOf?: Json[]
  items?: Json
  prefixItems?: Json[]
  properties?: Record<string, Json>
  required?: string[]
  additionalProperties?: Json | boolean
  $ref?: string
  minimum?: number
  maximum?: number
  maxLength?: number
  maxItems?: number
  format?: string
}

const limits = ({ minimum, maximum, maxLength, maxItems, format }: Json) =>
  [
    format === "email" ? "e-mail" : "",
    minimum !== undefined && minimum > -1e15 && maximum !== undefined && maximum < 1e15
      ? `${minimum} to ${maximum}`
      : minimum !== undefined && minimum > -1e15
        ? `${minimum} or more`
        : "",
    maxLength === undefined ? "" : `up to ${maxLength} characters`,
    maxItems === undefined ? "" : `up to ${maxItems}`,
  ]
    .filter(Boolean)
    .join(", ")

/** A JSON schema as the TypeScript type a reader knows. */
function typeOf(node: Json, indent = ""): string {
  if (node.$ref) return "object"
  if (node.const !== undefined) return JSON.stringify(node.const)
  if (node.enum) return node.enum.map((value) => JSON.stringify(value)).join(" | ")
  const choices = node.anyOf ?? node.oneOf
  if (choices) return [...new Set(choices.map((one) => typeOf(one, indent)))].join(" | ")
  if (node.allOf) return node.allOf.map((one) => typeOf(one, indent)).join(" & ")
  if (Array.isArray(node.type)) return node.type.join(" | ")
  if (node.prefixItems) return `[${node.prefixItems.map((one) => typeOf(one, indent)).join(", ")}]`
  if (node.type === "array") {
    const item = typeOf(node.items ?? {}, indent)
    return item.includes(" | ") && !item.startsWith("{") ? `(${item})[]` : `${item}[]`
  }
  if (node.type === "object") {
    const fields = Object.entries(node.properties ?? {})
    if (fields.length === 0) {
      const value = typeof node.additionalProperties === "object" ? node.additionalProperties : {}
      return `Record<string, ${typeOf(value, indent)}>`
    }
    const inner = `${indent}  `
    const lines = fields.map(([key, field]) => {
      const optional = node.required?.includes(key) ? "" : "?"
      const note = limits(field)
      const name = /^[\w$]+$/.test(key) ? key : JSON.stringify(key)
      return `${inner}${name}${optional}: ${typeOf(field, inner)}${note ? ` // ${note}` : ""}`
    })
    return `{\n${lines.join("\n")}\n${indent}}`
  }
  if (node.type === "integer") return "number"
  return node.type ?? "unknown"
}

const shape = (schema: NonNullable<AnyProcedure["inputSchema"]>, io: "input" | "output") =>
  typeOf(schema.toJSONSchema({ io, unrepresentable: "any", reused: "inline" }) as Json)

type Call = { path: string; procedure: AnyProcedure }
function callsOf(node: unknown, path: string[] = []): Call[] {
  if (isProcedure(node)) return [{ path: path.join("."), procedure: node }]
  if (!node || typeof node !== "object") return []
  return Object.entries(node).flatMap(([key, child]) => callsOf(child, [...path, key]))
}

type Lang = "en" | "tr"
const WORDS = {
  en: { input: "Input", output: "Answer", same: "Same as", none: "No input.", right: "Permission" },
  tr: {
    input: "Girdi",
    output: "Yanıt",
    same: "Şununla aynı:",
    none: "Girdi yok.",
    right: "Yetki",
  },
}

const kebab = (text: string) => text.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)
const titleOf = (area: string) =>
  kebab(area)
    .replaceAll("-", " ")
    .replace(/^./, (first) => first.toUpperCase())
const block = (text: string) => `\`\`\`ts\n${text}\n\`\`\``

/** One section for each call; an answer that was shown before is only named. */
function sections(calls: Call[], lang: Lang, lead: (call: Call) => string): string {
  const words = WORDS[lang]
  const shown = new Map<unknown, string>()
  return calls
    .map((call) => {
      const { path, procedure } = call
      const { inputSchema, outputSchema } = procedure
      const before = shown.get(outputSchema)
      if (outputSchema && !before) shown.set(outputSchema, path)
      return [
        `## ${path}`,
        lead(call),
        inputSchema ? `**${words.input}**\n\n${block(shape(inputSchema, "input"))}` : words.none,
        !outputSchema
          ? ""
          : before
            ? `**${words.output}**: ${words.same} [\`${before}\`](#${before.replaceAll(".", "").toLowerCase()})`
            : `**${words.output}**\n\n${block(shape(outputSchema, "output"))}`,
      ]
        .filter(Boolean)
        .join("\n\n")
    })
    .join("\n\n")
}

type Put = (path: string, text: string) => void
type Page = (label: string, title: string, description: string, body: string) => string

const dir = (lang: Lang) => `docs/${lang === "tr" ? "tr/" : ""}reference`
const areasOf = (calls: Call[]) => Map.groupBy(calls, ({ path }) => path.split(".")[0] ?? "")

function shopPages(put: Put, page: Page, problems: string[]) {
  const calls = callsOf(contract.shop).filter(({ path }) => path !== "health")
  for (const { path } of calls) {
    if (!SHOP_CALLS[path]) problems.push(`scripts/docs-api-texts.ts has no text for ${path}`)
  }
  for (const lang of ["en", "tr"] as const) {
    for (const [area, own] of areasOf(calls)) {
      const name = titleOf(area)
      const lead = ({ path }: Call) => {
        const text = SHOP_CALLS[path]?.[lang === "en" ? 0 : 1] ?? ""
        const address = path.startsWith("catalog.")
          ? `GET /api/${path.split(".").map(kebab).join("/")}`
          : `POST /rpc/shop/${path.replaceAll(".", "/")}`
        return `${text}\n\n\`${address}\``
      }
      put(
        `${dir(lang)}/(shop-api)/shop-${kebab(area)}.mdx`,
        lang === "en"
          ? page(
              name,
              `Shop API: ${name}`,
              `Calls of the Shop API under ${area}, with input and answer.`,
              sections(own, lang, lead),
            )
          : page(
              name,
              `Shop API: ${name}`,
              `Shop API'nin ${area} altındaki çağrıları, girdileri ve yanıtları.`,
              sections(own, lang, lead),
            ),
      )
    }
  }
}

/** Calls a script may make: all but those only a person signed in may use. */
function adminPages(put: Put, page: Page) {
  const calls = callsOf(contract.admin).filter(({ procedure }) => procedure.access?.includes(":"))
  for (const lang of ["en", "tr"] as const) {
    for (const [area, own] of areasOf(calls)) {
      const name = titleOf(area)
      const lead = ({ path, procedure }: Call) =>
        `${(procedure.agentTool?.summary ?? "").replace(/[{}<>]/g, (sign) => `&#${sign.charCodeAt(0)};`)}\n\n\`POST /rpc/admin/${path.replaceAll(".", "/")}\` ${WORDS[lang].right}: \`${procedure.access}\``.trim()
      put(
        `${dir(lang)}/(admin-api)/admin-${kebab(area)}.mdx`,
        lang === "en"
          ? page(
              name,
              `Admin API: ${name}`,
              `Calls of the Admin API under ${area}, with permission, input and answer.`,
              sections(own, lang, lead),
            )
          : page(
              name,
              `Admin API: ${name}`,
              `Admin API'nin ${area} altındaki çağrıları, yetkileri, girdileri ve yanıtları.`,
              sections(own, lang, lead),
            ),
      )
    }
  }
}

function errorPages(put: Put, page: Page) {
  const status: Record<string, number> = { ...domainStatus(), ...errorStatusMap }
  const codes = [...new Set([...errorCodes, ...Object.keys(status), "BAD_REQUEST"])].sort()
  const rows = codes.map((code) => `| \`${code}\` | ${status[code] ?? 400} |`).join("\n")
  put(
    "docs/reference/errors.mdx",
    page(
      "Error codes",
      "Which error codes does the API have?",
      "Every code an answer of the Shop or Admin API can carry, with its HTTP status.",
      `An error is JSON with \`code\`, \`message\` and sometimes \`data\`. Decide by \`code\`. [Errors](/develop/core-errors) says how to handle and how to add them.\n\n| Code | HTTP status |\n| --- | --- |\n${rows}`,
    ),
  )
  put(
    "docs/tr/reference/errors.mdx",
    page(
      "Hata kodları",
      "API'nin hangi hata kodları var?",
      "Shop ve Admin API yanıtlarında bulunabilecek bütün kodlar ve HTTP durumları.",
      `Hata, \`code\`, \`message\` ve bazen \`data\` içeren bir JSON'dur. Kararı \`code\` alanına göre verin. Hataların nasıl ele alındığı ve eklendiği [Hatalar](/develop/core-errors) sayfasında.\n\n| Kod | HTTP durumu |\n| --- | --- |\n${rows}`,
    ),
  )
}

export function apiPages(put: Put, page: Page, problems: string[]) {
  shopPages(put, page, problems)
  adminPages(put, page)
  errorPages(put, page)
}
