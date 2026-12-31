import { Alert, Badge, Button, Text } from "@openmers/ui"
import { Trash2 } from "@openmers/ui/icons"
import { type RefObject, useRef, useState } from "react"
import { m } from "../../paraglide/messages.js"

export const MAX_ATTACHMENT_CSV_CHARS = 200_000

export type CsvAttachment = { name: string; csv: string }

export function useCsvAttachment() {
  const inputRef = useRef<HTMLInputElement>(null)
  const [attachment, setAttachment] = useState<CsvAttachment | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function pick(file: File) {
    setError(null)
    try {
      const csv = await file.text()
      if (csv.length > MAX_ATTACHMENT_CSV_CHARS) {
        setAttachment(null)
        setError(m.the_csv_file_is_larger_than_200_kb())
        return
      }
      setAttachment({ name: file.name.slice(0, 120), csv })
    } catch {
      setAttachment(null)
      setError(m.the_csv_file_could_not_be_read())
    }
  }

  function clear() {
    setAttachment(null)
    setError(null)
    if (inputRef.current) inputRef.current.value = ""
  }

  return { attachment, error, inputRef, pick, clear }
}

export function CsvAttachmentBar({
  attachment,
  error,
  onRemove,
}: {
  attachment: CsvAttachment | null
  error: string | null
  onRemove: () => void
}) {
  if (!attachment && !error) return null
  return (
    <div className="flex flex-col gap-2">
      {attachment && (
        <div className="flex items-center gap-2">
          <Badge color="blue">{m.csv()}</Badge>
          <Text size="small" className="min-w-0 flex-1 truncate">
            {attachment.name}
          </Text>
          <Button
            type="button"
            size="small"
            variant="transparent"
            aria-label={m.remove_attachment()}
            onClick={onRemove}
          >
            <Trash2 aria-hidden />
            {m.remove_2()}
          </Button>
        </div>
      )}
      {error && (
        <Alert variant="error">
          <Text size="small">{error}</Text>
        </Alert>
      )}
    </div>
  )
}

export function CsvFileInput({
  inputRef,
  onPick,
}: {
  inputRef: RefObject<HTMLInputElement | null>
  onPick: (file: File) => void
}) {
  return (
    <input
      ref={inputRef}
      type="file"
      accept=".csv,text/csv"
      className="hidden"
      aria-label={m.attach_csv_file()}
      onChange={(event) => {
        const file = event.target.files?.[0]
        event.target.value = ""
        if (file) onPick(file)
      }}
    />
  )
}
