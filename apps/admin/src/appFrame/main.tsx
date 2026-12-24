import "./style.css"
import type { ToFrame } from "@openmers/contract/appFrame"
import * as ui from "@openmers/ui"
import * as icons from "@openmers/ui/icons"
import * as React from "react"
import * as jsxRuntime from "react/jsx-runtime"
import { createRoot } from "react-dom/client"
import { loadLibraries } from "./libraries"
import { loadModules } from "./loadModules"
import { look } from "./look"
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
let inShop = false
const show = (content: React.ReactNode) =>
  root.render(
    <ui.UiDirection>
      <div className={inShop ? undefined : "p-6"}>
        {content}
        <ui.Toaster />
        <ui.PromptHost />
      </div>
    </ui.UiDirection>,
  )

window.addEventListener("message", async (event: MessageEvent<ToFrame>) => {
  if (event.source !== admin) return
  if (event.data.type === "openmers:app:result") settle(event.data)
  if (event.data.type !== "openmers:app:load") return
  try {
    const { look: press, props, shop: around } = event.data
    inShop = around !== undefined
    if (typeof props?.lang === "string") ui.setUiLanguage(props.lang)
    for (const [name, value] of Object.entries(around?.vars ?? {})) {
      document.documentElement.style.setProperty(name, value)
    }
    const Page = loadModules(event.data, {
      ...provided,
      ...(await loadLibraries(event.data)),
    })
    show(<Page {...props} />)
    if (press) void look(press).then((text) => send({ type: "openmers:app:seen", text }))
  } catch (error) {
    show(<ui.Alert variant="error">{report(error)}</ui.Alert>)
  }
})
new ResizeObserver(() => send({ type: "openmers:app:size", height: element.offsetHeight })).observe(
  element,
)
send({ type: "openmers:app:ready" })
