import { type ComponentType, createContext, type ReactNode, use, useState } from "react"
import { type AppElement, type AppNode, isCall, type AppTree as Tree } from "../tree"
import { argsFor, changed } from "./args"
import { isTag, type Place, safeProps } from "./props"

/** The parts of the theme by their type in the tree, e.g. `ui:Button`. */
export type Parts = ReadonlyMap<string, ComponentType<Record<string, unknown>>>

type View = Place & {
  parts: Parts
  /** Calls a function of the app; answers the number of the call. */
  call(name: string, args: unknown[]): number
  /** Last call the app has answered; its tree counts from then on. */
  done: number
  inForm: boolean
}
const ViewContext = createContext<View | null>(null)

const HOLDS = [
  ["value", "onChange"],
  ["value", "onValueChange"],
  ["checked", "onChange"],
  ["checked", "onCheckedChange"],
  ["pressed", "onPressedChange"],
  ["open", "onOpenChange"],
] as const

type Held = { name: string; value: unknown; until: number }

const both =
  (first: unknown, second: unknown) =>
  (...args: unknown[]) => {
    if (typeof first === "function") first(...args)
    if (typeof second === "function") second(...args)
  }

/** What a part around (`asChild`) hands to its child, on top of the child's own. */
function joined(own: Record<string, unknown>, given: Record<string, unknown>) {
  const props = { ...given, ...own }
  for (const [name, value] of Object.entries(given)) {
    if (typeof value === "function" && typeof own[name] === "function")
      props[name] = both(own[name], value)
  }
  if (given.className) props.className = [given.className, own.className].filter(Boolean).join(" ")
  if (given.style) props.style = { ...(given.style as object), ...(own.style as object) }
  return props
}

function Part({ node, ...given }: { node: AppElement } & Record<string, unknown>) {
  const view = use(ViewContext)
  const [held, setHeld] = useState<Held>()
  if (!view) return null
  const Type = view.parts.get(node.type) ?? (isTag(node.type) ? node.type : null)
  if (!Type) return draw(node.children)

  const props = safeProps(node.props, view, (name, raw) => {
    const prop = name.slice(name.indexOf(".") + 1)
    const args = argsFor(prop, raw)
    const until = view.call(name, args)
    const pair = HOLDS.find(([value, on]) => on === prop && Object.hasOwn(node.props, value))
    // shown at once: the app's answer comes a moment later
    if (pair) setHeld({ name: pair[0], value: changed(pair[0], args), until })
  })
  if (held && held.until > view.done) props[held.name] = held.value
  // a button of an app never sends a form of the page around it
  const button = node.type === "button" || node.type === "ui:Button"
  if (button && !view.inForm && props.asChild !== true) props.type = "button"
  if (node.type === "form" && !isCall(node.props.onSubmit))
    props.onSubmit = (event: { preventDefault(): void }) => event.preventDefault()

  const children = node.children.length > 0 ? draw(node.children) : undefined
  const content = <Type {...joined(props, given)}>{children}</Type>
  return node.type === "form" ? (
    <ViewContext value={{ ...view, inForm: true }}>{content}</ViewContext>
  ) : (
    content
  )
}

function draw(nodes: AppNode[]): ReactNode {
  const drawn = nodes.map((node) =>
    typeof node === "string" ? node : <Part key={node.id} node={node} />,
  )
  // `asChild` takes exactly one child
  return drawn.length === 1 ? drawn[0] : drawn
}

/** A view of an app, drawn with the parts of the theme. */
export function AppTree({ tree, ...view }: { tree: Tree } & Omit<View, "inForm">) {
  return <ViewContext value={{ ...view, inForm: false }}>{draw(tree)}</ViewContext>
}
