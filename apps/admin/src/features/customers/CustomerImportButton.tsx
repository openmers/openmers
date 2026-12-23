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
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { Counts, RowErrors } from "../products/ProductImportResult"
import { splitProductCsv } from "../products/productImportChunks"

type Result = Awaited<ReturnType<typeof rpc.admin.customers.importCsv>>

const EXAMPLE =
  "email,first name,last name,phone,tags,accepts marketing,address1,city,country\nada@example.com,Ada,Lovelace,,vip,yes,1 Main St,London,GB"

/** Sends the file in parts the server takes; lines are counted in the whole file. */
async function importAll(text: string, dryRun: boolean): Promise<Result> {
  const total: Result = {
    dryRun,
    total: 0,
    counts: { created: 0, updated: 0, unchanged: 0, failed: 0 },
    rows: [],
  }
  for (const chunk of splitProductCsv(text)) {
    const part = await rpc.admin.customers.importCsv({ csv: chunk.text, dryRun })
    total.total += part.total
    for (const key of ["created", "updated", "unchanged", "failed"] as const) {
      total.counts[key] += part.counts[key]
    }
    total.rows.push(
      ...part.rows.map((row) => ({ ...row, line: chunk.lines.get(row.line) ?? row.line })),
    )
  }
  return total
}

/** Customer list CSV import: read or paste, preview, then confirm. */
export function CustomerImportButton() {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [text, setText] = useState("")
  const run = useMutation({
    mutationFn: (dryRun: boolean) => importAll(text, dryRun),
    onSuccess: ({ dryRun, counts }) => {
      if (!dryRun) toast.success(`Import: ${counts.created} new, ${counts.updated} updated`)
    },
    // parts before a failure are written
    onSettled: (_result, _error, dryRun) =>
      dryRun ? undefined : queryClient.invalidateQueries({ queryKey: rpc.admin.customers.key() }),
  })
  const result = run.data
  const ready = result?.dryRun === true && result.total > result.counts.failed

  function change(value: string) {
    setText(value)
    run.reset()
  }

  return (
    <>
      <Button type="button" size="small" variant="secondary" onClick={() => setOpen(true)}>
        Import CSV
      </Button>
      <FocusModal
        open={open}
        onOpenChange={(next) => {
          setOpen(next)
          if (!next) change("")
        }}
      >
        <FocusModalContent>
          <FocusModalHeader>
            <FocusModalTitle>Import customers from CSV</FocusModalTitle>
          </FocusModalHeader>
          <FocusModalBody className="flex flex-col gap-3">
            <FocusModalDescription>
              Files saved by other shop systems work as they are. A customer you already have keeps
              everything; only empty fields are filled. Nobody gets an e-mail.
            </FocusModalDescription>
            {run.error ? <Alert variant="error">{toApiError(run.error).message}</Alert> : null}
            <div className="flex flex-col gap-1">
              <Label htmlFor="customer-import-file">CSV file</Label>
              <Input
                id="customer-import-file"
                type="file"
                accept=".csv,text/csv"
                onChange={async (event) => {
                  const file = event.target.files?.[0]
                  if (file) change(await file.text())
                }}
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="customer-import-text">CSV text</Label>
              <Textarea
                id="customer-import-text"
                rows={8}
                placeholder={EXAMPLE}
                value={text}
                onChange={(event) => change(event.target.value)}
              />
              <Hint>
                Columns: email (required), first name, last name, phone, tags, accepts marketing
                (yes only for people who agreed), company, address1, address2, city, state, zip,
                country (two letters).
              </Hint>
            </div>
            {result ? (
              <div className="flex flex-col gap-2">
                <Counts result={result} />
                <RowErrors result={result} />
              </div>
            ) : null}
          </FocusModalBody>
          <FocusModalFooter>
            <Button
              type="button"
              variant="secondary"
              isLoading={run.isPending && run.variables}
              disabled={run.isPending || text.trim() === ""}
              onClick={() => run.mutate(true)}
            >
              Preview
            </Button>
            <Button
              type="button"
              isLoading={run.isPending && !run.variables}
              disabled={run.isPending || !ready}
              onClick={() => run.mutate(false)}
            >
              Import
            </Button>
          </FocusModalFooter>
        </FocusModalContent>
      </FocusModal>
    </>
  )
}
