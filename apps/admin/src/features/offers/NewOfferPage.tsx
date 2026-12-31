import type { OfferKind } from "@openmers/contract/offers"
import { Alert, Button, SkeletonCard, Text } from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { SettingsPage } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { NotFound } from "../shell/NotFound"
import { usePageTitle } from "../shell/usePageTitle"
import { OFFER_LOOKS } from "./kinds"
import { readyOnes, TemplatePicture } from "./TemplatePicture"

/** Ready ones to start from; a click makes a draft and opens it. */
export function NewOfferPage({ kind }: { kind: OfferKind }) {
  const canWrite = usePermissions().can("promotions:write")
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const query = useQuery(rpc.admin.offers.kinds.queryOptions({ input: { kind } }))
  const { title, icon: Icon } = OFFER_LOOKS[kind]
  usePageTitle(m.offers_new())
  const create = useMutation({
    mutationFn: rpc.admin.offers.create,
    onSuccess: async ({ publicId }) => {
      await navigate({ to: "/offers/$kind/$offerId", params: { kind, offerId: publicId } })
      void queryClient.invalidateQueries({ queryKey: rpc.admin.offers.list.key() })
    },
  })
  if (!canWrite) return <NotFound />
  const error = query.error ?? create.error
  const templates = query.data?.items[0]?.templates ?? []
  const shown = [
    ...readyOnes(kind).filter(({ id }) => templates.some((one) => one.id === id)),
    { id: "blank", name: m.offers_blank(), hint: m.offers_blank_hint() },
  ]
  /** Made with the words of the shop's language, which the admin may not be in. */
  function start(id: string) {
    const ready = templates.find((one) => one.id === id)
    create.mutate({ kind, name: ready?.name ?? title, config: ready?.config ?? {} })
  }
  return (
    <SettingsPage wide title={title} hint={m.offers_new_hint()}>
      {error ? <Alert variant="error">{toApiError(error).message}</Alert> : null}
      {query.isPending ? (
        <SkeletonCard className="h-96" />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {shown.map(({ id, name, hint }) => (
            <li
              key={id}
              className="relative flex flex-col gap-3 squircle rounded-(--radius-card) bg-card p-3 shadow-(--elevation-card) focus-within:ring-2 focus-within:ring-ring/30 hover:ring-2 hover:ring-ring/30"
            >
              <TemplatePicture kind={kind} id={id} />
              <div className="flex items-center gap-3 px-1">
                <span className="squircle grid size-8 shrink-0 place-items-center rounded-(--radius-item) bg-muted text-muted-foreground">
                  <Icon aria-hidden className="size-4" />
                </span>
                <h2 className="font-medium text-sm">{name}</h2>
              </div>
              <Text size="small" className="flex-1 px-1 text-muted-foreground">
                {hint}
              </Text>
              <Button
                type="button"
                size="small"
                aria-label={`${m.offers_choose()}: ${name}`}
                disabled={create.isPending}
                onClick={() => start(id)}
                // the whole card can be pressed
                className="after:absolute after:inset-0"
              >
                {m.offers_choose()}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </SettingsPage>
  )
}
