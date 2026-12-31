import type { OfferKind } from "@openmers/contract/offers"
import { Alert, SkeletonCard, Text } from "@openmers/ui"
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
import { TemplatePicture } from "./TemplatePicture"

/** Ready ones to start from; a click makes a draft and opens it. */
export function NewOfferPage({ kind }: { kind: OfferKind }) {
  const canWrite = usePermissions().can("promotions:write")
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const query = useQuery(rpc.admin.offers.kinds.queryOptions({ input: { kind } }))
  const { title } = OFFER_LOOKS[kind]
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
  const choices = [
    ...(query.data?.items[0]?.templates ?? []),
    { id: "blank", name: m.offers_blank(), config: {} },
  ]
  return (
    <SettingsPage wide title={title} hint={m.offers_new_hint()}>
      {error ? <Alert variant="error">{toApiError(error).message}</Alert> : null}
      {query.isPending ? (
        <SkeletonCard className="h-96" />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {choices.map(({ id, name, config }) => (
            <li key={id}>
              <button
                type="button"
                disabled={create.isPending}
                onClick={() => create.mutate({ kind, name: id === "blank" ? title : name, config })}
                className="flex w-full cursor-pointer flex-col gap-3 squircle rounded-(--radius-card) bg-card p-3 text-start shadow-(--elevation-card) outline-ring hover:bg-muted focus-visible:outline-2 disabled:cursor-default disabled:opacity-60"
              >
                <TemplatePicture kind={kind} config={config} />
                <Text size="small" weight="plus" className="px-1">
                  {name}
                </Text>
              </button>
            </li>
          ))}
        </ul>
      )}
    </SettingsPage>
  )
}
