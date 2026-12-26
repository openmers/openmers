import { DirectionProvider } from "@openmers/shop-ui/components/direction"
import { flushSync } from "react-dom"
import { createRoot, hydrateRoot, type Root } from "react-dom/client"
import type { AppTree as Tree } from "../tree"
import { AppTree, type Parts } from "./AppTree"
import { loadParts } from "./loadParts"
import type { Place } from "./props"

export type AppView = {
  /** The app changed what it shows; `done` is the last call it has answered. */
  show(tree: Tree, done: number): void
  close(): void
}

/**
 * Draws a view of an app into `element`. With `first`, the tree the server has drawn there already, the elements
 * stay and only come to life. `call` passes what the visitor does on to the app.
 */
export function showAppView(
  element: HTMLElement,
  place: Place & { dir: "ltr" | "rtl"; first?: Tree },
  call: (name: string, args: unknown[], seq: number) => void,
): AppView {
  const { app, images, dir, first } = place
  let root: Root | undefined
  let seq = 0
  let latest: { tree: Tree; done: number } | undefined

  const count = (name: string, args: unknown[]) => {
    seq += 1
    call(name, args, seq)
    return seq
  }
  const draw = (tree: Tree, done: number, parts: Parts) => (
    <DirectionProvider dir={dir}>
      <AppTree {...{ tree, done, parts, app, images }} call={count} />
    </DirectionProvider>
  )

  function start(parts: Parts): Root {
    if (first) {
      // at once: an update before the elements have come to life would replace them
      return flushSync(() =>
        hydrateRoot(element, draw(first, 0, parts), {
          identifierPrefix: app,
          // what differs is drawn anew
          onRecoverableError: () => undefined,
        }),
      )
    }
    element.replaceChildren()
    return createRoot(element, { identifierPrefix: app })
  }

  async function show(tree: Tree, done: number): Promise<void> {
    const wanted = { tree, done }
    latest = wanted
    const loading = [loadParts(first ?? []), loadParts(tree)]
    const [, parts] = loading.some((part) => part instanceof Promise)
      ? await Promise.all(loading)
      : (loading as Parts[])
    // a later tree has come while the parts were on their way
    if (latest !== wanted || !parts) return
    root ??= start(parts)
    if (tree !== first) root.render(draw(tree, done, parts))
  }

  if (first) void show(first, 0)
  return {
    show: (tree, done) => void show(tree, done),
    close() {
      latest = undefined
      root?.unmount()
    },
  }
}
