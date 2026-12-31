import {
  Button,
  Container,
  Heading,
  Input,
  Label,
  Prompt,
  PromptAction,
  PromptCancel,
  PromptContent,
  PromptDescription,
  PromptFooter,
  PromptHeader,
  PromptTitle,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  Text,
  toast,
} from "@openmers/ui"
import { Trash2, Upload } from "@openmers/ui/icons"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { formatBytes, formatDate } from "../../lib/format"
import { usePermissions } from "../../lib/permissions"
import { uploadMedia } from "../../lib/uploadMedia"
import { m } from "../../paraglide/messages.js"

/** Mirrors the server's private upload policy; the server checks both again. */
const ACCEPT =
  "application/pdf,application/zip,application/epub+zip,image/png,image/jpeg,image/webp"
const MAX_BYTES = 100 * 1024 * 1024

const sizeOf = (bytes: number | null) => (bytes === null ? "-" : formatBytes(bytes))

/** Private upload (signed `PUT`, then confirm) and attach as the variant's next file version. */
async function uploadAndAttach(variantId: string, file: File, label: string) {
  const mediaId = await uploadMedia(file, "private")
  return rpc.admin.products.digital.attach({ variantId, mediaId, label })
}

/** Downloadable files of one digital variant; buyers get the newest version. */
export function DigitalFiles({ variantId, sku }: { variantId: string; sku: string }) {
  const queryClient = useQueryClient()
  const { can } = usePermissions()
  const canWrite = can("products:write") && can("media:write")
  const input = { variantId }
  const query = useQuery(rpc.admin.products.digital.list.queryOptions({ input }))
  const [file, setFile] = useState<File | null>(null)
  const [label, setLabel] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [removeId, setRemoveId] = useState<string | null>(null)
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: rpc.admin.products.digital.list.key({ input }) })

  const upload = useMutation({
    mutationFn: (f: File) => uploadAndAttach(variantId, f, label.trim()),
    onSuccess: async () => {
      setFile(null)
      setLabel("")
      toast.success(m.file_attached())
      await refresh()
    },
    onError: (e) => setError(toApiError(e).message),
  })
  const remove = useMutation({
    mutationFn: (mediaId: string) => rpc.admin.products.digital.remove({ variantId, mediaId }),
    onSuccess: async () => {
      setRemoveId(null)
      toast.success(m.file_removed())
      await refresh()
    },
    onError: (e) => toast.error(toApiError(e).message),
  })

  function submit() {
    if (!file) return setError(m.choose_a_file())
    if (file.size > MAX_BYTES) return setError(m.file_must_be_100_mb_or_smaller())
    if (!/^[^/\\]{1,120}$/.test(label.trim())) {
      return setError(m.name_must_be_1_120_characters_without_slashes())
    }
    setError(null)
    upload.mutate(file)
  }

  return (
    <Container className="flex flex-col gap-3">
      <Heading level="h3">{m.downloadable_files({ sku })}</Heading>
      {query.error ? (
        <Text role="alert" className="text-destructive">
          {toApiError(query.error).message}
        </Text>
      ) : !query.data ? (
        <Skeleton className="mx-6 h-12" />
      ) : query.data.items.length === 0 ? (
        <Text className="text-muted-foreground">{m.no_file_yet_buyers_receive_nothing()}</Text>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHeaderCell>{m.name()}</TableHeaderCell>
              <TableHeaderCell>{m.version()}</TableHeaderCell>
              <TableHeaderCell>{m.type()}</TableHeaderCell>
              <TableHeaderCell className="text-end">{m.size()}</TableHeaderCell>
              <TableHeaderCell>{m.added_2()}</TableHeaderCell>
              <TableHeaderCell />
            </TableRow>
          </TableHeader>
          <TableBody>
            {query.data.items.map((item) => (
              <TableRow key={`${item.mediaId}-${item.version}`}>
                <TableCell>{item.label ?? "-"}</TableCell>
                <TableCell>{item.version}</TableCell>
                <TableCell>{item.mime ?? "-"}</TableCell>
                <TableCell className="text-end">{sizeOf(item.bytes)}</TableCell>
                <TableCell>{formatDate(item.createdAt)}</TableCell>
                <TableCell className="text-end">
                  {canWrite ? (
                    <Button
                      variant="secondary"
                      size="small"
                      onClick={() => setRemoveId(item.mediaId)}
                    >
                      <Trash2 aria-hidden />
                      {m.remove_2()}
                    </Button>
                  ) : null}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {canWrite ? (
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1">
            <Label htmlFor={`file-${variantId}`}>{m.file_pdf_zip_epub_or_image()}</Label>
            <Input
              id={`file-${variantId}`}
              type="file"
              accept={ACCEPT}
              onChange={(e) => {
                const picked = e.target.files?.[0] ?? null
                setFile(picked)
                if (picked && !label) setLabel(picked.name.slice(0, 120))
              }}
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor={`label-${variantId}`}>{m.name_shown_to_buyers()}</Label>
            <Input
              id={`label-${variantId}`}
              value={label}
              maxLength={120}
              onChange={(e) => setLabel(e.target.value)}
            />
          </div>
          <Button isLoading={upload.isPending} onClick={submit}>
            <Upload aria-hidden />
            {m.upload_and_attach()}
          </Button>
        </div>
      ) : null}
      {error ? (
        <Text role="alert" className="text-destructive">
          {error}
        </Text>
      ) : null}
      <Prompt open={removeId !== null} onOpenChange={(open) => !open && setRemoveId(null)}>
        <PromptContent>
          <PromptHeader>
            <PromptTitle>{m.remove_file()}</PromptTitle>
            <PromptDescription>
              {m.new_buyers_no_longer_receive_it_existing_buyers()}
            </PromptDescription>
          </PromptHeader>
          <PromptFooter>
            <PromptCancel disabled={remove.isPending}>{m.keep_2()}</PromptCancel>
            <PromptAction
              isLoading={remove.isPending}
              onClick={() => removeId && remove.mutate(removeId)}
            >
              {m.remove_2()}
            </PromptAction>
          </PromptFooter>
        </PromptContent>
      </Prompt>
    </Container>
  )
}
