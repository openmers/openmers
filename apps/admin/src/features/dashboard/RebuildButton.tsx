import { Alert, Button, prompt, toast } from "@openmers/ui"
import { RefreshCw } from "@openmers/ui/icons"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"

/** Confirmed, audited full summary rebuild; it runs in the background. */
export function RebuildButton() {
  const queryClient = useQueryClient()
  const [message, setMessage] = useState<string | null>(null)
  const rebuild = useMutation({
    mutationFn: () => rpc.admin.reports.rebuild({}),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: rpc.admin.reports.overview.key() })
      void queryClient.invalidateQueries({ queryKey: rpc.admin.reports.topProducts.key() })
      void queryClient.invalidateQueries({ queryKey: rpc.admin.reports.taxSummary.key() })
      void queryClient.invalidateQueries({ queryKey: rpc.admin.reports.lowStock.key() })
      void queryClient.invalidateQueries({ queryKey: rpc.admin.reports.topCustomers.key() })
      void queryClient.invalidateQueries({ queryKey: rpc.admin.reports.paymentMethods.key() })
      void queryClient.invalidateQueries({ queryKey: rpc.admin.reports.newReturning.key() })
      setMessage(m.rebuild_started_numbers_update_in_the_background())
      toast.success(m.report_rebuild_started())
    },
    onError: (error) => {
      const text = toApiError(error).message
      setMessage(text)
      toast.error(text)
    },
  })

  async function confirm() {
    const ok = await prompt({
      title: m.rebuild_report_summaries(),
      description: m.rebuild_every_report_summary_row_for_this_channel(),
      confirmText: m.rebuild(),
    })
    if (ok) rebuild.mutate()
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <Button
        variant="secondary"
        size="small"
        type="button"
        isLoading={rebuild.isPending}
        onClick={() => void confirm()}
      >
        <RefreshCw aria-hidden />
        {m.rebuild_summaries()}
      </Button>
      {message ? (
        <Alert
          variant={rebuild.isError ? "error" : "success"}
          role={rebuild.isError ? "alert" : undefined}
          className="w-full"
        >
          {message}
        </Alert>
      ) : null}
    </div>
  )
}
