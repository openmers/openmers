import "./style.css"
import * as ui from "@openmers/ui"
import * as icons from "@openmers/ui/icons"
import * as React from "react"
import * as jsxRuntime from "react/jsx-runtime"
import { createRoot } from "react-dom/client"
import { loadModules } from "./loadModules"
import { look } from "./look"
import type { ToFrame } from "./protocol"
import { admin, send, settle, shop } from "./shop"

const provided = {
  react: React,
  "react/jsx-runtime": jsxRuntime,
  "@openmers/ui": ui,
  "@openmers/ui/icons": icons,
  "@openmers/app": { shop },
}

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
  onUncaughtError: (error) => show(<ui.Alert variant="error">{report(error)}</ui.Alert>),
})
const show = (content: React.ReactNode) =>
  root.render(
    <div className="p-6">
      {content}
      <ui.Toaster />
      <ui.PromptHost />
    </div>,
  )

window.addEventListener("message", (event: MessageEvent<ToFrame>) => {
  if (event.source !== admin) return
  if (event.data.type === "openmers:app:result") settle(event.data)
  if (event.data.type !== "openmers:app:load") return
  try {
    const Page = loadModules(event.data, provided)
    show(<Page />)
    if (event.data.look)
      void look(event.data.look).then((text) => send({ type: "openmers:app:seen", text }))
  } catch (error) {
    show(<ui.Alert variant="error">{report(error)}</ui.Alert>)
  }
})
send({ type: "openmers:app:ready" })
