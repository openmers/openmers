import "./style.css"
import { type AppView, showAppView } from "@openmers/app-view/host"
import { type FromRemote, startRemote } from "@openmers/app-view/remote"
import { problemTree } from "@openmers/app-view/tree"
import type { ToFrame } from "@openmers/contract/appFrame"
import { scriptsOf } from "../appFrame/loadModules"
import { look } from "../appFrame/look"
import { admin, send } from "../appFrame/shop"

// How visitors see a view of an app, tried in the admin: the same two halves as in the shop, app and page, with only data
// between them. Here both run in this closed frame instead of a worker and the page around it.

const RIGHT_TO_LEFT = /^(ar|fa|he|ur)\b/

function found(): HTMLElement {
  const element = document.getElementById("app")
  if (!element) throw new Error("missing #app element")
  return element
}

const report = (error: unknown) => {
  const message = error instanceof Error ? error.message : String(error)
  send({ type: "openmers:app:error", message })
  return message
}
window.addEventListener("error", (event) => report(event.error ?? event.message))
window.addEventListener("unhandledrejection", (event) => report(event.reason))

let remote: ReturnType<typeof startRemote> | undefined
let loaded = false

function start({ props = {}, problem, look: press, ...page }: LoadMessage): void {
  const lang = typeof props.lang === "string" ? props.lang : "en"
  const dir = RIGHT_TO_LEFT.test(lang) ? "rtl" : "ltr"
  Object.assign(document.documentElement, { lang, dir })
  // any address: the frame's own policy lets only the shop's images load
  const place = { app: "app", images: ["https:", "http:"], dir } as const
  const view: AppView = showAppView(found(), place, (call, args, seq) =>
    queueMicrotask(() => remote?.receive({ type: "call", call, args, seq })),
  )
  try {
    if (problem !== undefined) throw new Error(problem)
    remote = startRemote(scriptsOf(page), props, (message: FromRemote) =>
      message.type === "tree" ? view.show(message.tree, message.done) : send(message),
    )
  } catch (error) {
    view.show(problemTree(report(error)), 0)
  }
  if (!press) return
  const waiting = () => remote?.openCalls() ?? 0
  void look(press, waiting).then((text) => send({ type: "openmers:app:seen", text }))
}

type LoadMessage = Extract<ToFrame, { type: "openmers:app:load" }>

window.addEventListener("message", ({ source, data: message }: MessageEvent<ToFrame>) => {
  if (source !== admin) return
  if (message.type === "openmers:app:result") remote?.receive(message)
  if (message.type === "openmers:app:hello" && !loaded) send({ type: "openmers:app:ready" })
  // asked twice when the page around began to listen just as this one started
  if (message.type !== "openmers:app:load" || loaded) return
  loaded = true
  start(message)
})
send({ type: "openmers:app:ready" })
