import type { AppPage, ToFrame } from "@openmers/contract/appFrame"
import * as icons from "@openmers/ui/icons"
import * as React from "react"
import * as jsxRuntime from "react/jsx-runtime"
import { createRoot } from "react-dom/client"
import { loadLibraries } from "./libraries"
import { loadModules } from "./loadModules"
import { look } from "./look"
import { admin, send, settle, shop } from "./shop"

type Load = Extract<ToFrame, { type: "openmers:app:load" }>

type Look = {
  /** The parts the page's scripts take from the kits, by import name. */
  kits(page: AppPage): Promise<Record<string, unknown>>
  /** Before the page is drawn: its language and colours. */
  prepare(message: Load): void
  /** What stands around the page. */
  wrap(content: React.ReactNode): React.ReactNode
  problem(text: string): React.ReactNode
  /** Where questions and notices of the kit appear. */
  hosts?(kits: Record<string, unknown>): React.ReactNode
  /** The page around changed its colours. */
  onTheme?(theme: Extract<ToFrame, { type: "openmers:app:theme" }>["shop"]): void
}

/** Runs an app's page in this frame, in the look of the admin or of the shop. */
export function startFrame({ kits, prepare, wrap, problem, hosts, onTheme }: Look): void {
  const report = (error: unknown) => {
    const message = error instanceof Error ? error.message : String(error)
    send({ type: "openmers:app:error", message })
    return message
  }
  window.addEventListener("error", (event) => report(event.error ?? event.message))
  window.addEventListener("unhandledrejection", (event) => report(event.reason))

  const element = document.getElementById("app")
  if (!element) throw new Error("missing #app element")
  const root = createRoot(element, {
    onUncaughtError: (error) => root.render(wrap(problem(report(error)))),
  })
  let loaded = false

  window.addEventListener("message", async (event: MessageEvent<ToFrame>) => {
    if (event.source !== admin) return
    const message = event.data
    if (message.type === "openmers:app:result") settle(message)
    if (message.type === "openmers:app:theme") onTheme?.(message.shop)
    if (message.type === "openmers:app:hello" && !loaded) send({ type: "openmers:app:ready" })
    // asked twice when the page around began to listen just as this one started
    if (message.type !== "openmers:app:load" || loaded) return
    loaded = true
    try {
      prepare(message)
      if (message.problem !== undefined) throw new Error(message.problem)
      const [parts, libraries] = await Promise.all([kits(message), loadLibraries(message)])
      const Page = loadModules(message, {
        react: React,
        "react/jsx-runtime": jsxRuntime,
        "@openmers/ui/icons": icons,
        "@openmers/shop-ui/icons": icons,
        "@openmers/app": { shop },
        ...parts,
        ...libraries,
      })
      root.render(
        wrap(
          <>
            <Page {...message.props} />
            {hosts?.(parts)}
          </>,
        ),
      )
      if (message.look) {
        void look(message.look).then((text) => send({ type: "openmers:app:seen", text }))
      }
    } catch (error) {
      root.render(wrap(problem(report(error))))
    }
  })
  new ResizeObserver(() =>
    send({ type: "openmers:app:size", height: element.offsetHeight }),
  ).observe(element)
  send({ type: "openmers:app:ready" })
}
