import { MediaGallery, toast } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { IMAGE_ACCEPT } from "../../lib/richTextImageUpload"
import { uploadMedia } from "../../lib/uploadMedia"
import { m } from "../../paraglide/messages.js"
import { RemoveButton } from "../RemoveButton"
import { fitting } from "./fitting"
import { LibraryPicker } from "./LibraryPicker"
import { MediaDropzone } from "./MediaDropzone"

/** The one picture of a record, above its title. A new file is stored at once, the choice with the form. */
export function CoverImage({
  label,
  hint,
  value,
  stored,
  disabled,
  onChange,
}: {
  label: string
  /** Where the picture shows. */
  hint: string
  /** Media id, or empty for none. */
  value: string
  /** What the record had when it was read, with its address. */
  stored?: { id: string; url: string } | null
  disabled: boolean
  onChange: (mediaId: string) => void
}) {
  const queryClient = useQueryClient()
  const { can } = usePermissions()
  const [chosen, setChosen] = useState<{ id: string; url: string } | null>(null)
  const url = [chosen, stored].find((item) => item?.id === value)?.url

  const upload = useMutation({
    mutationFn: async (file: File) => ({
      id: await uploadMedia(file, "public"),
      url: URL.createObjectURL(file),
    }),
    onSuccess: (next) => {
      setChosen(next)
      onChange(next.id)
      void queryClient.invalidateQueries({ queryKey: rpc.admin.media.key() })
    },
    onError: (failure) =>
      toast.error(
        failure instanceof Error && failure.constructor === Error
          ? failure.message
          : toApiError(failure).message,
      ),
  })

  const library = disabled ? null : (
    <LibraryPicker
      taken={[value]}
      disabled={upload.isPending}
      onPick={({ id, src }) => {
        setChosen({ id, url: src })
        onChange(id)
      }}
    />
  )
  if (value && url)
    return (
      <MediaGallery
        items={[{ id: value, src: url, alt: label }]}
        title={label}
        actions={
          disabled ? null : (
            <>
              {library}
              <RemoveButton name={label} onClick={() => onChange("")} />
            </>
          )
        }
      />
    )
  return (
    <MediaDropzone
      label={label}
      hint={hint}
      accept={IMAGE_ACCEPT}
      multiple={false}
      busy={upload.isPending}
      library={library}
      onFiles={
        !disabled && can("media:write")
          ? (files) => {
              const [file] = fitting(files)
              if (file) upload.mutate(file)
            }
          : undefined
      }
    />
  )
}
