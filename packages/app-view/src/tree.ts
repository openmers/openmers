// What a view of an app shows, as data. The app's code runs apart from the page (in a worker, or on the server in the
// closed runner) and never touches it; the page draws this with the parts of the theme.

export type AppValue =
  | string
  | number
  | boolean
  | null
  | AppValue[]
  | { [name: string]: AppValue }
  /** A function of the app, called by its name. */
  | { $call: string }

export type AppElement = {
  id: number
  /** An HTML element, `ui:Button` for a part of `@openmers/shop-ui`, or `icon:Send`. */
  type: string
  props: Record<string, AppValue>
  children: AppNode[]
}
export type AppNode = AppElement | string
export type AppTree = AppNode[]

/** An event as the app's code gets it: what it can read of the element, never the element itself. */
export type AppEvent = {
  $event: {
    type: string
    key?: string
    target: { value?: string; checked?: boolean; name?: string; id?: string }
    /** Of a form that was sent. */
    fields?: [string, string][]
  }
}

export const isElement = (node: AppNode): node is AppElement => typeof node === "object"

export const isCall = (value: unknown): value is { $call: string } =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as { $call?: unknown }).$call === "string"

/** Every type in the tree once. */
export function typesIn(tree: AppTree): Set<string> {
  const types = new Set<string>()
  const add = (nodes: AppTree) => {
    for (const node of nodes) {
      if (!isElement(node)) continue
      types.add(node.type)
      add(node.children)
    }
  }
  add(tree)
  return types
}

/** Said in place of a view that cannot be shown. */
export const problemTree = (message: string): AppTree => [
  {
    id: 1,
    type: "ui:Alert",
    props: { variant: "destructive" },
    children: [{ id: 2, type: "ui:AlertDescription", props: {}, children: [message] }],
  },
]
