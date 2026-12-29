import { Button, buttonVariants, prompt, toast } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Link, useNavigate } from "@tanstack/react-router"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { formatDate } from "../../lib/format"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"

const look = buttonVariants({ size: "small", variant: "secondary" })

/** Writes to the group, or gives it a discount: prices only look at a group with fixed members. */
export function GroupActions({
  id,
  name,
  kind,
}: {
  id: string
  name: string
  kind: "smart" | "commerce" | "marketing"
}) {
  const { can, canGlobal } = usePermissions()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const copy = useMutation({
    mutationFn: () =>
      rpc.admin.customers.groups.create({
        name: `${name} · ${formatDate(Date.now())}`.slice(-100),
        affectsCommerce: true,
        membersOf: id,
      }),
    onSuccess: ({ id: group }) => {
      void queryClient.invalidateQueries({ queryKey: rpc.admin.customers.groups.list.key() })
      void navigate({ to: "/promotions/new", search: { group } })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  const discounts = can("promotions:write")
  return (
    <>
      {can("customers:write") ? (
        <Link to="/campaigns/new" search={{ group: id }} className={look}>
          {m.write_e_mail()}
        </Link>
      ) : null}
      {discounts && kind === "commerce" ? (
        <Link to="/promotions/new" search={{ group: id }} className={look}>
          {m.give_a_discount()}
        </Link>
      ) : null}
      {discounts && kind === "smart" && canGlobal("customers:write") ? (
        <Button
          type="button"
          size="small"
          variant="secondary"
          isLoading={copy.isPending}
          onClick={async () => {
            const title = m.give_a_discount_to({ name })
            const description = m.give_a_discount_to_smart_group()
            const confirmText = m.continue()
            if (await prompt({ title, description, confirmText, variant: "confirmation" }))
              copy.mutate()
          }}
        >
          {m.give_a_discount()}
        </Button>
      ) : null}
    </>
  )
}

/** " · 12% of customers"; nothing while there are none. */
export const shareOf = (count: number, total: number) =>
  total > 0 ? ` · ${m.percent_of_customers({ percent: Math.round((count / total) * 100) })}` : ""
