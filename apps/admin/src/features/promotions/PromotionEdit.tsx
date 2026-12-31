import {
  Alert,
  Button,
  buttonVariants,
  Container,
  Heading,
  SkeletonCard,
  Text,
  toast,
} from "@openmers/ui"
import { Pencil, RefreshCw } from "@openmers/ui/icons"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { isStaleWrite, toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { PageContainer } from "../shell/PageContainer"
import { usePageTitle } from "../shell/usePageTitle"
import { DuplicatePromotionButton } from "./DuplicatePromotionButton"
import { PromotionCodes } from "./PromotionCodes"
import { PromotionDelete } from "./PromotionDelete"
import { PromotionForm } from "./PromotionForm"
import { kindErrors, kindOf, withMinimum } from "./promotionKinds"
import {
  buildUpdate,
  type FieldErrors,
  type PromotionDetail,
  type PromotionFormValues,
  sameChannels,
  toValues,
  type UpdateInput,
} from "./promotionsForm"

type Submit = { input: UpdateInput; channelIds?: string[] }

export function PromotionEdit({ id }: { id: string }) {
  const query = useQuery(rpc.admin.promotions.get.queryOptions({ input: { publicId: id } }))
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <SkeletonCard className="h-48" />
  if (query.data.offer) return <OfOffer name={query.data.name} offer={query.data.offer} />
  return <EditForm key={query.data.publicId} promotion={query.data} />
}

/** A sales tool sets this one, so it is changed there. */
function OfOffer({ name, offer }: { name: string; offer: NonNullable<PromotionDetail["offer"]> }) {
  usePageTitle(name)
  return (
    <PageContainer>
      <Container className="flex flex-col items-start gap-4">
        <Heading level="h1">{name}</Heading>
        <Text>{m.offers_sets_promotion({ name: offer.name })}</Text>
        <Link
          to="/offers/$kind/$offerId"
          params={{ kind: offer.kind, offerId: offer.publicId }}
          className={buttonVariants({ size: "small", variant: "secondary" })}
        >
          <Pencil aria-hidden />
          {m.offers_open()}
        </Link>
      </Container>
    </PageContainer>
  )
}

/** Edits against `base`; `setChannels` runs only when the channel set changed. */
function EditForm({ promotion }: { promotion: PromotionDetail }) {
  const queryClient = useQueryClient()
  const { can } = usePermissions()
  const canSave = can("promotions:write")
  const [base, setBase] = useState(promotion)
  usePageTitle(promotion.name)
  const [entered, setValues] = useState<PromotionFormValues>(() => toValues(promotion))
  // one-time codes made on this page end the other methods
  const values: PromotionFormValues = promotion.uniqueCodes
    ? { ...entered, method: "codes" }
    : entered
  // fixed while editing: an emptied field must not switch the form
  const [kind, setKind] = useState(() => kindOf(values))
  const [errors, setErrors] = useState<FieldErrors>({})
  /** Counts reloads, so the form starts again from the fresh values. */
  const [loads, setLoads] = useState(0)
  const [conflict, setConflict] = useState(false)
  const canReadChannels = can("channels:read")
  const channels = useQuery({
    ...rpc.admin.channels.list.queryOptions(),
    enabled: canReadChannels,
  })

  const save = useMutation({
    mutationFn: async ({ input, channelIds }: Submit) => {
      const result = await rpc.admin.promotions.update(input)
      // The update is committed even if `setChannels` fails, so a retry must send the new version.
      setBase((current) => ({ ...current, version: result.version }))
      if (channelIds) {
        await rpc.admin.promotions.setChannels({ publicId: input.publicId, channelIds })
      }
      return result
    },
    onSuccess: (result) => {
      setBase((current) => ({
        ...current,
        version: result.version,
        channelIds: values.channelIds,
      }))
      setConflict(false)
      toast.success(m.promotion_saved())
      void queryClient.invalidateQueries({
        queryKey: rpc.admin.promotions.get.key({ input: { publicId: promotion.publicId } }),
      })
    },
    onError: (error) => {
      if (isStaleWrite(error)) {
        setConflict(true)
        return
      }
      setErrors({ form: toApiError(error).message })
    },
  })

  async function reload() {
    const fresh = await rpc.admin.promotions.get({ publicId: promotion.publicId })
    setBase(fresh)
    setValues(toValues(fresh))
    setKind(kindOf(toValues(fresh)))
    setLoads((count) => count + 1)
    setErrors({})
    setConflict(false)
  }

  function submit() {
    const { input, errors: found } = buildUpdate(base, withMinimum(kind, values))
    Object.assign(found, kindErrors(kind, values))
    setErrors(found)
    if (Object.keys(found).length > 0) return
    const channelOptions = canReadChannels ? channels.data : undefined
    const changed = channelOptions ? !sameChannels(values.channelIds, base.channelIds) : false
    save.mutate({ input, channelIds: changed ? values.channelIds : undefined })
  }

  const channelOptions = canReadChannels ? channels.data : undefined

  return (
    <PageContainer>
      <Container className="flex flex-wrap items-center justify-between gap-3">
        <Heading level="h1">{promotion.name}</Heading>
        {canSave ? (
          <div className="flex items-center gap-2">
            {kind === "custom" ? null : (
              <Button
                size="small"
                variant="secondary"
                onClick={() => {
                  setValues(withMinimum(kind, values))
                  setKind("custom")
                }}
              >
                <Pencil aria-hidden />
                {m.edit_as_rules()}
              </Button>
            )}
            <DuplicatePromotionButton publicId={promotion.publicId} />
            <PromotionDelete publicId={promotion.publicId} />
          </div>
        ) : null}
      </Container>
      {conflict ? (
        <Container className="flex flex-wrap items-center gap-3">
          <Alert variant="warning">{m.someone_else_saved_this_promotion_while_you_were()}</Alert>
          <Button type="button" variant="secondary" onClick={() => void reload()}>
            <RefreshCw aria-hidden />
            {m.reload()}
          </Button>
        </Container>
      ) : null}
      <PromotionForm
        key={`${kind}-${loads}`}
        mode="edit"
        kind={kind}
        used={promotion.used}
        savedCode={promotion.couponCode}
        values={values}
        errors={errors}
        canSave={canSave}
        pending={save.isPending}
        onChange={setValues}
        onSubmit={submit}
        channels={channelOptions}
      />
      <PromotionCodes publicId={promotion.publicId} canSave={canSave} />
    </PageContainer>
  )
}
