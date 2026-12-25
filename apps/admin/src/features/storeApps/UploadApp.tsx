import { Button, toast } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useRef } from "react"
import { rpc } from "../../lib/api"
import { m } from "../../paraglide/messages.js"
import { serverErrorMessage } from "../apps/appsForm"
import { type AppFolder, readAppFolder } from "./appFolder"

/**
 * Turns a folder written in the developer's own editor into a draft, or replaces the files of `draft`.
 * Nothing goes live by it: the draft is reviewed and applied like one of the assistant's.
 */
export function UploadApp({ draft }: { draft?: string }) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const input = useRef<HTMLInputElement>(null)
  const { drafts, key } = rpc.admin.storeApps
  const upload = useMutation({
    mutationFn: async (folder: AppFolder) => {
      const id = draft ?? (await drafts.create({ key: folder.key })).id
      const before = (await drafts.review({ id })).files
      const gone = before.filter((old) => !folder.files.some(({ name }) => name === old.name))
      const files = [...folder.files, ...gone.map(({ name }) => ({ name, text: null }))]
      await drafts.files.write({ id, files })
      return id
    },
    onSuccess: (draftId) => {
      toast.success(m.files_are_in_the_draft())
      void navigate({ to: "/settings/apps/drafts/$draftId", params: { draftId } })
    },
    onError: (error) => toast.error(serverErrorMessage(error)),
    onSettled: () => queryClient.invalidateQueries({ queryKey: key() }),
  })
  const read = async (chosen: File[]) => {
    const folder = await readAppFolder(chosen)
    if (folder.files.some(({ name }) => name === "app.json")) upload.mutate(folder)
    else toast.error(m.this_folder_has_no_app_json())
  }
  return (
    <>
      <input
        ref={input}
        type="file"
        multiple
        // Every browser knows it, the types of React do not.
        {...{ webkitdirectory: "" }}
        aria-label={m.folder_of_the_app()}
        className="hidden"
        onChange={(event) => {
          const chosen = [...(event.target.files ?? [])]
          event.target.value = ""
          if (chosen.length > 0) void read(chosen)
        }}
      />
      <Button
        type="button"
        variant="secondary"
        isLoading={upload.isPending}
        onClick={() => input.current?.click()}
      >
        {draft ? m.replace_files() : m.upload_app()}
      </Button>
    </>
  )
}
