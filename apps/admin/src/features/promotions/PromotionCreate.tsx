import { Container, Heading, toast } from "@openmers/ui"
import { useMutation, useQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { useDefaultChannel } from "../channels/useDefaultChannel"
import { PageContainer } from "../shell/PageContainer"
import { PromotionForm } from "./PromotionForm"
import {
  forGroup,
  kindErrors,
  PROMOTION_KINDS,
  type PromotionKind,
  startActions,
  withMinimum,
} from "./promotionKinds"
import {
  buildCreate,
  type CreateInput,
  emptyPromotion,
  type FieldErrors,
  type PromotionFormValues,
} from "./promotionsForm"

type Submit = { input: CreateInput; channelIds?: string[] }

/** New promotion; the API links the caller's channel, then `setChannels` applies the selection. */
export function PromotionCreate({ kind, group }: { kind: PromotionKind; group?: string }) {
  const navigate = useNavigate()
  const { can } = usePermissions()
  const [entered, setValues] = useState<PromotionFormValues>(() => ({
    ...emptyPromotion,
    actions: startActions(kind),
    conditions: group ? forGroup(group) : [],
  }))
  const [errors, setErrors] = useState<FieldErrors>({})
  const canReadChannels = can("channels:read")
  const channels = useQuery({
    ...rpc.admin.channels.list.queryOptions(),
    enabled: canReadChannels,
  })
  const channelOptions = canReadChannels ? channels.data : undefined
  const selection = useDefaultChannel(channelOptions)
  const values = { ...entered, channelIds: selection.channelIds }

  const create = useMutation({
    mutationFn: async ({ input, channelIds }: Submit) => {
      const result = await rpc.admin.promotions.create(input)
      if (channelIds) {
        await rpc.admin.promotions.setChannels({ publicId: result.publicId, channelIds })
      }
      return result
    },
    onSuccess: (result) => {
      toast.success(m.promotion_created())
      void navigate({ to: "/promotions/$promotionId", params: { promotionId: result.publicId } })
    },
    onError: (error) => setErrors({ form: toApiError(error).message }),
  })

  function changeValues(next: PromotionFormValues) {
    if (next.channelIds !== values.channelIds) selection.choose(next.channelIds)
    setValues(next)
  }

  function submit() {
    const { input, errors: found } = buildCreate(withMinimum(kind, values))
    Object.assign(found, kindErrors(kind, values))
    setErrors(found)
    if (Object.keys(found).length > 0) return
    // Untouched: the API already linked the request channel, so do not replace that link.
    const channelIds = channelOptions && selection.chosen ? selection.chosen : undefined
    create.mutate({ input, channelIds })
  }

  return (
    <PageContainer>
      <Container>
        <Heading level="h1">{PROMOTION_KINDS.find((item) => item.kind === kind)?.title}</Heading>
      </Container>
      <PromotionForm
        mode="create"
        kind={kind}
        values={values}
        errors={errors}
        canSave={can("promotions:write")}
        pending={create.isPending}
        onChange={changeValues}
        onSubmit={submit}
        channels={channelOptions}
      />
    </PageContainer>
  )
}
