// Messages between a page of the admin or the shop and the closed frame an app's page runs in. The frame has no origin of its
// own, so both sides check who sent a message by its window.

export type AppPage = { entry: string; modules: Record<string, string> }

/** A page of the shop to pass on; `device` is the share menu of a phone. */
export type AppShare = { path: string; text: string; by: "device" | "whatsapp" | "copy" }
export type AppShared = "shared" | "copied" | "opened" | "cancelled"
/** The look of the page around a part of the shop: its shadcn/ui tokens, and whether it is dark. */
export type ShopLook = { vars: Record<string, string>; dark?: boolean }
export type AppCartLine = { variant: string; quantity: number }

export type ToFrame =
  /** Asks for `ready` again: the frame may have been there before the page around it listened. */
  | { type: "openmers:app:hello" }
  /** With `look` the frame answers what the page shows, after pressing the named buttons. */
  | ({
      type: "openmers:app:load"
      look?: string[]
      /** Given to the component, e.g. the product a visitor looks at. */
      props?: Record<string, unknown>
      /** Shown inside a page of the shop. */
      shop?: ShopLook
      /** Shown instead of the component. */
      problem?: string
    } & AppPage)
  /** The page of the shop changed its look, e.g. to dark. */
  | { type: "openmers:app:theme"; shop: ShopLook }
  | { type: "openmers:app:result"; id: number; ok: true; output: unknown }
  | { type: "openmers:app:result"; id: number; ok: false; message: string }

export type FromFrame =
  | { type: "openmers:app:ready" }
  | { type: "openmers:app:run"; id: number; run: string; input: unknown }
  | { type: "openmers:app:error"; message: string }
  | { type: "openmers:app:seen"; text: string }
  | { type: "openmers:app:size"; height: number }
  | { type: "openmers:app:open"; path: string }
  | { type: "openmers:app:answer"; key: string; value: string }
  | { type: "openmers:app:upload"; id: number; file: File }
  | { type: "openmers:app:items"; id: number; variants: string[] }
  | { type: "openmers:app:add"; id: number; lines: AppCartLine[] }
  | ({ type: "openmers:app:share"; id: number } & AppShare)

const isSitePath = (path: unknown): path is string =>
  typeof path === "string" && /^\/(?![/\\])/.test(path)

/** What a view of the shop asks of the page around it. */
function fromShopView(message: Record<string, unknown>): FromFrame | null {
  const { type, id, variants, lines, path, text, by } = message
  if (typeof id !== "number") return null
  // the server checks what is in the lists
  if (type === "openmers:app:items" && Array.isArray(variants)) return { type, id, variants }
  if (type === "openmers:app:add" && Array.isArray(lines)) return { type, id, lines }
  if (type !== "openmers:app:share" || !isSitePath(path) || typeof text !== "string") return null
  if (by !== "device" && by !== "whatsapp" && by !== "copy") return null
  return { type, id, path: path.slice(0, 2000), text: text.slice(0, 500), by }
}

/** What came from the frame, or `null`: the app's own code can post anything. */
export function fromFrame(data: unknown): FromFrame | null {
  if (typeof data !== "object" || data === null) return null
  const message = data as Record<string, unknown>
  if (message.type === "openmers:app:ready") return { type: "openmers:app:ready" }
  if (message.type === "openmers:app:error" && typeof message.message === "string") {
    return { type: "openmers:app:error", message: message.message.slice(0, 1000) }
  }
  if (message.type === "openmers:app:seen" && typeof message.text === "string") {
    return { type: "openmers:app:seen", text: message.text.slice(0, 20_000) }
  }
  if (message.type === "openmers:app:size" && Number.isFinite(message.height)) {
    const height = Math.min(Math.max(Math.ceil(message.height as number), 0), 20_000)
    return { type: "openmers:app:size", height }
  }
  // a path of this site only, so an app cannot lead a visitor away
  if (message.type === "openmers:app:open" && isSitePath(message.path)) {
    return { type: "openmers:app:open", path: message.path.slice(0, 2000) }
  }
  const { key, value } = message
  if (message.type === "openmers:app:answer" && typeof key === "string") {
    if (!/^[a-zA-Z][a-zA-Z0-9_-]{0,39}$/.test(key) || typeof value !== "string") return null
    return { type: "openmers:app:answer", key, value: value.slice(0, 200) }
  }
  const { id, run, input, file } = message
  if (message.type === "openmers:app:upload" && typeof id === "number" && file instanceof File) {
    return { type: "openmers:app:upload", id, file }
  }
  if (message.type === "openmers:app:run" && typeof id === "number" && typeof run === "string") {
    return { type: "openmers:app:run", id, run, input }
  }
  return fromShopView(message)
}

type Load = Extract<ToFrame, { type: "openmers:app:load" }>

export type AppFrameHost = Pick<Load, "look" | "props" | "shop"> & {
  /** Its scripts, maybe still on their way; `null` when the app is no longer there. */
  page: AppPage | Promise<AppPage | null>
  /** Function run at once with the props as input; the component gets what it answers as `loaded`. */
  load?: string
  /** Runs one of the app's functions; what it throws reaches the page as its message. */
  run(name: string, input: unknown): Promise<unknown>
  /** Puts an image the person picked into the media library; a page of the shop has none. */
  upload?(file: File): Promise<{ id: string; url: string }>
  /** Only a page of the shop has these: variants as the visitor sees them, their cart, passing a page on. */
  items?(variants: string[]): Promise<unknown>
  addToCart?(lines: AppCartLine[]): Promise<unknown>
  share?(what: AppShare): Promise<AppShared>
  /** Calls back whenever the page around the frame changes its look; answers how to stop. */
  watchLook?(changed: (shop: ShopLook) => void): () => void
  onError?(message: string): void
  onSeen?(text: string): void
  onSize?(height: number): void
  onOpen?(path: string): void
  /** The visitor picked something for one of the app's own checkout fields. */
  onAnswer?(key: string, value: string): void
}

/** The outer side of the frame `iframe` (app-frame.html) holds. Answers how to stop listening. */
export function hostAppFrame(iframe: HTMLIFrameElement, host: AppFrameHost): () => void {
  // app-frame.html holds the closed frame the app itself runs in
  const view = () => iframe.contentWindow?.[0]
  const send = (message: ToFrame) => view()?.postMessage(message, "*")
  const answerTo = (message: Extract<FromFrame, { id: number }>): Promise<unknown> => {
    switch (message.type) {
      case "openmers:app:run":
        return host.run(message.run, message.input)
      case "openmers:app:upload":
        if (!host.upload) throw new Error("Files can only be uploaded in the admin")
        return host.upload(message.file)
      case "openmers:app:items":
        if (!host.items) throw new Error("Items can only be shown in the shop")
        return host.items(message.variants)
      case "openmers:app:add":
        if (!host.addToCart) throw new Error('This needs a "cart" part and works in the shop only')
        return host.addToCart(message.lines)
      case "openmers:app:share":
        if (!host.share) throw new Error("Sharing works in the shop only")
        return host.share(message)
    }
  }
  /** Asked for at once, so that it comes while the frame is still starting. */
  const content = (async (): Promise<Load | null> => {
    const first = host.load === undefined ? null : host.run(host.load, host.props ?? {})
    const loaded = first?.then(
      (value) => ({ props: { ...host.props, loaded: value } }),
      (error) => ({ problem: error instanceof Error ? error.message : "The app stopped" }),
    )
    const page = await host.page
    if (!page) return null
    const { look, props, shop } = host
    return { type: "openmers:app:load", ...page, look, props, shop, ...(await loaded) }
  })()
  // whoever gave the page tells the person when it cannot be had
  content.catch(() => undefined)
  const listen = async (event: MessageEvent) => {
    if (!event.source || event.source !== view()) return
    const message = fromFrame(event.data)
    if (!message) return
    switch (message.type) {
      case "openmers:app:ready": {
        const load = await content.catch(() => null)
        return load ? send(load) : undefined
      }
      case "openmers:app:seen":
        return host.onSeen?.(message.text)
      case "openmers:app:error":
        return host.onError?.(message.message)
      case "openmers:app:size":
        return host.onSize?.(message.height)
      case "openmers:app:open":
        return host.onOpen?.(message.path)
      case "openmers:app:answer":
        return host.onAnswer?.(message.key, message.value)
      default: {
        const reply = { type: "openmers:app:result", id: message.id } as const
        try {
          send({ ...reply, ok: true, output: await answerTo(message) })
        } catch (error) {
          const text = error instanceof Error ? error.message : "The app stopped"
          send({ ...reply, ok: false, message: text })
        }
      }
    }
  }
  window.addEventListener("message", listen)
  const unwatch = host.watchLook?.((shop) => send({ type: "openmers:app:theme", shop }))
  send({ type: "openmers:app:hello" })
  return () => {
    unwatch?.()
    window.removeEventListener("message", listen)
  }
}
