import { Container, Heading, toast } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Link, useNavigate } from "@tanstack/react-router"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import { DraftOrderForm } from "./DraftOrderForm"
import { type DraftOrderInput, emptyValues } from "./draftOrderForm"

export function DraftOrderNewPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const create = useMutation({
    mutationFn: (input: DraftOrderInput) => rpc.admin.draftOrders.create(input),
    onSuccess: ({ id }) => {
      toast.success(m.draft_saved())
      void queryClient.invalidateQueries({ queryKey: rpc.admin.draftOrders.key() })
      void navigate({ to: "/orders/drafts/$draftId", params: { draftId: id } })
    },
  })
  return (
    <Container className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <Link to="/orders/drafts" className="text-sm font-medium hover:underline">
          {m.draft_orders()}
        </Link>
        <Heading level="h2">{m.new_draft_order()}</Heading>
      </div>
      <DraftOrderForm
        initial={emptyValues}
        address={null}
        error={create.error ? toApiError(create.error).message : null}
        saving={create.isPending}
        onSave={create.mutate}
      />
    </Container>
  )
}
