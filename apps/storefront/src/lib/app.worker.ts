import type { AppScripts } from "@openmers/app-view/page"
import { startRemote, type ToRemote } from "@openmers/app-view/remote"

// An app's code runs here, apart from the page: no document, no cookies, no storage. Its only way out are messages, which
// the page checks. The policy this file is served with closes the network (`default-src 'none'`); taking the functions
// away as well says so at once.

export type ToWorker = { type: "start"; code: string; props: Record<string, unknown> } | ToRemote

const CLOSED = [
  ...["fetch", "XMLHttpRequest", "WebSocket", "WebSocketStream", "WebTransport", "EventSource"],
  ...["indexedDB", "caches", "cookieStore", "navigator", "BroadcastChannel", "Worker"],
  ...["SharedWorker", "importScripts", "webkitRequestFileSystem", "webkitRequestFileSystemSync"],
]
for (let holder: object | null = globalThis; holder; holder = Object.getPrototypeOf(holder)) {
  for (const name of CLOSED) Reflect.deleteProperty(holder, name)
}

const post = globalThis.postMessage.bind(globalThis) as (message: unknown) => void
const report = (error: unknown) =>
  post({
    type: "openmers:app:error",
    message: error instanceof Error ? error.message : String(error),
  })

/** Presses from before the app was there wait for it. */
let app: Promise<ReturnType<typeof startRemote>> | undefined

async function start(code: string, props: Record<string, unknown>) {
  const { default: page } = (await import(/* @vite-ignore */ code)) as { default: AppScripts }
  return startRemote(page, props, post)
}

const waiting: ToRemote[] = []
addEventListener("message", ({ data }: MessageEvent<ToWorker>) => {
  if (data.type === "start") {
    app = start(data.code, data.props)
    app.then((running) => waiting.splice(0).forEach(running.receive), report)
  } else if (app) app.then((running) => running.receive(data), report)
  else waiting.push(data)
})
