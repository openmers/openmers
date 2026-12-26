/// <reference types="vite/client" />
import type { ComponentType } from "react"
import { createRoot } from "react-dom/client"

// Shows one example of `playground/docs`, e.g. `/?ui/button`; `../components.ts` takes its picture.

const examples = import.meta.glob<{ default: ComponentType }>(
  "../../../packages/*/playground/docs/*.tsx",
)
const [kit, name] = location.search.slice(1).split("/")
const load = examples[`../../../packages/${kit}/playground/docs/${name}.tsx`]
await (kit === "ui" ? import("./ui.css") : import("./shop-ui.css"))
if (!load) throw new Error(`no example ${kit}/${name}`)
const { default: Example } = await load()
const root = document.createElement("main")
root.className = "flex min-h-dvh items-center justify-center p-10"
document.body.append(root)
createRoot(root).render(
  <div className="w-full max-w-md" id="example">
    <Example />
  </div>,
)
