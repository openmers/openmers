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
import { UploadButton } from "../../components/UploadButton"
import { rpc } from "../../lib/api"
import { usePermissions } from "../../lib/permissions"

const ALL = "all"
/** Values are list `mime` filters: a trailing "/" matches the whole type. */
const KINDS = [
  { value: "image/", label: "Images" },
  { value: "video/", label: "Videos" },
  { value: "application/pdf", label: "PDF" },
  { value: "other", label: "Other" },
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
      <Heading level="h2" className="mr-auto">
        Media
      </Heading>
      <DataTableSearch className="w-56 min-w-0 max-w-full" placeholder="Search name or text" />
      <Select
        size="small"
        value={mime ?? ALL}
        onValueChange={(value) => onMimeChange(value === ALL ? undefined : value)}
      >
        <SelectTrigger aria-label="Type filter" className="w-36">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>All types</SelectItem>
          {KINDS.map((kind) => (
            <SelectItem key={kind.value} value={kind.value}>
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
          <SelectTrigger aria-label="Folder" className="w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All folders</SelectItem>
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
