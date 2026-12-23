import { Button, prompt, toast } from "@openmers/ui"
import { useMutation } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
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
      toast.success({ send: text.sent, close: "Order finished", cancel: "Order cancelled" }[name])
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
            `Cancel ${text.one}?`,
            order.status === "open" && order.kind === "transfer"
              ? "Units that did not arrive go back to the source location."
              : "It stays in the list as cancelled.",
          )
        }
      >
        Cancel {text.one}
      </Button>
      {order.status === "open" ? (
        <Button
          type="button"
          size="small"
          variant="secondary"
          disabled={step.isPending}
          onClick={() =>
            ask("close", "Finish without the rest?", "Missing units are not added to any location.")
          }
        >
          Finish without the rest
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
