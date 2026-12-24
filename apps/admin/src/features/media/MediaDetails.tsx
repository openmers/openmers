import {
  Alert,
  Button,
  Drawer,
  DrawerBody,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
  Hint,
  Input,
  Label,
  Textarea,
  toast,
} from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { UploadButton } from "../../components/UploadButton"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import type { MediaRow } from "./MediaPage"
import { MediaUsageList } from "./MediaUsageList"

/** One file: its name, alternative text and folder, where it is used, and a new file in its place. */
export function MediaDetails({ file }: { file: MediaRow }) {
  const [open, setOpen] = useState(false)
  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger asChild>
        <Button size="small" variant="secondary" aria-label={`Edit ${file.id}`}>
          Edit
        </Button>
      </DrawerTrigger>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>{file.fileName ?? file.id}</DrawerTitle>
          <DrawerDescription>Name, text and folder of this file.</DrawerDescription>
        </DrawerHeader>
        <DrawerBody className="flex flex-col gap-6 overflow-y-auto">
          <MediaForm file={file} onDone={() => setOpen(false)} />
          <MediaUsageList id={file.id} />
        </DrawerBody>
      </DrawerContent>
    </Drawer>
  )
}

function MediaForm({ file, onDone }: { file: MediaRow; onDone: () => void }) {
  const queryClient = useQueryClient()
  const [values, setValues] = useState({
    fileName: file.fileName ?? "",
    alt: file.alt ?? "",
    folder: file.folder ?? "",
  })
  const saved = (message: string) => {
    toast.success(message)
    void queryClient.invalidateQueries({ queryKey: rpc.admin.media.key() })
    onDone()
  }
  const save = useMutation({
    mutationFn: () =>
      rpc.admin.media.update({
        id: file.id,
        fileName: values.fileName.trim() || undefined,
        alt: values.alt.trim() || null,
        folder: values.folder.trim() || null,
      }),
    onSuccess: () => saved("File saved"),
  })
  const replace = useMutation({
    mutationFn: (withId: string) => rpc.admin.media.replace({ id: file.id, withId }),
    onSuccess: () => saved("File replaced"),
  })
  const error = save.error ?? replace.error

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    save.mutate()
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={submit}>
      {file.videoUrl ? (
        <video
          src={file.videoUrl}
          controls
          muted
          preload="metadata"
          aria-label={file.fileName ?? file.id}
          className="max-h-60 w-full rounded-md bg-muted"
        />
      ) : null}
      {file.image && file.mime?.startsWith("image/") ? (
        <img
          src={file.image.url}
          alt={file.alt ?? ""}
          className="max-h-60 w-full rounded-md bg-muted object-contain"
        />
      ) : null}
      {error ? <Alert variant="error">{toApiError(error).message}</Alert> : null}
      <div className="flex flex-col gap-1">
        <Label htmlFor="media-name">File name</Label>
        <Input
          id="media-name"
          maxLength={200}
          value={values.fileName}
          onChange={(event) => setValues({ ...values, fileName: event.target.value })}
        />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="media-alt">Alternative text</Label>
        <Textarea
          id="media-alt"
          maxLength={500}
          value={values.alt}
          onChange={(event) => setValues({ ...values, alt: event.target.value })}
        />
        <Hint>Read out to people who cannot see the picture. Empty: the product name is used.</Hint>
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="media-folder">Folder</Label>
        <Input
          id="media-folder"
          maxLength={60}
          placeholder="Banners"
          value={values.folder}
          onChange={(event) => setValues({ ...values, folder: event.target.value })}
        />
      </div>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <UploadButton
            accept={file.mime ?? ""}
            label="Replace file"
            text="Replace file"
            onUploaded={(withId) => replace.mutate(withId)}
          />
        </div>
        <Button type="submit" size="small" isLoading={save.isPending || replace.isPending}>
          Save
        </Button>
      </div>
    </form>
  )
}
