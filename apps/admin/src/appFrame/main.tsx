import "./style.css"
import type { ToFrame } from "@openmers/contract/appFrame"
import * as icons from "@openmers/ui/icons"
import { setUiLanguage, UiDirection } from "@openmers/ui/utils"
import * as React from "react"
import * as jsxRuntime from "react/jsx-runtime"
import { createRoot } from "react-dom/client"
import { loadLibraries } from "./libraries"
import { loadModules } from "./loadModules"
import { common, loadUi } from "./loadUi"
import { look } from "./look"
import { admin, send, settle, shop } from "./shop"

const provided = {
  react: React,
  "react/jsx-runtime": jsxRuntime,
  "@openmers/ui/icons": icons,
  "@openmers/app": { shop },
}

const { Alert } = Object.assign({}, ...common) as { Alert: React.ComponentType<AlertProps> }
type AlertProps = { variant: "error"; children: React.ReactNode }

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
  onUncaughtError: (error) => show(<Alert variant="error">{report(error)}</Alert>),
})
let inShop = false
let loaded = false
/** Where toasts and questions of the kit appear; only an app that uses them has these. */
let hosts: React.ReactNode = null
const show = (content: React.ReactNode) =>
  root.render(
    <UiDirection>
      <div className={inShop ? undefined : "p-6"}>
        {content}
        {hosts}
      </div>
    </UiDirection>,
  )

window.addEventListener("message", async (event: MessageEvent<ToFrame>) => {
  if (event.source !== admin) return
  if (event.data.type === "openmers:app:result") settle(event.data)
  if (event.data.type === "openmers:app:hello" && !loaded) {
    send({ type: "openmers:app:ready" })
  }
  // asked twice when the page around began to listen just as this one started
  if (event.data.type !== "openmers:app:load" || loaded) return
  loaded = true
  try {
    const { look: press, props, shop: around, problem } = event.data
    inShop = around !== undefined
    if (typeof props?.lang === "string") setUiLanguage(props.lang)
    for (const [name, value] of Object.entries(around?.vars ?? {})) {
      document.documentElement.style.setProperty(name, value)
    }
    if (problem !== undefined) throw new Error(problem)
    const [ui, libraries] = await Promise.all([loadUi(event.data), loadLibraries(event.data)])
    hosts = [ui.Toaster, ui.PromptHost].map((Host, at) =>
      Host ? React.createElement(Host as React.ComponentType, { key: at }) : null,
    )
    const Page = loadModules(event.data, { ...provided, "@openmers/ui": ui, ...libraries })
    show(<Page {...props} />)
    if (press) void look(press).then((text) => send({ type: "openmers:app:seen", text }))
  } catch (error) {
    show(<Alert variant="error">{report(error)}</Alert>)
  }
})
new ResizeObserver(() => send({ type: "openmers:app:size", height: element.offsetHeight })).observe(
  element,
)
send({ type: "openmers:app:ready" })
