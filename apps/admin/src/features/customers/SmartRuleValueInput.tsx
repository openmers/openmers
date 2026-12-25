import {
  Checkbox,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  Text,
} from "@openmers/ui"
import { CurrencySelect } from "../../components/CurrencySelect"
import { ScaledInput } from "../../components/ScaledInput"
import { m } from "../../paraglide/messages.js"
import { currencyFractionDigits } from "../prices/money"
import {
  CONSENT_CHANNELS,
  CONSENT_PURPOSES,
  type ConsentDraft,
  type CountDraft,
  type CountryDraft,
  CUSTOMER_SOURCES,
  type DateDraft,
  type FlagDraft,
  type LabelDraft,
  type SmartRuleCondition,
  SOURCE_LABELS,
  type SourceDraft,
  type TotalPaidDraft,
} from "./smartGroupRule"

type NumberDraft = CountDraft | DateDraft

function NumberValue({
  draft,
  onChange,
}: {
  draft: NumberDraft
  onChange: (draft: NumberDraft) => void
}) {
  return (
    <Input
      inputMode="numeric"
      value={draft.value}
      aria-label={draft.kind === "date" ? m.days_2() : m.value()}
      placeholder={draft.kind === "date" ? m.days_2() : m.value()}
      onChange={(event) => onChange({ ...draft, value: event.target.value })}
    />
  )
}

function TotalPaidValue({
  draft,
  onChange,
}: {
  draft: TotalPaidDraft
  onChange: (draft: TotalPaidDraft) => void
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <CurrencySelect
        value={draft.currency}
        aria-label={m.currency()}
        onChange={(currency) => onChange({ ...draft, currency })}
      />
      <ScaledInput
        digits={currencyFractionDigits(draft.currency.trim())}
        value={draft.value}
        aria-label={m.amount()}
        placeholder={m.amount()}
        onChange={(value) => onChange({ ...draft, value })}
      />
    </div>
  )
}

function SourceValue({
  draft,
  onChange,
}: {
  draft: SourceDraft
  onChange: (draft: SourceDraft) => void
}) {
  return (
    <div className="flex flex-wrap gap-3">
      {CUSTOMER_SOURCES.map((source) => {
        const checked = draft.value.includes(source)
        return (
          <div key={source} className="flex items-center gap-2">
            <Checkbox
              aria-label={SOURCE_LABELS[source]}
              checked={checked}
              onCheckedChange={() =>
                onChange({
                  ...draft,
                  value: checked
                    ? draft.value.filter((item) => item !== source)
                    : [...draft.value, source],
                })
              }
            />
            <Text size="small" className="capitalize">
              {SOURCE_LABELS[source]}
            </Text>
          </div>
        )
      })}
    </div>
  )
}

function ConsentValue({
  draft,
  onChange,
}: {
  draft: ConsentDraft
  onChange: (draft: ConsentDraft) => void
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-3">
      <Select
        value={draft.channel}
        onValueChange={(channel) => onChange({ ...draft, channel } as ConsentDraft)}
      >
        <SelectTrigger aria-label={m.channel()}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {CONSENT_CHANNELS.map((channel) => (
            <SelectItem key={channel} value={channel}>
              {channel}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select
        value={draft.purpose}
        onValueChange={(purpose) => onChange({ ...draft, purpose } as ConsentDraft)}
      >
        <SelectTrigger aria-label={m.purpose()}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {CONSENT_PURPOSES.map((purpose) => (
            <SelectItem key={purpose} value={purpose}>
              {purpose}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select
        value={draft.value}
        onValueChange={(value) => onChange({ ...draft, value } as ConsentDraft)}
      >
        <SelectTrigger aria-label={m.consent_state()}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="granted">{m.granted()}</SelectItem>
          <SelectItem value="withdrawn">{m.withdrawn()}</SelectItem>
        </SelectContent>
      </Select>
    </div>
  )
}

/** Typed value inputs for one rule condition. */
export function SmartRuleValueInput({
  condition,
  onChange,
}: {
  condition: SmartRuleCondition
  onChange: (condition: SmartRuleCondition) => void
}) {
  switch (condition.kind) {
    case "group":
      return null
    case "count":
    case "date":
      return <NumberValue draft={condition} onChange={(draft) => onChange(draft)} />
    case "total_paid":
      return <TotalPaidValue draft={condition} onChange={(draft) => onChange(draft)} />
    case "flag":
      return (
        <div className="flex items-center gap-2">
          <Switch
            checked={condition.value}
            aria-label={m.value()}
            onCheckedChange={(value) => onChange({ ...condition, value } as FlagDraft)}
          />
          <Text size="small">{condition.value ? m.yes() : m.no()}</Text>
        </div>
      )
    case "country":
      return (
        <Input
          value={condition.value}
          aria-label={m.country_codes()}
          placeholder="US, DE"
          onChange={(event) =>
            onChange({ ...condition, value: event.target.value } as CountryDraft)
          }
        />
      )
    case "label":
      return (
        <Input
          value={condition.value}
          aria-label={m.values()}
          placeholder={
            condition.field === "tag"
              ? "vip, wholesale"
              : condition.field === "city"
                ? "Berlin, Paris"
                : m.group_names()
          }
          onChange={(event) => onChange({ ...condition, value: event.target.value } as LabelDraft)}
        />
      )
    case "source":
      return <SourceValue draft={condition} onChange={(draft) => onChange(draft)} />
    case "consent":
      return <ConsentValue draft={condition} onChange={(draft) => onChange(draft)} />
  }
}
