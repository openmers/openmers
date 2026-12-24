import { Alert, toast } from "@openmers/ui"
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
import { ShippingMethodForm } from "./ShippingMethodForm"
import {
  buildCreate,
  type CreateInput,
  emptyShipping,
  type FieldErrors,
  type ShippingFormValues,
} from "./shippingForm"
import { useShippingOptions } from "./useShippingOptions"

type Submit = { input: CreateInput; channelIds?: string[] }

/** New shipping method; the API links the caller's channel, then `setChannels` applies the selection. */
export function ShippingMethodCreate() {
  usePageTitle(m.new_shipping_method())
  const navigate = useNavigate()
  const { can } = usePermissions()
  const [entered, setValues] = useState<ShippingFormValues>(emptyShipping)
  const [zoneChosen, setZoneChosen] = useState(false)
  const [errors, setErrors] = useState<FieldErrors>({})
  const canReadChannels = can("channels:read")
  const channels = useQuery({
    ...rpc.admin.channels.list.queryOptions(),
    enabled: canReadChannels,
  })
  const channelOptions = canReadChannels ? channels.data : undefined
  const { loadFailed, ...options } = useShippingOptions()
  // A new shop has one zone, its own country; shipping worldwide at a home fee must be a choice.
  const onlyZone = options.zones?.length === 1 ? options.zones[0]?.id : undefined
  const values = zoneChosen || !onlyZone ? entered : { ...entered, zoneId: onlyZone }
  const selection = useDefaultChannel({
    channels: channelOptions,
    value: values.channelIds,
    onChange: (channelIds) => setValues((current) => ({ ...current, channelIds })),
  })

  const create = useMutation({
    mutationFn: async ({ input, channelIds }: Submit) => {
      const result = await rpc.admin.shippingMethods.create(input)
      if (channelIds) {
        await rpc.admin.shippingMethods.setChannels({ publicId: result.publicId, channelIds })
      }
      return result
    },
    onSuccess: (result) => {
      toast.success(m.shipping_method_created())
      void navigate({
        to: "/settings/shipping/$shippingMethodId",
        params: { shippingMethodId: result.publicId },
      })
    },
    onError: (error) => setErrors({ form: toApiError(error).message }),
  })

  function changeValues(next: ShippingFormValues) {
    if (next.channelIds !== values.channelIds) selection.markTouched()
    if (next.zoneId !== values.zoneId) setZoneChosen(true)
    setValues(next)
  }

  function submit() {
    const { input, errors: found } = buildCreate(values)
    setErrors(found)
    if (Object.keys(found).length > 0) return
    // Untouched: the API already linked the request channel, so do not replace that link.
    const channelIds = channelOptions && selection.isTouched() ? values.channelIds : undefined
    create.mutate({ input, channelIds })
  }

  return (
    <SettingsPage title={m.new_shipping_method()}>
      {loadFailed ? (
        <Alert variant="warning">{m.could_not_load_zones_tax_categories_or_pickup()}</Alert>
      ) : null}
      <ShippingMethodForm
        mode="create"
        values={values}
        errors={errors}
        canSave={can("settings:write")}
        pending={create.isPending}
        onChange={changeValues}
        onSubmit={submit}
        channels={channelOptions}
        {...options}
      />
    </SettingsPage>
  )
}
