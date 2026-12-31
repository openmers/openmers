import {
  DataTableSearch,
  DataTableToolbar,
  Heading,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { OptionIcon } from "../../components/OptionIcon"
import { UploadButton } from "../../components/UploadButton"
import { rpc } from "../../lib/api"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"

const ALL = "all"
/** Values are list `mime` filters: a trailing "/" matches the whole type. */
const KINDS = [
  { value: "image/", label: m.images() },
  { value: "video/", label: m.videos() },
  { value: "application/pdf", label: "PDF" },
  { value: "other", label: m.other() },
]
/** Mirrors the server's admin upload policies. */
const ACCEPT =
  "image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm,application/pdf,application/zip,application/epub+zip"

/** Media title row: type filter and, with media:write, an upload button. */
export function MediaToolbar({
  mime,
  folder,
  onMimeChange,
  onFolderChange,
}: {
  mime: string | undefined
  folder: string | undefined
  onMimeChange: (mime: string | undefined) => void
  onFolderChange: (folder: string | undefined) => void
}) {
  const folders = useQuery(rpc.admin.media.folders.queryOptions({ input: {} })).data?.items ?? []
  const { can } = usePermissions()

  return (
    <DataTableToolbar className="flex-wrap gap-2">
      <Heading level="h2" className="me-auto">
        {m.media()}
      </Heading>
      <DataTableSearch className="w-56 min-w-0 max-w-full" placeholder={m.search_name_or_text()} />
      <Select
        size="small"
        value={mime ?? ALL}
        onValueChange={(value) => onMimeChange(value === ALL ? undefined : value)}
      >
        <SelectTrigger aria-label={m.type_filter()} className="w-36">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>
            <OptionIcon of="all" />
            {m.all_types()}
          </SelectItem>
          {KINDS.map((kind) => (
            <SelectItem key={kind.value} value={kind.value}>
              <OptionIcon of={kind.value} />
              {kind.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {folders.length > 0 ? (
        <Select
          size="small"
          value={folder ?? ALL}
          onValueChange={(value) => onFolderChange(value === ALL ? undefined : value)}
        >
          <SelectTrigger aria-label={m.folder()} className="w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{m.all_folders()}</SelectItem>
            {folders.map((name) => (
              <SelectItem key={name} value={name}>
                {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : null}
      {can("media:write") ? <UploadButton accept={ACCEPT} /> : null}
    </DataTableToolbar>
  )
}
