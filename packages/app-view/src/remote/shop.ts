import type {
  AppCartLine,
  AppShare,
  AppShared,
  FromFrame,
  ToFrame,
} from "@openmers/contract/appFrame"

type Waiting = { resolve(output: unknown): void; reject(error: Error): void }
type WithoutId<T> = T extends { id: number } ? Omit<T, "id"> : never
type Question = WithoutId<FromFrame>
type Result = Extract<ToFrame, { type: "openmers:app:result" }>

/** A variant as the visitor sees it; `price` is in minor units, `null` when it has none. */
export type ShopItem = {
  variant: string
  slug: string
  name: string
  options: string
  price: number | null
  was: number | null
  currency: string
  stockBucket: "out" | "low" | "in_stock"
  image: { url: string } | null
}

/** `@openmers/app` for code that reaches the page around it only through `send`. */
export function createShop(send: (message: FromFrame) => void) {
  const waiting = new Map<number, Waiting>()
  let last = 0

  function ask(question: Question): Promise<unknown> {
    last += 1
    const id = last
    return new Promise((resolve, reject) => {
      waiting.set(id, { resolve, reject })
      send({ ...question, id })
    })
  }

  function settle(message: Result): void {
    const call = waiting.get(message.id)
    waiting.delete(message.id)
    if (message.ok) call?.resolve(message.output)
    else call?.reject(new Error(message.message))
  }

  /** `@openmers/app`: what a page can do beside drawing itself. */
  const shop = {
    /** Runs one of the app's functions; rejects with its error message. */
    run: <Output = unknown>(name: string, input?: unknown) =>
      ask({ type: "openmers:app:run", run: name, input: input ?? null }) as Promise<Output>,
    /** Puts an image into the shop's media library; its address goes into the app's records. */
    upload: (file: File) =>
      ask({ type: "openmers:app:upload", file }) as Promise<{ id: string; url: string }>,
    /** Up to 50 variants by id as this visitor sees them; those no longer sold are left out. */
    items: (variants: string[]) =>
      ask({ type: "openmers:app:items", variants }) as Promise<ShopItem[]>,
    /** Adds to what is in the visitor's cart, after they pressed a button; `cart` is the path of the cart page. */
    addToCart: (lines: AppCartLine[]) =>
      ask({ type: "openmers:app:add", lines }) as Promise<{
        added: number
        refused: string[]
        cart: string
      }>,
    /** Passes a page of the shop on, after a press; `device` copies the link where there is no share menu. */
    share: (what: AppShare) => ask({ type: "openmers:app:share", ...what }) as Promise<AppShared>,
    /** Fills one of the app's hidden checkout fields for this visitor. */
    answer: (key: string, value: string): void => send({ type: "openmers:app:answer", key, value }),
    /**
     * Leads the visitor to a page of the shop, e.g. `/cart`. In the admin only `/keys` works: the page where the
     * keys of this app are typed in.
     */
    open: (path: string): void => send({ type: "openmers:app:open", path }),
  }
  /** `openCalls`: calls the page still waits for. */
  return { shop, settle, openCalls: () => waiting.size }
}
