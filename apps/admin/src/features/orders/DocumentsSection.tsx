import { Button, Container, Heading, toast } from "@openmers/ui"
import { useMutation } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { printHtml } from "../../lib/printHtml"
import { m } from "../../paraglide/messages.js"

const DOCUMENTS = [
  { kind: "order_summary", label: m.order_summary() },
  { kind: "packing_slip", label: m.packing_slip() },
  { kind: "delivery_note", label: m.delivery_note() },
  { kind: "sales_agreement", label: m.sales_agreement() },
] as const

/** Prints the order's documents on demand; each render is versioned server-side, the agreement is fixed. */
export function DocumentsSection({ orderId }: { orderId: string }) {
  const print = useMutation({
    mutationFn: async (kind: (typeof DOCUMENTS)[number]["kind"]) =>
      kind === "sales_agreement"
        ? rpc.admin.documents.agreement({ orderId })
        : rpc.admin.documents.get({ orderId, kind }),
    onSuccess: (document) => printHtml(document.html),
    onError: (error) => toast.error(toApiError(error).message),
  })

  return (
    <Container className="flex flex-col gap-3">
      <Heading level="h3">{m.documents()}</Heading>
      <div className="flex flex-wrap gap-2">
        {DOCUMENTS.map((document) => (
          <Button
            key={document.kind}
            type="button"
            size="small"
            variant="secondary"
            disabled={print.isPending}
            onClick={() => print.mutate(document.kind)}
          >
            {document.label}
          </Button>
        ))}
      </div>
    </Container>
  )
}
