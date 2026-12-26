import { showAppView } from "@openmers/app-view/host"
import type { FromRemote } from "@openmers/app-view/remote"
import { type AppTree, problemTree } from "@openmers/app-view/tree"
import { answerApp, fromFrame } from "@openmers/contract/appFrame"
import type { ToWorker } from "./app.worker"
import { appHost } from "./appHost"
import type { AppPicture } from "./appPicture"

/** Written into the page by AppView.astro. */
type Shown = AppPicture & {
  app: string
  view: string
  version?: number
  /** Function whose answer the component gets as `loaded`. */
  load?: string
  /** The app may put items into the cart. */
  cart: boolean
  images: string[]
  dir: "ltr" | "rtl"
}

/** How long after a press an app may change the cart or open the share menu. */
const PRESS_MS = 5000

async function start(element: HTMLElement, shown: Shown): Promise<void> {
  const { app, view, version, load, cart, first, ready, failed } = shown
  if (failed) return
  let lastPress = Number.NEGATIVE_INFINITY
  const host = appHost(app, cart, () => {
    if (performance.now() - lastPress > PRESS_MS) throw new Error("Press a button first.")
  })
  const worker = new Worker(new URL("./app.worker.ts", import.meta.url), {
    type: "module",
    name: `app-${app}`,
  })
  const send = (message: ToWorker) => worker.postMessage(message)
  const drawn = showAppView(element, { ...shown, first }, (call, args, seq) => {
    // only something the visitor did in this very view counts
    if (navigator.userActivation?.isActive !== false) lastPress = performance.now()
    send({ type: "call", call, args, seq })
  })
  worker.addEventListener("message", ({ data }: MessageEvent<FromRemote>) => {
    if (data?.type === "tree") return drawn.show(data.tree as AppTree, Number(data.done))
    const message = fromFrame(data)
    if (message) void answerApp(host, message, send)
  })

  let { props } = shown
  if (load !== undefined && !ready) {
    try {
      props = { ...props, loaded: await host.run(load, props) }
    } catch (error) {
      worker.terminate()
      return drawn.show(problemTree((error as Error).message), 0)
    }
  }
  const code = `/app-code?${new URLSearchParams({ app, view, v: `${version ?? ""}` })}`
  send({ type: "start", code, props })
}

/** Brings the views of the shop's own apps to life, each once it is close to the part of the page on screen. */
export function installAppViews(): void {
  const seen = new IntersectionObserver(
    (entries) => {
      for (const { isIntersecting, target } of entries) {
        if (!isIntersecting) continue
        seen.unobserve(target)
        const element = target as HTMLElement
        const shown = JSON.parse(element.dataset.appView ?? "{}") as Shown
        element.removeAttribute("data-app-view")
        element.dataset.app = shown.app
        void start(element, shown)
      }
    },
    { rootMargin: "300px" },
  )
  for (const element of document.querySelectorAll("[data-app-view]")) seen.observe(element)
}
