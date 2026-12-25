import { z } from "zod"

/** What clients of the API rely on: `path → JSON types`, `?` among them where a value can be missing. */
export type Fields = Record<string, string>
/** Per procedure, such as `shop.cart.get`. */
export type ApiShape = Record<string, { input: Fields; output: Fields }>

type Json = {
  $ref?: string
  type?: string | string[]
  const?: unknown
  enum?: unknown[]
  anyOf?: Json[]
  oneOf?: Json[]
  allOf?: Json[]
  items?: Json | false
  properties?: Record<string, Json>
  additionalProperties?: Json | boolean
  required?: string[]
  $defs?: Record<string, Json>
}

function fieldsOf(schema: z.ZodType | undefined, io: "input" | "output"): Fields {
  if (!schema) return {}
  const root = z.toJSONSchema(schema, { io, unrepresentable: "any" }) as Json
  const types = new Map<string, Set<string>>()
  const add = (path: string, type: string) => {
    types.set(path, (types.get(path) ?? new Set()).add(type))
  }

  function walk(node: Json, path: string, refs: string[]): void {
    if (node.$ref) {
      // A part that holds itself, such as a tree, is read once.
      if (refs.includes(node.$ref)) {
        add(path, "object")
        return
      }
      const target = node.$ref === "#" ? root : root.$defs?.[node.$ref.replace("#/$defs/", "")]
      walk(target ?? {}, path, [...refs, node.$ref])
      return
    }
    const parts = [...(node.anyOf ?? []), ...(node.oneOf ?? []), ...(node.allOf ?? [])]
    for (const part of parts) walk(part, path, refs)
    // Values a client may send are part of the promise; new ones it may receive are not a break.
    const values = node.const === undefined ? node.enum : [node.const]
    if (values && io === "input") for (const value of values) add(path, JSON.stringify(value))
    else for (const type of [node.type ?? []].flat()) add(path, type)
    if (parts.length === 0 && node.type === undefined && !values) add(path, "any")
    if (node.items) walk(node.items, `${path}[]`, refs)
    if (typeof node.additionalProperties === "object") {
      walk(node.additionalProperties, `${path}{}`, refs)
    }
    for (const [name, child] of Object.entries(node.properties ?? {})) {
      const at = path ? `${path}.${name}` : name
      walk(child, at, refs)
      if (!node.required?.includes(name)) add(at, "?")
    }
  }
  walk(root, "", [])
  return Object.fromEntries(
    [...types].map(([path, set]) => [path, [...set].sort().join(" | ")]).sort(),
  )
}

/** Reads every procedure of a contract tree; `access` tells it from a branch in any version of the contract. */
export function apiShape(tree: object, prefix = ""): ApiShape {
  const shape: ApiShape = {}
  for (const [name, value] of Object.entries(tree)) {
    if ("outputSchema" in value) {
      shape[prefix + name] = {
        input: fieldsOf(value.inputSchema, "input"),
        output: fieldsOf(value.outputSchema, "output"),
      }
    } else Object.assign(shape, apiShape(value, `${prefix}${name}.`))
  }
  return shape
}

/** `a.b` of `a.b.c`, `a.b[]` or `a.b{}`. */
const parent = (path: string) => path.replace(/(\.[^.]+|\[\]|\{\})$/, "")
const split = (types: string) => types.split(" | ")
/** Whether a place that takes `types` takes `type` too; any text covers a fixed one. */
const covers = (types: string, type: string): boolean =>
  types === "any" || split(types).includes(type) || (type[0] === '"' && covers(types, "string"))
/** The field, or the free-form part (`sample{}`) that holds it now. */
const at = (fields: Fields, path: string) => fields[path] ?? fields[`${parent(path)}{}`]

/** Says what an existing client would trip over; new procedures, fields and optional inputs are fine. */
export function breaks(before: ApiShape, now: ApiShape): string[] {
  const found: string[] = []
  for (const [name, old] of Object.entries(before)) {
    const current = now[name]
    if (!current) {
      found.push(`${name}: removed`)
      continue
    }
    for (const [path, types] of Object.entries(old.output)) {
      const has = at(current.output, path)
      if (has === undefined) found.push(`${name} → ${path}: removed`)
      else if (split(has).some((type) => !covers(types, type)))
        found.push(`${name} → ${path}: was ${types}, is ${has}`)
    }
    for (const [path, types] of Object.entries(old.input)) {
      const takes = at(current.input, path)
      if (takes === undefined) found.push(`${name} ← ${path}: no longer taken`)
      else if (split(types).some((type) => !covers(takes, type)))
        found.push(`${name} ← ${path}: took ${types}, takes ${takes}`)
    }
    for (const [path, takes] of Object.entries(current.input)) {
      const known = path in old.input || (path.includes(".") && !(parent(path) in old.input))
      if (!known && path !== "" && !/[\]}]$/.test(path) && !split(takes).includes("?"))
        found.push(`${name} ← ${path}: now required`)
    }
  }
  return found
}
