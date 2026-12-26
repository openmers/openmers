import * as nanostoresReact from "@nanostores/react"
import * as nanostores from "nanostores"
import * as qrcode from "qrcode.react"
import * as React from "react"
import * as jsxRuntime from "react/jsx-runtime"
import { oldKit } from "./oldKit"

/** Every part of a kit by its name; the page around knows what it looks like. */
const named = (kind: "ui" | "icon", own: Record<string, unknown> = {}) =>
  new Proxy(own, {
    get(parts, name) {
      if (typeof name !== "string") return undefined
      if (name === "__esModule") return true
      if (Object.hasOwn(parts, name)) return parts[name]
      return /^[A-Z]/.test(name) ? `${kind}:${name}` : undefined
    },
  })

/** What the files of a view may import in the shop, beside `@openmers/app`. */
export const provided: Record<string, unknown> = {
  react: React,
  "react/jsx-runtime": jsxRuntime,
  "@openmers/shop-ui": named("ui"),
  "@openmers/shop-ui/icons": named("icon"),
  "@openmers/ui": named("ui", oldKit),
  "@openmers/ui/icons": named("icon"),
  nanostores,
  "@nanostores/react": nanostoresReact,
  // marked, so that a compiled `import X from` finds the default export
  "qrcode.react": { ...qrcode, __esModule: true },
}
