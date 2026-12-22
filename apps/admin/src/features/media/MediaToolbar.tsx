import {
  DataTableToolbar,
  Heading,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@openmers/ui"
import { UploadButton } from "../../components/UploadButton"
import { usePermissions } from "../../lib/permissions"

const ALL = "all"
/** Values are list `mime` filters: a trailing "/" matches the whole type. */
const KINDS = [
  { value: "image/", label: "Images" },
  { value: "application/pdf", label: "PDF" },
  { value: "other", label: "Other" },
]
/** Mirrors the server's admin upload policies. */
const ACCEPT =
  "image/png,image/jpeg,image/webp,image/gif,application/pdf,application/zip,application/epub+zip"

/** Media title row: type filter and, with media:write, an upload button. */
export function MediaToolbar({
  mime,
  onMimeChange,
}: {
  mime: string | undefined
  onMimeChange: (mime: string | undefined) => void
}) {
  const { can } = usePermissions()

  return (
    <DataTableToolbar className="flex-wrap gap-2">
      <Heading level="h2" className="mr-auto">
        Media
      </Heading>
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
      {can("media:write") ? <UploadButton accept={ACCEPT} /> : null}
    </DataTableToolbar>
  )
}
