import { toast } from "@openmers/ui"
import { useMutation } from "@tanstack/react-query"
import { RpcError, rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { channelHeaders } from "../../lib/channel"
import { saveBlob } from "../../lib/downloadCsv"
import { m } from "../../paraglide/messages.js"

export type CsvExportKind =
  | "orders"
  | "order_lines"
  | "customers"
  | "stock"
  | "products"
  | "low_stock"
  | "top_customers"
  | "promotions"

export type CsvExportInput = { kind: CsvExportKind; from?: string; to?: string }

const baseUrl = import.meta.env.VITE_API_BASE ?? "/rpc"

function filenameOf(header: string | null, fallback: string): string {
  const match = header ? /filename="?([^";]+)"?/i.exec(header) : null
  return match?.[1] ?? fallback
}

async function failureOf(res: Response): Promise<RpcError> {
  const body = (await res.json().catch(() => null)) as { code?: unknown; message?: unknown } | null
  return new RpcError(typeof body?.code === "string" ? body.code : "INTERNAL", {
    message: typeof body?.message === "string" ? body.message : undefined,
    status: res.status,
  })
}

/** Message shown for a failed export: the API's own message when it sent one. */
export function csvExportErrorMessage(error: unknown): string {
  return error instanceof RpcError && error.message ? error.message : toApiError(error).message
}

/**
 * Downloads the CSV for one export kind directly. An export over the row cap answers 413 and falls
 * back to the queued e-mail export instead.
 */
export function useCsvExport() {
  return useMutation({
    mutationFn: async (input: CsvExportInput): Promise<"downloaded" | "queued"> => {
      const params = new URLSearchParams({ kind: input.kind })
      if (input.from) params.set("from", input.from)
      if (input.to) params.set("to", input.to)
      const res = await fetch(`${baseUrl}/admin/reports/export/download?${params.toString()}`, {
        credentials: "include",
        headers: channelHeaders(),
      })
      if (res.status === 413) {
        await rpc.admin.reports.export(input)
        return "queued"
      }
      if (!res.ok) throw await failureOf(res)
      const blob = await res.blob()
      const fallback = `${input.kind}-export.csv`
      saveBlob(blob, filenameOf(res.headers.get("content-disposition"), fallback))
      return "downloaded"
    },
    onSuccess: (result) => {
      if (result === "queued") toast.success(m.export_queued_the_link_arrives_by_e_mail())
      else toast.success(m.export_downloaded_2())
    },
    onError: (error) => toast.error(csvExportErrorMessage(error)),
  })
}
