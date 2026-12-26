import type { AppHost } from "@openmers/contract/appFrame"
import { shareAppPage } from "./appShare"
import { appFieldName } from "./checkoutAppFields"

const FAILED = "This did not work. Please try again."

async function post(path: string, body: Record<string, unknown>): Promise<unknown> {
  const response = await fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...body, lang: document.documentElement.lang }),
  })
  if (!response.ok) throw new Error(FAILED)
  return response.json()
}

type RunAnswer = { ok: boolean; output: unknown; message: string | null }

/** What a page of the shop does for the view of an app. `pressed` throws unless the visitor just used the view. */
export function appHost(app: string, cart: boolean, pressed: () => void): AppHost {
  return {
    // kept for this tab; the checkout form reads it (checkoutAppFields.astro)
    onAnswer: (key, value) => sessionStorage.setItem(appFieldName(`${app}.${key}`), value),
    onOpen: (path) => location.assign(path),
    onError: (message) => console.warn(`[app ${app}] ${message}`),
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
  }
}
