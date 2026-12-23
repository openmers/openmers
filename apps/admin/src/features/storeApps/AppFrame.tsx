import { useEffect, useRef } from "react"
import { type AppPage, fromFrame, type ToFrame } from "../../appFrame/protocol"
import { rpc } from "../../lib/api"
import { serverErrorMessage } from "../apps/appsForm"

export type AppTarget = { key: string } | { draft: string }

/** Shows an app's page in a frame with no origin and no network; its calls are made here, as the admin. */
export function AppFrame({
  page,
  target,
  title,
  onError,
  look,
  onSeen,
}: {
  page: AppPage
  target: AppTarget
  title: string
  onError: (message: string) => void
  /** Asks the page for its text, after pressing these buttons. */
  look?: string[]
  onSeen?: (text: string) => void
}) {
  const frame = useRef<HTMLIFrameElement>(null)
  useEffect(() => {
    // app-frame.html holds the closed frame the app itself runs in
    const view = () => frame.current?.contentWindow?.[0]
    const send = (message: ToFrame) => view()?.postMessage(message, "*")
    const listen = async (event: MessageEvent) => {
      if (!event.source || event.source !== view()) return
      const message = fromFrame(event.data)
      if (message?.type === "openmers:app:ready") {
        send({ type: "openmers:app:load", entry: page.entry, modules: page.modules, look })
      }
      if (message?.type === "openmers:app:seen") onSeen?.(message.text)
      if (message?.type === "openmers:app:error") onError(message.message)
      if (message?.type !== "openmers:app:run") return
      const { id, run, input } = message
      const reply = { type: "openmers:app:result", id } as const
      try {
        const result = await rpc.admin.storeApps.run({ target, run, input })
        if (result.ok) send({ ...reply, ok: true, output: result.output })
        else send({ ...reply, ok: false, message: result.message ?? "The app stopped" })
      } catch (error) {
        send({ ...reply, ok: false, message: serverErrorMessage(error) })
      }
    }
    window.addEventListener("message", listen)
    return () => window.removeEventListener("message", listen)
  }, [page, target, onError, look, onSeen])

  return (
    <iframe
      ref={frame}
      title={title}
      src={`${import.meta.env.BASE_URL}app-frame.html`}
      className="block min-h-96 w-full flex-1 rounded-lg bg-background shadow-elevation-card-rest"
    />
  )
}
