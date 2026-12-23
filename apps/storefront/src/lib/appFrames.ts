import { hostAppFrame } from "@openmers/contract/appFrame"
import { appFieldName } from "./checkoutAppFields"

type Shown = {
  app: string
  view: string
  vars: Record<string, string>
  props: Record<string, unknown>
}

type RunAnswer = { ok: boolean; output: unknown; message: string | null }

async function start(iframe: HTMLIFrameElement, shown: Shown): Promise<void> {
  const { app, view, vars, props } = shown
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
      const response = await fetch("/app-run", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ app, run, input, lang: document.documentElement.lang }),
      })
      const answer: RunAnswer | null = response.ok ? await response.json() : null
      if (!answer?.ok) throw new Error(answer?.message ?? "This did not work. Please try again.")
      return answer.output
    },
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
