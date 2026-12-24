import { Alert, Skeleton, toast } from "@openmers/ui"
import { useMutation, useQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { SettingsPage } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { useDefaultChannel } from "../channels/useDefaultChannel"
import { usePageTitle } from "../shell/usePageTitle"
import { PaymentMethodForm } from "./PaymentMethodForm"
import { type HandlerDef, usePaymentHandlers } from "./paymentHandlers"
import {
  buildCreate,
  type CreateInput,
  emptyPayment,
  type FieldErrors,
  type PaymentFormValues,
} from "./paymentsForm"

type Submit = { input: CreateInput; channelIds?: string[] }

export function PaymentMethodCreate() {
  usePageTitle(m.new_payment_method())
  const handlers = usePaymentHandlers()
  if (handlers.error) return <Alert variant="error">{toApiError(handlers.error).message}</Alert>
  if (!handlers.data) return <Skeleton className="h-48 w-full" />
  return <CreateForm defs={handlers.data} />
}

/** New payment method; the API links the caller's channel, then `setChannels` applies the selection. */
function CreateForm({ defs }: { defs: readonly HandlerDef[] }) {
  const navigate = useNavigate()
  const { can } = usePermissions()
  const [values, setValues] = useState<PaymentFormValues>(() => emptyPayment(defs))
  const [errors, setErrors] = useState<FieldErrors>({})
  const canReadChannels = can("channels:read")
  const channels = useQuery({
    ...rpc.admin.channels.list.queryOptions(),
    enabled: canReadChannels,
  })
  const channelOptions = canReadChannels ? channels.data : undefined
  const queryError =
    canReadChannels && channels.error ? toApiError(channels.error).message : undefined
  const selection = useDefaultChannel({
    channels: channelOptions,
    value: values.channelIds,
    onChange: (channelIds) => setValues((current) => ({ ...current, channelIds })),
  })

  const create = useMutation({
    mutationFn: async ({ input, channelIds }: Submit) => {
      const result = await rpc.admin.paymentMethods.create(input)
      if (channelIds) {
        await rpc.admin.paymentMethods.setChannels({ code: result.code, channelIds })
      }
      return result
    },
    onSuccess: (result) => {
      toast.success(m.payment_method_created())
      void navigate({
        to: "/settings/payments/$paymentMethodCode",
        params: { paymentMethodCode: result.code },
      })
    },
    onError: (error) => setErrors({ form: toApiError(error).message }),
  })

  function changeValues(next: PaymentFormValues) {
    if (next.channelIds !== values.channelIds) selection.markTouched()
    setValues(next)
  }

  function submit() {
    const { input, errors: found } = buildCreate(values, defs)
    setErrors(found)
    if (Object.keys(found).length > 0) return
    // Untouched: the API already linked the request channel, so do not replace that link.
    const channelIds = channelOptions && selection.isTouched() ? values.channelIds : undefined
    create.mutate({ input, channelIds })
  }

  return (
    <SettingsPage title={m.new_payment_method()}>
      <PaymentMethodForm
        mode="create"
        defs={defs}
        values={values}
        errors={errors}
        canSave={can("settings:write")}
        pending={create.isPending}
        onChange={changeValues}
        onSubmit={submit}
        channels={channelOptions}
        queryError={queryError}
      />
    </SettingsPage>
  )
}
