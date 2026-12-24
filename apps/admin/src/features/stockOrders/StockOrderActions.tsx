import { Button, prompt, toast } from "@openmers/ui"
import { useMutation } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import { type StockOrder, words } from "./stockOrderForm"
import { useStockOrderSaved } from "./useStockOrderSaved"

/** Send, finish and cancel. */
export function StockOrderActions({ order }: { order: StockOrder }) {
  const saved = useStockOrderSaved()
  const text = words[order.kind]
  const step = useMutation({
    mutationFn: (name: "send" | "close" | "cancel") =>
      rpc.admin.stockOrders[name]({ id: order.id, version: order.version }),
    onSuccess: async (_result, name) => {
      toast.success(
        { send: text.sent, close: m.order_finished(), cancel: m.order_cancelled() }[name],
      )
      await saved()
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  if (order.status !== "draft" && order.status !== "open") return null

  const ask = async (name: "send" | "close" | "cancel", title: string, description: string) => {
    if (await prompt({ title, description, confirmText: title.replace(/\?$/, "") })) {
      step.mutate(name)
    }
  }

  return (
    <div className="flex flex-wrap gap-2">
      <Button
        type="button"
        size="small"
        variant="secondary"
        disabled={step.isPending}
        onClick={() =>
          ask(
            "cancel",
            m.cancel_2({ one: text.one }),
            order.status === "open" && order.kind === "transfer"
              ? m.units_that_did_not_arrive_go_back_to()
              : m.it_stays_in_the_list_as_cancelled(),
          )
        }
      >
        {m.cancel_3({ one: text.one })}
      </Button>
      {order.status === "open" ? (
        <Button
          type="button"
          size="small"
          variant="secondary"
          disabled={step.isPending}
          onClick={() =>
            ask(
              "close",
              m.finish_without_the_rest(),
              m.missing_units_are_not_added_to_any_location(),
            )
          }
        >
          {m.finish_without_the_rest_2()}
        </Button>
      ) : (
        <Button
          type="button"
          size="small"
          isLoading={step.isPending}
          onClick={() => ask("send", `${text.send}?`, text.sendHint)}
        >
          {text.send}
        </Button>
      )}
    </div>
  )
}
