import * as kit from "@openmers/shop-ui"
import * as icons from "@openmers/shop-ui/icons"
import type { ComponentType } from "react"
import { renderToString } from "react-dom/server"
import type { AppTree as Tree } from "../tree"
import { AppTree, type Parts } from "./AppTree"
import type { Place } from "./props"

const named = (kind: string, parts: object) =>
  Object.entries(parts)
    .filter(([name]) => /^[A-Z]/.test(name))
    .map(([name, part]) => [`${kind}:${name}`, part] as const)

const parts = new Map([...named("ui", kit), ...named("icon", icons)]) as unknown as Parts &
  Map<string, ComponentType<Record<string, unknown>>>

/** The HTML of a view, for the page the server sends; `showAppView` brings it to life. */
export function appViewHtml(
  tree: Tree,
  { app, images, dir }: Place & { dir: "ltr" | "rtl" },
): string {
  return renderToString(
    <kit.DirectionProvider dir={dir}>
      <AppTree {...{ tree, parts, app, images }} done={0} call={() => 0} />
    </kit.DirectionProvider>,
    { identifierPrefix: app },
  )
}
