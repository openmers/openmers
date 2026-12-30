import { type AppPage, hostAppFrame } from "@openmers/contract/appFrame"
import { useEffect, useRef } from "react"
import { rpc } from "../../lib/api"
import { resolveImageUrl, uploadMedia } from "../../lib/uploadMedia"
import { m } from "../../paraglide/messages.js"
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
  inShop,
  onError,
  look,
  onSeen,
  onOpen,
}: {
  page: AppPage & { uploads: boolean; load: string | null }
  target: AppTarget
  title: string
  /** For a view of the shop: what the component gets there. */
  props?: Record<string, unknown>
  /** Shown as visitors see it, in the look of the shop. */
  inShop?: boolean
  onError: (message: string) => void
  /** Asks the page for its text, after pressing these buttons. */
  look?: string[]
  onSeen?: (text: string) => void
  /** The app wants to lead somewhere; only a page of the app itself is asked. */
  onOpen?: (path: string) => void
}) {
  const frame = useRef<HTMLIFrameElement>(null)
  useEffect(() => {
    if (!frame.current) return
    return hostAppFrame(frame.current, {
      page: { entry: page.entry, modules: page.modules },
      look,
      props,
      load: page.load ?? undefined,
      onError,
      onSeen,
      onOpen,
      upload: async (file) => {
        if (!page.uploads) throw new Error(m.uploads_work_once_the_app_is_applied())
        if (!file.type.startsWith("image/")) throw new Error(m.only_images_can_be_uploaded())
        return upload(file).catch((error) => {
          throw new Error(serverErrorMessage(error))
        })
      },
      run: async (run, input) => {
        const result = await rpc.admin.storeApps.run({ target, run, input }).catch((error) => {
          throw new Error(serverErrorMessage(error))
        })
        if (!result.ok) throw new Error(result.message ?? m.the_app_stopped())
        return result.output
      },
    })
  }, [page, target, props, onError, look, onSeen, onOpen])

  return (
    <iframe
      ref={frame}
      title={title}
      src={`${import.meta.env.BASE_URL}${inShop ? "app-frame-shop" : "app-frame"}`}
      className="block min-h-96 w-full flex-1 rounded-lg bg-background shadow-(--elevation-card)"
    />
  )
}
