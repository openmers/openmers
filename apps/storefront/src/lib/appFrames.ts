import { hostAppFrame } from "@openmers/contract/appFrame"
import { shareAppPage } from "./appShare"
import { appFieldName } from "./checkoutAppFields"

type Shown = {
  app: string
  view: string
  /** The app may put items into the cart. */
  cart: boolean
  vars: Record<string, string>
  props: Record<string, unknown>
}

/** Something the visitor pressed just now, so an app cannot change the cart or open windows by itself. */
function pressed(): void {
  if (navigator.userActivation?.isActive === false) throw new Error("Press a button first.")
}

async function post(path: string, body: Record<string, unknown>): Promise<unknown> {
  const response = await fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...body, lang: document.documentElement.lang }),
  })
  if (!response.ok) throw new Error(FAILED)
  return response.json()
}

const FAILED = "This did not work. Please try again."

type RunAnswer = { ok: boolean; output: unknown; message: string | null }

async function start(iframe: HTMLIFrameElement, shown: Shown): Promise<void> {
  const { app, view, vars, props, cart } = shown
  const code = await fetch(`/app-code?${new URLSearchParams({ app, view })}`)
  // an app that was switched off meanwhile just is not there
  if (!code.ok) return iframe.remove()
  hostAppFrame(iframe, {
    page: { ...(await code.json()), props, shop: { vars } },
    onSize: (height) => {
      iframe.style.height = `${height}px`
    },
    // kept for this tab; the checkout form reads it (checkoutAppFields.astro)
    onAnswer: (key, value) => sessionStorage.setItem(appFieldName(`${app}.${key}`), value),
    onOpen: (path) => location.assign(path),
    run: async (run, input) => {
      const answer = (await post("/app-run", { app, run, input })) as RunAnswer
      if (!answer.ok) throw new Error(answer.message ?? FAILED)
      return answer.output
    },
    items: (variants) => post("/app-items", { variants }),
    share: async (what) => {
      pressed()
      return shareAppPage(what)
    },
    ...(cart
      ? {
          addToCart: async (lines) => {
            pressed()
            return post("/app-add", { lines })
          },
        }
      : {}),
  })
  // only now: the frame asks for its page as soon as it has loaded
  iframe.src = "/admin/app-frame.html"
}

/** Starts the views of the shop's own apps, each once it is close to the part of the page on screen. */
export function installAppFrames(): void {
  const seen = new IntersectionObserver(
    (entries) => {
      for (const { isIntersecting, target } of entries) {
        if (!isIntersecting) continue
        seen.unobserve(target)
        const iframe = target as HTMLIFrameElement
        void start(iframe, JSON.parse(iframe.dataset.appView ?? "{}"))
      }
    },
    { rootMargin: "300px" },
  )
  for (const iframe of document.querySelectorAll("iframe[data-app-view]")) seen.observe(iframe)
}
