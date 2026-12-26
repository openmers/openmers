import type { ComponentType } from "react"
import { type AppTree, typesIn } from "../tree"
import type { Parts } from "./AppTree"
import { fileOf } from "./partFiles"

type Module = Record<string, unknown>
type Part = ComponentType<Record<string, unknown>>

const modules = import.meta.glob<Module>("../../../shop-ui/src/components/*.tsx")
const files = Object.fromEntries(
  Object.entries(modules).map(([path, load]) => [
    path.split("/").at(-1)?.replace(".tsx", ""),
    load,
  ]),
)
const parts = new Map<string, Part>()

async function moduleOf(type: string): Promise<Module | undefined> {
  const [kind, name = ""] = type.split(":")
  if (kind === "icon") return import("@openmers/shop-ui/icons")
  const file = kind === "ui" ? fileOf(name, Object.keys(files)) : undefined
  return file ? files[file]?.() : undefined
}

/** The parts a tree needs; a page loads only those its apps use. Answers at once when all are there. */
export function loadParts(tree: AppTree): Parts | Promise<Parts> {
  const missing = [...typesIn(tree)].filter((type) => type.includes(":") && !parts.has(type))
  if (missing.length === 0) return parts
  return Promise.all(
    missing.map(async (type) => {
      const part = (await moduleOf(type))?.[type.split(":")[1] ?? ""]
      if (part) parts.set(type, part as Part)
    }),
  ).then(() => parts)
}
