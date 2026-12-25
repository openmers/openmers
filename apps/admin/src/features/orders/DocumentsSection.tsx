import { Button, Container, Heading, toast } from "@openmers/ui"
import { useMutation, useQuery } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { printHtml } from "../../lib/printHtml"
import { m } from "../../paraglide/messages.js"
import { BUILT_IN_NAMES, templateName } from "../documentTemplates/templateNames"

const { documents } = rpc.admin

/** Built-in documents by their kind; any other id is a document the shop added. */
function render(orderId: string, id: string): Promise<{ html: string }> {
  switch (id) {
    case "order_summary":
    case "packing_slip":
    case "delivery_note":
      return documents.get({ orderId, kind: id })
    case "pick_list":
      return documents.pickList({ orderIds: [orderId] })
    case "sales_agreement":
      return documents.agreement({ orderId })
    default:
      return documents.own({ orderId, id })
  }
}

/** Prints the order's documents on demand; each render is versioned server-side, the agreement is fixed. */
export function DocumentsSection({ orderId }: { orderId: string }) {
  const templates = useQuery(documents.templates.list.queryOptions({ input: {} }))
  const print = useMutation({
    mutationFn: (id: string) => render(orderId, id),
    onSuccess: (document) => printHtml(document.html),
    onError: (error) => toast.error(toApiError(error).message),
  })
  const buttons = [
    // The built-in ones are known before the shop's own arrive.
    ...(templates.data?.items.map((item) => ({ id: item.id, label: templateName(item) })) ??
      Object.entries(BUILT_IN_NAMES).map(([id, label]) => ({ id, label }))),
    { id: "sales_agreement", label: m.sales_agreement() },
  ]

  return (
    <Container className="flex flex-col gap-3">
      <Heading level="h3">{m.documents()}</Heading>
      <div className="flex flex-wrap gap-2">
        {buttons.map(({ id, label }) => (
          <Button
            key={id}
            type="button"
            size="small"
            variant="secondary"
            disabled={print.isPending}
            onClick={() => print.mutate(id)}
          >
            {label}
          </Button>
        ))}
      </div>
    </Container>
  )
}
