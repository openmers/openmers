import { pageSource } from "@openmers/app-view/page"
import { APP_RUNTIME } from "../../admin/storeApps/appRuntime.generated"
import { viewCode } from "../../admin/storeApps/compile"
import type { LiveCode, VisitorContext } from "./runForVisitor"

/** Drawing takes a few milliseconds; past this the page goes without and the browser draws. */
const DRAW_MS = 1000

const MAIN = `import page from "./page.js"
import { renderOnce } from "./runtime.js"
export default (props) => renderOnce(page, props)`

/** A view as a tree of plain data, drawn in the closed code runner; `null` when that did not work. */
export async function drawView(
  { platform }: VisitorContext,
  app: LiveCode,
  file: string,
  props: Record<string, unknown>,
): Promise<unknown[] | null> {
  if (!platform.codeRunner) return null
  const result = await platform.codeRunner.run({
    app: `${app.key}:view`,
    entry: "main.js",
    modules: {
      "main.js": MAIN,
      "page.js": pageSource(viewCode(app.files, file)),
      "runtime.js": APP_RUNTIME,
    },
    input: props,
    timeoutMs: DRAW_MS,
    store: async () => {
      throw new Error("a view calls the shop through shop.run")
    },
  })
  if (result.ok) return Array.isArray(result.output) ? result.output : null
  console.warn(`[storeApp.view] ${app.key}/${file}: ${result.message}`)
  return null
}
