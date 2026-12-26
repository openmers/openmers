import type { AppPage } from "@openmers/contract/appFrame"
import { type AppLibrary, isAppLibrary } from "@openmers/contract/appLibraries"

const loaders: Record<AppLibrary, () => Promise<object>> = {
  "@editorjs/editorjs": () => import("@editorjs/editorjs"),
  "@editorjs/header": () => import("@editorjs/header"),
  "@editorjs/list": () => import("@editorjs/list"),
  "@editorjs/quote": () => import("@editorjs/quote"),
  "@editorjs/table": () => import("@editorjs/table"),
  "@editorjs/delimiter": () => import("@editorjs/delimiter"),
  "@editorjs/image": () => import("@editorjs/image"),
  recharts: () => import("recharts"),
  "qrcode.react": () => import("qrcode.react"),
  nanostores: () => import("nanostores"),
  "@nanostores/react": () => import("@nanostores/react"),
}

/** The approved libraries a page's scripts import, loaded; a page without any waits for nothing. */
export async function loadLibraries({ modules }: AppPage): Promise<Record<string, unknown>> {
  const code = Object.values(modules).join("\n")
  const names = [...code.matchAll(/\brequire\((['"])(.+?)\1\)/g)].map(([, , name = ""]) => name)
  const wanted = [...new Set(names)].filter(isAppLibrary)
  const loaded = await Promise.all(
    // marked, so that a compiled `import X from` finds the default export
    wanted.map(async (name) => [name, { ...(await loaders[name]()), __esModule: true }]),
  )
  return Object.fromEntries(loaded)
}
