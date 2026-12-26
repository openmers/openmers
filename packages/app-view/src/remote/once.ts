import { createElement } from "react"
import type { AppScripts } from "../page"
import type { AppTree } from "../tree"
import { provided } from "./kits"
import { loadModules } from "./loadModules"
import { createRoot } from "./reconciler"
import { serialize } from "./serialize"
import { createShop } from "./shop"

/** The first picture of a view, for the HTML the server sends. Calls of the page are not answered here. */
export function renderOnce(page: AppScripts, props: Record<string, unknown>): AppTree {
  let problem: unknown
  const { shop } = createShop(() => undefined)
  const { root, render } = createRoot(
    () => undefined,
    (error) => {
      problem ??= error
    },
  )
  const Page = loadModules(page, { ...provided, "@openmers/app": { shop } })
  render(createElement(Page, props))
  if (problem !== undefined) throw problem
  return serialize(root)
}
