import {
  Alert,
  Button,
  FocusModal,
  FocusModalBody,
  FocusModalContent,
  FocusModalDescription,
  FocusModalFooter,
  FocusModalHeader,
  FocusModalTitle,
  Hint,
  Input,
  Label,
  Textarea,
  toast,
} from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useRef, useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { repeatable } from "../../lib/repeatable"
import { Counts, RowErrors, RowWarnings } from "./ProductImportResult"
import {
  type ImportResult,
  MAX_CHARS_PER_CHUNK,
  mergeProductImportResults,
  type ProductImportChunk,
  splitProductCsv,
} from "./productImportChunks"

// The server caps each request, not the whole paste; text is split into chunks before sending.
const MAX_PASTE_CHARS = MAX_CHARS_PER_CHUNK * 10

const EXAMPLE =
  "sku,name,taxCategoryCode,price,stock,status\nMUG-1,Blue mug,standard,19.90,25,active"

type Progress = { part: number; total: number }

class ImportRunError extends Error {
  constructor(
    readonly runId: number,
    message: string,
    readonly dryRun: boolean,
  ) {
    super(message)
  }
}

function writtenRows(result: ImportResult | null): number {
  if (!result) return 0
  return result.counts.created + result.counts.updated + result.counts.unchanged
}

/** Product list CSV import: read or paste, preview counts and row errors, then confirm. */
export function ProductImportButton() {
  const { can } = usePermissions()
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [text, setText] = useState("")
  const [fileName, setFileName] = useState<string | null>(null)
  const [preview, setPreview] = useState<ImportResult | null>(null)
  const [imported, setImported] = useState<ImportResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [progress, setProgress] = useState<Progress | null>(null)
  const runIdRef = useRef(0)

  const run = useMutation({
    mutationFn: async (dryRun: boolean) => {
      const runId = ++runIdRef.current
      let chunks: ProductImportChunk[]
      try {
        chunks = splitProductCsv(text)
      } catch (failure) {
        throw new ImportRunError(
          runId,
          failure instanceof Error ? failure.message : "Could not split the CSV",
          dryRun,
        )
      }
      let merged: ImportResult | null = null
      for (const [index, chunk] of chunks.entries()) {
        // Editing the text invalidates this run; do not send (or apply) the stale remainder.
        if (runId !== runIdRef.current) return { runId, result: null }
        setProgress({ part: index + 1, total: chunks.length })
        try {
          const next = await repeatable(() =>
            rpc.admin.products.importCsv({ csv: chunk.text, dryRun }),
          )
          merged = mergeProductImportResults(merged, next, chunk)
        } catch (failure) {
          const part = `Part ${index + 1} of ${chunks.length} failed`
          const detail =
            dryRun || writtenRows(merged) === 0
              ? part
              : `${part} after ${writtenRows(merged)} rows were written; re-running is safe (upsert)`
          throw new ImportRunError(runId, `${detail}: ${toApiError(failure).message}`, dryRun)
        }
      }
      return { runId, result: merged }
    },
    onSuccess: ({ runId, result }) => {
      if (runId !== runIdRef.current) return
      setProgress(null)
      if (!result) return
      setError(null)
      if (result.dryRun) {
        setPreview(result)
        setImported(null)
        return
      }
      setPreview(null)
      setImported(result)
      toast.success(`Import: ${writtenRows(result)} rows, ${result.counts.failed} errors`)
      void queryClient.invalidateQueries({ queryKey: rpc.admin.products.key() })
    },
    onError: (failure) => {
      if (failure instanceof ImportRunError && failure.runId !== runIdRef.current) return
      setProgress(null)
      setError(failure instanceof ImportRunError ? failure.message : toApiError(failure).message)
      // A failed import may still have committed earlier chunks.
      if (failure instanceof ImportRunError && !failure.dryRun) {
        void queryClient.invalidateQueries({ queryKey: rpc.admin.products.key() })
      }
    },
  })

  if (!can("products:write")) return null

  function reset() {
    runIdRef.current++
    setText("")
    setFileName(null)
    setPreview(null)
    setImported(null)
    setError(null)
    setProgress(null)
  }
  function changeText(value: string) {
    runIdRef.current++
    setText(value)
    setPreview(null)
    setImported(null)
    setError(null)
    setProgress(null)
  }
  async function readFile(file: File | undefined) {
    if (!file) return
    setFileName(file.name)
    changeText(await file.text())
  }

  const shown = imported ?? preview
  const validRows = preview ? preview.total - preview.counts.failed : 0

  return (
    <>
      <Button size="small" variant="secondary" onClick={() => setOpen(true)}>
        Import CSV
      </Button>
      <FocusModal
        open={open}
        onOpenChange={(next) => {
          setOpen(next)
          if (!next) reset()
        }}
      >
        <FocusModalContent>
          <FocusModalHeader>
            <FocusModalTitle>Import products from CSV</FocusModalTitle>
          </FocusModalHeader>
          <FocusModalBody className="flex flex-col gap-3">
            <FocusModalDescription>
              Paste CSV text or read a file. Preview first; the import runs through the same upsert
              path as the bulk API. Empty cells leave stored values unchanged.
            </FocusModalDescription>
            {error ? <Alert variant="error">{error}</Alert> : null}
            {run.isPending && progress ? (
              <Hint>
                Part {progress.part} of {progress.total}
              </Hint>
            ) : null}
            <div className="flex flex-col gap-1">
              <Label htmlFor="product-import-file">CSV file</Label>
              <Input
                id="product-import-file"
                type="file"
                accept=".csv,text/csv"
                onChange={(event) => void readFile(event.target.files?.[0])}
              />
              {fileName ? <Hint>{fileName}</Hint> : null}
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="product-import-text">CSV text</Label>
              <Textarea
                id="product-import-text"
                rows={8}
                maxLength={MAX_PASTE_CHARS}
                placeholder={EXAMPLE}
                value={text}
                onChange={(event) => changeText(event.target.value)}
              />
              <Hint>
                Columns: sku, name, taxCategoryCode, price (in the shop's currency), stock (at the
                first warehouse), slug, lang, description, seoTitle, seoDescription, status
                (draft|active|archived), facetValues (facetCode:code|...).
              </Hint>
            </div>
            {shown ? (
              <div className="flex flex-col gap-2">
                <Counts result={shown} />
                <RowErrors result={shown} />
                <RowWarnings result={shown} />
                {preview && preview.counts.failed > 0 ? (
                  <Alert variant="warning">
                    Invalid rows are skipped; the {validRows} valid rows can still be imported.
                  </Alert>
                ) : null}
              </div>
            ) : null}
          </FocusModalBody>
          <FocusModalFooter>
            <Button
              type="button"
              variant="secondary"
              isLoading={run.isPending && run.variables === true}
              disabled={run.isPending || text.trim() === ""}
              onClick={() => run.mutate(true)}
            >
              Preview
            </Button>
            <Button
              type="button"
              isLoading={run.isPending && run.variables === false}
              disabled={run.isPending || !preview || validRows === 0}
              onClick={() => run.mutate(false)}
            >
              {validRows > 0 ? `Import ${validRows} rows` : "Import rows"}
            </Button>
          </FocusModalFooter>
        </FocusModalContent>
      </FocusModal>
    </>
  )
}
