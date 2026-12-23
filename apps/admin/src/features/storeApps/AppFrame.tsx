import { type AppPage, hostAppFrame } from "@openmers/contract/appFrame"
import { useEffect, useRef } from "react"
import { rpc } from "../../lib/api"
import { resolveImageUrl, uploadMedia } from "../../lib/uploadMedia"
import { serverErrorMessage } from "../apps/appsForm"

export type AppTarget = { key: string } | { draft: string }

async function upload(file: File) {
  const id = await uploadMedia(file, "public")
  return { id, url: await resolveImageUrl(id) }
}

/** Shows an app's page in a frame with no origin and no network; its calls are made here, as the admin. */
export function AppFrame({
  page,
  target,
  title,
  props,
  onError,
  look,
  onSeen,
}: {
  page: AppPage & { uploads: boolean }
  target: AppTarget
  title: string
  /** For a view of the shop: what the component gets there. */
  props?: Record<string, unknown>
  onError: (message: string) => void
  /** Asks the page for its text, after pressing these buttons. */
  look?: string[]
  onSeen?: (text: string) => void
}) {
  const frame = useRef<HTMLIFrameElement>(null)
  useEffect(() => {
    if (!frame.current) return
    return hostAppFrame(frame.current, {
      page: { entry: page.entry, modules: page.modules, look, props },
      onError,
      onSeen,
      upload: async (file) => {
        if (!page.uploads) throw new Error("Uploads work once the app is applied")
        if (!file.type.startsWith("image/")) throw new Error("Only images can be uploaded")
        return upload(file).catch((error) => {
          throw new Error(serverErrorMessage(error))
        })
      },
      run: async (run, input) => {
        const result = await rpc.admin.storeApps.run({ target, run, input }).catch((error) => {
          throw new Error(serverErrorMessage(error))
        })
        if (!result.ok) throw new Error(result.message ?? "The app stopped")
        return result.output
      },
    })
  }, [page, target, props, onError, look, onSeen])

  return (
    <iframe
      ref={frame}
      title={title}
      src={`${import.meta.env.BASE_URL}app-frame.html`}
      className="block min-h-96 w-full flex-1 rounded-lg bg-background shadow-elevation-card-rest"
    />
  )
}
