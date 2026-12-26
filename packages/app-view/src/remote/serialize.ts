import type { AppNode, AppTree, AppValue } from "../tree"
import type { Instance, Root } from "./reconciler"

/** Plain data only; what cannot be passed on (elements, functions inside objects) is left out. */
function plain(value: unknown): AppValue | undefined {
  if (value === null || typeof value === "string" || typeof value === "boolean") return value
  if (typeof value === "number") return Number.isFinite(value) ? value : null
  if (value instanceof Date) return value.toISOString()
  if (Array.isArray(value)) return value.map((item) => plain(item) ?? null)
  if (typeof value !== "object" || "$$typeof" in value) return undefined
  return Object.fromEntries(
    Object.entries(value).flatMap(([name, item]) => {
      const kept = plain(item)
      return kept === undefined ? [] : [[name, kept]]
    }),
  )
}

function element({ id, type, props, children }: Instance): AppNode {
  const kept = Object.entries(props).flatMap(([name, value]): [string, AppValue][] => {
    if (name === "children" || name === "ref" || name === "key") return []
    if (typeof value === "function") return [[name, { $call: `${id}.${name}` }]]
    const data = plain(value)
    return data === undefined ? [] : [[name, data]]
  })
  return { id, type, props: Object.fromEntries(kept), children: nodes(children) }
}

const nodes = (children: Root["children"]): AppTree =>
  children.flatMap((child) =>
    child.hidden ? [] : "text" in child ? [child.text] : [element(child)],
  )

export const serialize = (root: Root): AppTree => nodes(root.children)

/** The function a call of the page names, as it is now. */
export function handlerOf(root: Root, call: string): ((...args: unknown[]) => unknown) | undefined {
  const [id = "", name = ""] = call.split(".")
  const find = (children: Root["children"]): Instance | undefined => {
    for (const child of children) {
      if ("text" in child) continue
      const found = child.id === Number(id) ? child : find(child.children)
      if (found) return found
    }
  }
  const instance = find(root.children)
  const handler = instance && Object.hasOwn(instance.props, name) ? instance.props[name] : undefined
  return typeof handler === "function" ? (handler as () => unknown) : undefined
}
