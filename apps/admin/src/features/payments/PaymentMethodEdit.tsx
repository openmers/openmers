import { Alert, Container, Heading, Skeleton, toast } from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { sameChannels } from "../channels/channelIds"
import { PageContainer } from "../shell/PageContainer"
import { usePageTitle } from "../shell/usePageTitle"
import { PaymentCredentials } from "./PaymentCredentials"
import { PaymentMethodDelete } from "./PaymentMethodDelete"
import { PaymentMethodForm } from "./PaymentMethodForm"
import { findHandler, type HandlerDef, usePaymentHandlers } from "./paymentHandlers"
import {
  buildUpdate,
  type FieldErrors,
  type PaymentFormValues,
  type PaymentMethodDetail,
  toValues,
  type UpdateInput,
} from "./paymentsForm"

type Submit = { input: UpdateInput; channelIds?: string[] }

export function PaymentMethodEdit({ code }: { code: string }) {
  const query = useQuery(rpc.admin.paymentMethods.get.queryOptions({ input: { code } }))
  const handlers = usePaymentHandlers()
  const error = query.error ?? handlers.error
  if (error) return <Alert variant="error">{toApiError(error).message}</Alert>
  if (!query.data || !handlers.data) return <Skeleton className="h-48 w-full" />
  return <EditForm key={query.data.code} method={query.data} defs={handlers.data} />
}

/** Edits against `base`; `setChannels` runs only when the channel set changed. */
function EditForm({ method, defs }: { method: PaymentMethodDetail; defs: readonly HandlerDef[] }) {
  const queryClient = useQueryClient()
  const { can } = usePermissions()
  const canSave = can("settings:write")
  const [base, setBase] = useState(method)
  const [values, setValues] = useState<PaymentFormValues>(() => toValues(method, defs))
  const [errors, setErrors] = useState<FieldErrors>({})
  usePageTitle(base.name)
  const canReadChannels = can("channels:read")
  const channels = useQuery({
    ...rpc.admin.channels.list.queryOptions(),
    enabled: canReadChannels,
  })
  const channelOptions = canReadChannels ? channels.data : undefined

  const save = useMutation({
    mutationFn: async ({ input, channelIds }: Submit) => {
      const result = await rpc.admin.paymentMethods.update(input)
      if (channelIds) {
        await rpc.admin.paymentMethods.setChannels({ code: input.code, channelIds })
      }
      return result
    },
    onSuccess: () => {
      setBase((current) => ({ ...current, channelIds: values.channelIds }))
      toast.success(m.payment_method_saved())
      void queryClient.invalidateQueries({
        queryKey: rpc.admin.paymentMethods.get.key({ input: { code: method.code } }),
      })
    },
    onError: (error) => setErrors({ form: toApiError(error).message }),
  })

  function submit() {
    const { input, errors: found } = buildUpdate(base, values, defs)
    setErrors(found)
    if (Object.keys(found).length > 0) return
    const changed = channelOptions ? !sameChannels(values.channelIds, base.channelIds) : false
    save.mutate({ input, channelIds: changed ? values.channelIds : undefined })
  }

  return (
    <PageContainer>
      <Container className="flex flex-wrap items-center justify-between gap-3">
        <Heading level="h1">{method.name}</Heading>
        {canSave ? <PaymentMethodDelete code={method.code} /> : null}
      </Container>
      <PaymentMethodForm
        mode="edit"
        defs={defs}
        values={values}
        errors={errors}
        canSave={canSave}
        pending={save.isPending}
        onChange={setValues}
        onSubmit={submit}
        channels={channelOptions}
      />
      <PaymentCredentials def={findHandler(defs, values.handlerCode)} methodCode={method.code} />
    </PageContainer>
  )
}
