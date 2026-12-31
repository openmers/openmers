/**
 * Typed `postMessage` protocol between the chat host and the admin screens embedded in its Admin tab.
 * Both sides are the same app on the same origin; anything else is dropped silently.
 */

/** Host → embedded admin. `keys` are TanStack Query key prefixes to refetch. */
export type HostMessage =
  | { type: "navigate"; path: string }
  | { type: "dataChanged"; keys: unknown[][] }
  | { type: "openSearch" }

/** Embedded admin → host. `path` never carries the `embedded` flag. */
export type AdminMessage =
  | { type: "ready" }
  | { type: "routeChanged"; path: string }
  | { type: "openmers:page"; path: string; title?: string }

export type BridgeMessage = HostMessage | AdminMessage

/** Store preview element picked in the cross-origin storefront iframe. */
export type StoreElement = { selector: string; text: string; path: string }

/** Host ↔ store preview protocol (the storefront is another origin). */
export type StoreMessage =
  | { type: "openmers:pick:start" }
  | { type: "openmers:pick:stop" }
  /** Settings of a sales tool as they are typed, when the others were saved, and the step to show. */
  | {
      type: "openmers:offer"
      config: Record<string, unknown>
      at: number
      step?: string
      /** Settings that may be chosen next. */
      ahead: Record<string, unknown>[]
    }
  /** The page in the frame cannot show them; it has to be loaded with them. */
  | { type: "openmers:offer:load" }
  | ({ type: "openmers:pick" } & StoreElement)

export const EMBEDDED_PARAM = "embedded"

const isPath = (value: unknown): value is string =>
  typeof value === "string" && value.startsWith("/") && !value.startsWith("//")

const storeValidators: Record<StoreMessage["type"], (data: Record<string, unknown>) => boolean> = {
  "openmers:pick:start": () => true,
  "openmers:pick:stop": () => true,
  "openmers:offer": (data) => typeof data.config === "object" && data.config !== null,
  "openmers:offer:load": () => true,
  "openmers:pick": (data) =>
    typeof data.selector === "string" &&
    data.selector.length > 0 &&
    data.selector.length <= 200 &&
    typeof data.text === "string" &&
    data.text.length <= 80 &&
    isPath(data.path) &&
    data.path.length <= 200,
}

const validators: Record<BridgeMessage["type"], (data: Record<string, unknown>) => boolean> = {
  navigate: (data) => isPath(data.path),
  dataChanged: (data) => Array.isArray(data.keys) && data.keys.every(Array.isArray),
  openSearch: () => true,
  ready: () => true,
  routeChanged: (data) => isPath(data.path),
  "openmers:page": (data) =>
    isPath(data.path) &&
    (data.title === undefined || (typeof data.title === "string" && data.title.length <= 120)),
}

/** Pure parser: the message when `data` is a well-formed message of one of `accepted`, else `null`. */
export function parseMessage<T extends BridgeMessage>(
  data: unknown,
  accepted: readonly T["type"][],
): T | null {
  if (typeof data !== "object" || data === null) return null
  const record = data as Record<string, unknown>
  const type = record.type as T["type"]
  if (!accepted.includes(type)) return null
  return validators[type](record) ? (record as T) : null
}

/** Pure parser for messages exchanged with the cross-origin store preview iframe. */
export function parseStoreMessage(
  data: unknown,
  accepted: readonly StoreMessage["type"][],
): StoreMessage | null {
  if (typeof data !== "object" || data === null) return null
  const record = data as Record<string, unknown>
  const type = record.type as StoreMessage["type"]
  if (!accepted.includes(type)) return null
  return storeValidators[type](record) ? (record as StoreMessage) : null
}

/**
 * Listens for messages from `source()` on exactly `origin` (the preview iframe and its origin).
 * Both the origin and the source window are required; anything else is dropped.
 */
export function listenStoreBridge(
  self: Window,
  source: () => MessageEventSource | null | undefined,
  origin: string,
  accepted: readonly StoreMessage["type"][],
  onMessage: (message: StoreMessage) => void,
) {
  function handle(event: MessageEvent) {
    if (event.origin !== origin) return
    const expected = source()
    if (!expected || event.source !== expected) return
    const message = parseStoreMessage(event.data, accepted)
    if (message) onMessage(message)
  }
  self.addEventListener("message", handle)
  return () => self.removeEventListener("message", handle)
}

/** Posts to the store preview restricted to its explicit origin (never `*`). */
export function sendStoreBridge(
  target: Window | null | undefined,
  targetOrigin: string,
  message: StoreMessage,
) {
  if (!targetOrigin || targetOrigin === "*") return
  target?.postMessage(message, targetOrigin)
}

/**
 * Listens on `self` for messages from `source()` (the iframe's window on the host, `window.parent` in
 * the admin) on the same origin. Returns the unsubscribe function.
 */
export function listenBridge<T extends BridgeMessage>(
  self: Window,
  source: () => MessageEventSource | null | undefined,
  accepted: readonly T["type"][],
  onMessage: (message: T) => void,
) {
  function handle(event: MessageEvent) {
    if (event.origin !== self.location.origin) return
    const expected = source()
    if (!expected || event.source !== expected) return
    const message = parseMessage<T>(event.data, accepted)
    if (message) onMessage(message)
  }
  self.addEventListener("message", handle)
  return () => self.removeEventListener("message", handle)
}

/** Posts to `target` restricted to our own origin (never `*`). */
export function sendBridge(target: Window | null | undefined, message: BridgeMessage) {
  target?.postMessage(message, globalThis.location.origin)
}

/** `path` with `embedded=1` added; keeps the rest of the search and hash. */
export function withEmbedded(path: string): string {
  const url = new URL(path, "http://admin.local")
  url.searchParams.set(EMBEDDED_PARAM, "1")
  return url.pathname + url.search + url.hash
}

/** `path` with the `embedded` flag removed (what the host shows in its address bar). */
export function withoutEmbedded(path: string): string {
  const url = new URL(path, "http://admin.local")
  url.searchParams.delete(EMBEDDED_PARAM)
  return url.pathname + url.search + url.hash
}
