import { Alert, Checkbox, Hint, Input, Label, Skeleton, Text, toast } from "@openmers/ui"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { SettingsForm } from "../../components/SettingsForm"
import { SwitchRow } from "../../components/SettingsPage"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { getLocale } from "../../paraglide/runtime.js"
import { type DeliveryEstimates, useDeliverySettings, useMethodNames } from "./useDeliverySettings"

const BACK = "/settings/shipping"
const weekday = new Intl.DateTimeFormat(getLocale(), { weekday: "long", timeZone: "UTC" })
/** 1 = Monday; 5 January 1970 was one. */
const WEEK = [1, 2, 3, 4, 5, 6, 7].map((day) => ({
  day,
  name: weekday.format(Date.UTC(1970, 0, 4 + day)),
}))

/** When a parcel should arrive, shown to buyers next to each method. */
export function DeliveryEstimatesPage() {
  const { query } = useDeliverySettings()
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <Skeleton className="h-96 w-full" />
  return <EstimatesForm saved={query.data.estimates} />
}

type Transit = Record<string, { min: string; max: string }>

function EstimatesForm({ saved }: { saved: DeliveryEstimates }) {
  const navigate = useNavigate()
  const canWrite = usePermissions().can("settings:write")
  const { save } = useDeliverySettings()
  const methods = useMethodNames()
  const [enabled, setEnabled] = useState(saved.enabled)
  const [handling, setHandling] = useState(String(saved.handlingDays))
  const [cutoff, setCutoff] = useState(String(saved.cutoffHour))
  const [workDays, setWorkDays] = useState(saved.workDays)
  const [transit, setTransit] = useState<Transit>(() =>
    Object.fromEntries(
      Object.entries(saved.transit).map(([id, { min, max }]) => [
        id,
        { min: String(min), max: String(max) },
      ]),
    ),
  )
  const [dirty, setDirty] = useState(false)
  const [error, setError] = useState<string>()

  function submit() {
    const filled = Object.entries(transit).filter(([, { min, max }]) => min !== "" || max !== "")
    // One of the two is enough: "2" means exactly two days.
    const days = filled.map(
      ([id, { min, max }]) => [id, { min: Number(min || max), max: Number(max || min) }] as const,
    )
    if (days.some(([, { min, max }]) => min > max)) {
      setError(m.the_shortest_time_is_above_the_longest())
      return
    }
    if (workDays.length === 0) {
      setError(m.choose_a_working_day())
      return
    }
    const estimates = {
      enabled,
      handlingDays: Number(handling),
      cutoffHour: Number(cutoff),
      workDays: [...workDays].sort(),
      transit: Object.fromEntries(days),
    }
    save.mutate(
      { estimates },
      {
        onSuccess: () => {
          toast.success(m.shipping_settings_saved())
          void navigate({ to: BACK, ignoreBlocker: true })
        },
        onError: (failure) => setError(toApiError(failure).message),
      },
    )
  }
  const number = (id: string, value: string, set: (value: string) => void, max = 120, min = 0) => (
    <Input
      id={id}
      type="number"
      min={min}
      max={max}
      className="w-24"
      value={value}
      onChange={(event) => {
        set(event.target.value)
        setDirty(true)
      }}
    />
  )

  return (
    <SettingsForm
      title={m.delivery_estimates()}
      hint={m.delivery_estimates_hint()}
      closeTo={BACK}
      canSave={canWrite}
      dirty={dirty}
      isPending={save.isPending}
      onSave={submit}
    >
      <SwitchRow
        label={m.show_delivery_dates()}
        checked={enabled}
        onChange={(on) => {
          setEnabled(on)
          setDirty(true)
        }}
      />
      <div className="flex flex-col gap-1">
        <Label htmlFor="handling-days">{m.days_to_prepare()}</Label>
        {number("handling-days", handling, setHandling)}
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="cutoff-hour">{m.last_order_hour()}</Label>
        {number("cutoff-hour", cutoff, setCutoff, 24, 1)}
        <Hint>{m.last_order_hour_hint()}</Hint>
      </div>
      <fieldset className="flex flex-wrap gap-4">
        <legend className="mb-2 text-sm font-medium">{m.working_days()}</legend>
        {WEEK.map(({ day, name }) => (
          <div key={day} className="flex items-center gap-2">
            <Checkbox
              id={`work-day-${day}`}
              checked={workDays.includes(day)}
              onCheckedChange={(on) => {
                setWorkDays(
                  on === true ? [...workDays, day] : workDays.filter((other) => other !== day),
                )
                setDirty(true)
              }}
            />
            <Label htmlFor={`work-day-${day}`}>{name}</Label>
          </div>
        ))}
      </fieldset>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">{m.days_on_the_way()}</legend>
        {methods.data?.items.map(({ publicId, name }) => {
          const own = transit[publicId] ?? { min: "", max: "" }
          const set = (part: Partial<typeof own>) =>
            setTransit((current) => ({ ...current, [publicId]: { ...own, ...part } }))
          return (
            <div key={publicId} className="flex flex-wrap items-center gap-2">
              <Text size="small" className="min-w-40 flex-1">
                {name}
              </Text>
              <Label htmlFor={`min-${publicId}`} className="sr-only">
                {m.shortest_time({ name })}
              </Label>
              {number(`min-${publicId}`, own.min, (min) => set({ min }))}
              <span aria-hidden>–</span>
              <Label htmlFor={`max-${publicId}`} className="sr-only">
                {m.longest_time({ name })}
              </Label>
              {number(`max-${publicId}`, own.max, (max) => set({ max }))}
            </div>
          )
        })}
        <Hint>{m.days_on_the_way_hint()}</Hint>
      </fieldset>
      {error ? <Alert variant="error">{error}</Alert> : null}
    </SettingsForm>
  )
}
