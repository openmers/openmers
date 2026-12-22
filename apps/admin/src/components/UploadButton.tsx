import { Button, toast } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useRef } from "react"
import { rpc } from "../lib/api"
import { toApiError } from "../lib/apiError"
import { uploadMedia } from "../lib/uploadMedia"

/** Sends one file to the media library; images go public, other files private. Needs `media:write`. */
export function UploadButton({
  accept,
  label = "Upload file",
  onUploaded,
}: {
  accept: string
  /** Accessible name of the file field. */
  label?: string
  onUploaded?: (mediaId: string) => void
}) {
  const queryClient = useQueryClient()
  const input = useRef<HTMLInputElement>(null)
  const upload = useMutation({
    mutationFn: (file: File) =>
      uploadMedia(file, file.type.startsWith("image/") ? "public" : "private"),
    onSuccess: (mediaId) => {
      toast.success("File uploaded")
      void queryClient.invalidateQueries({ queryKey: rpc.admin.media.key() })
      onUploaded?.(mediaId)
    },
    onError: (failure) => toast.error(toApiError(failure).message),
  })
  return (
    <>
      <input
        ref={input}
        type="file"
        accept={accept}
        aria-label={label}
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ""
          if (file) upload.mutate(file)
        }}
      />
      <Button
        type="button"
        size="small"
        variant="secondary"
        className="shrink-0"
        isLoading={upload.isPending}
        onClick={() => input.current?.click()}
      >
        Upload
      </Button>
    </>
  )
}
