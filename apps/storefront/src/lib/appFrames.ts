import { type AppPage, hostAppFrame } from "@openmers/contract/appFrame"
import { shareAppPage } from "./appShare"
import { appFieldName } from "./checkoutAppFields"
import { shopLook, watchShopLook } from "./shopLook"

type Shown = {
  app: string
  view: string
  version?: number
  /** Function run for the view at once. */
  load?: string
  /** The app may put items into the cart. */
  cart: boolean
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

async function codeOf({ app, view, version }: Shown) {
  const code = await fetch(`/app-code?${new URLSearchParams({ app, view, v: `${version ?? ""}` })}`)
  return code.ok ? ((await code.json()) as AppPage) : null
}

/** The frame itself is loading already; its scripts and first data are asked for beside it. */
function start(iframe: HTMLIFrameElement, shown: Shown): void {
  const { app, view, load, props, cart } = shown
  const page = codeOf(shown)
  // an app that was switched off meanwhile just is not there
  page.then(
    (code) => code ?? iframe.remove(),
    () => iframe.remove(),
  )
  // the height it had last keeps what is below from jumping
  const heightKey = `app-height:${app}:${view}`
  const before = Number(sessionStorage.getItem(heightKey))
  if (before > 0) iframe.style.height = `${before}px`
  hostAppFrame(iframe, {
    page,
    props,
    load,
    shop: shopLook(),
    watchLook: watchShopLook,
    onSize: (height) => {
      iframe.style.height = `${height}px`
      if (height > 0) sessionStorage.setItem(heightKey, String(height))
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
}

/** Starts the views of the shop's own apps, each once it is close to the part of the page on screen. */
export function installAppFrames(): void {
  const seen = new IntersectionObserver(
    (entries) => {
      for (const { isIntersecting, target } of entries) {
        if (!isIntersecting) continue
        seen.unobserve(target)
        const iframe = target as HTMLIFrameElement
        start(iframe, JSON.parse(iframe.dataset.appView ?? "{}"))
      }
    },
    { rootMargin: "300px" },
  )
  for (const iframe of document.querySelectorAll("iframe[data-app-view]")) seen.observe(iframe)
}
