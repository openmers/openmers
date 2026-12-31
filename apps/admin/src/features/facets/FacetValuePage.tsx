import { Alert, Hint, Input, Label, SkeletonCard, toast } from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { SettingsForm } from "../../components/SettingsForm"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { languageName, useShopLanguages } from "../../lib/languages"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { type ChannelOption, ChannelsField } from "../channels/ChannelsField"
import { sameChannels } from "../channels/channelIds"
import { NotFound } from "../shell/NotFound"
import { FacetValueDelete } from "./FacetValueDelete"
import {
  buildFacetValueCreate,
  buildFacetValueUpdate,
  emptyFacetValue,
  type FacetErrors,
  type FacetValueDetail,
  type FacetValueFormValues,
  toFacetValueValues,
} from "./facetsForm"

type Props = {
  facetCode: string
  /** `undefined` adds a new value. */
  value?: FacetValueDetail
  languages: string[]
  /** `undefined` when the admin cannot list channels; the assignment section is then hidden. */
  channels?: ChannelOption[]
  canWrite: boolean
}

/** One value of a facet; without `code` a new one. */
export function FacetValuePage({ facetCode, code }: { facetCode: string; code?: string }) {
  const { can } = usePermissions()
  const canWrite = can("products:write")
  const canReadChannels = can("channels:read")
  const languages = useShopLanguages()
  const facet = useQuery(rpc.admin.facets.get.queryOptions({ input: { code: facetCode } }))
  const channels = useQuery({
    ...rpc.admin.channels.list.queryOptions(),
    enabled: canReadChannels,
  })
  if (facet.error) return <Alert variant="error">{toApiError(facet.error).message}</Alert>
  if (!facet.data) return <SkeletonCard className="h-48" />
  const value = facet.data.values.find((item) => item.code === code)
  if (code === undefined ? !canWrite : !value) return <NotFound />
  return (
    <ValueForm
      key={code}
      facetCode={facetCode}
      value={value}
      languages={languages}
      channels={canReadChannels ? channels.data : undefined}
      canWrite={canWrite}
    />
  )
}

/** Adds or edits the value and, on edit, replaces its channel set only when it changed. */
function ValueForm({ facetCode, value, languages, channels, canWrite }: Props) {
  const navigate = useNavigate()
  const closeTo = `/settings/facets/${encodeURIComponent(facetCode)}`
  const leave = () => void navigate({ to: closeTo, ignoreBlocker: true })
  const queryClient = useQueryClient()
  const [start] = useState<FacetValueFormValues>(() =>
    value ? toFacetValueValues(value, languages) : emptyFacetValue(languages),
  )
  const [values, setValues] = useState(start)
  const [channelIds, setChannelIds] = useState<string[]>(() => [...(value?.channelIds ?? [])])
  const [errors, setErrors] = useState<FacetErrors>({})

  const save = useMutation({
    mutationFn: async () => {
      if (!value) {
        const built = buildFacetValueCreate(facetCode, values)
        setErrors(built.errors)
        if (Object.keys(built.errors).length > 0) return null
        return rpc.admin.facets.values.create(built.input)
      }
      const built = buildFacetValueUpdate(facetCode, value, values)
      setErrors(built.errors)
      if (Object.keys(built.errors).length > 0) return null
      const result = await rpc.admin.facets.values.update(built.input)
      if (channels && !sameChannels(channelIds, value.channelIds)) {
        await rpc.admin.facets.values.setChannels({
          facetCode,
          code: result.code,
          channelIds,
        })
      }
      return result
    },
    onSuccess: (result) => {
      if (!result) return
      toast.success(value ? m.facet_value_saved() : m.facet_value_created())
      void queryClient.invalidateQueries({
        queryKey: rpc.admin.facets.get.key({ input: { code: facetCode } }),
      })
      leave()
    },
    onError: (error) => setErrors({ form: toApiError(error).message }),
  })

  function rename(lang: string, name: string) {
    setValues((current) => ({
      ...current,
      translations: current.translations.map((item) =>
        item.lang === lang ? { ...item, name } : item,
      ),
    }))
  }

  return (
    <SettingsForm
      title={value ? value.code : m.new_facet_value()}
      closeTo={closeTo}
      parent={facetCode}
      canSave={canWrite}
      dirty={
        JSON.stringify(values) !== JSON.stringify(start) ||
        !sameChannels(channelIds, value?.channelIds ?? [])
      }
      saveDisabled={value ? undefined : false}
      saveLabel={value ? undefined : m.create()}
      noValidate
      isPending={save.isPending}
      onSave={() => save.mutate()}
      extra={
        value ? <FacetValueDelete facetCode={facetCode} value={value} onDeleted={leave} /> : null
      }
    >
      {errors.form ? <Alert variant="error">{errors.form}</Alert> : null}
      <div className="flex flex-col gap-1">
        <Label htmlFor="value-code">{m.code()}</Label>
        <Input
          id="value-code"
          maxLength={64}
          value={values.code}
          aria-invalid={errors.code ? true : undefined}
          aria-describedby={errors.code ? "value-code-error" : undefined}
          onChange={(event) => setValues({ ...values, code: event.target.value })}
        />
        {errors.code ? (
          <Hint id="value-code-error" variant="error" role="alert">
            {errors.code}
          </Hint>
        ) : null}
      </div>
      {values.translations.map((item) => (
        <div key={item.lang} className="flex flex-col gap-1">
          <Label htmlFor={`value-name-${item.lang}`}>
            {m.name_2({ lang: languageName(item.lang) })}
          </Label>
          <Input
            id={`value-name-${item.lang}`}
            maxLength={200}
            value={item.name}
            aria-invalid={errors.translations ? true : undefined}
            aria-describedby={errors.translations ? "value-names-error" : undefined}
            onChange={(event) => rename(item.lang, event.target.value)}
          />
        </div>
      ))}
      {errors.translations ? (
        <Hint id="value-names-error" variant="error" role="alert">
          {errors.translations}
        </Hint>
      ) : null}
      {value && channels ? (
        <ChannelsField
          channels={channels}
          value={channelIds}
          noun={m.facet_value()}
          disabled={!canWrite}
          onChange={setChannelIds}
        />
      ) : null}
    </SettingsForm>
  )
}
