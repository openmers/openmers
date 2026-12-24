import {
  Checkbox,
  Hint,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  Textarea,
} from "@openmers/ui"
import { languageName, useShopLanguages } from "../../lib/languages"
import { m } from "../../paraglide/messages.js"
import type { FieldForm } from "./fieldForm"
import {
  canTranslate,
  type FieldEntity,
  type FieldType,
  limitLabel,
  TEAM_ONLY,
  typeLabel,
} from "./fieldTypes"
import { ReferenceTarget } from "./ReferenceTarget"

/** The inputs of one definition; key, type and shape are fixed once it is created. */
export function FieldDefinitionForm({
  entity,
  form,
  created,
  onChange,
}: {
  entity: FieldEntity
  form: FieldForm
  created: boolean
  onChange: (form: FieldForm) => void
}) {
  const languages = useShopLanguages()
  const change = (patch: Partial<FieldForm>) => onChange({ ...form, ...patch })
  const limit = limitLabel(form.type)
  const hasChoices = form.choices.trim() !== ""

  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1">
          <Label htmlFor="field-name">{m.name()}</Label>
          <Input
            id="field-name"
            value={form.name}
            maxLength={100}
            placeholder={m.material()}
            onChange={(event) => change({ name: event.target.value })}
          />
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="field-key">{m.key()}</Label>
          <Input
            id="field-key"
            value={form.key}
            maxLength={40}
            disabled={created}
            aria-describedby="field-key-hint"
            onChange={(event) => change({ key: event.target.value })}
          />
          <Hint id="field-key-hint">
            {created ? m.cannot_change() : m.made_from_the_name_when_empty_cannot_change()}
          </Hint>
        </div>
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="field-type">{m.type()}</Label>
        <Select
          value={form.type}
          disabled={created}
          onValueChange={(type) => change({ type: type as FieldType })}
        >
          <SelectTrigger id="field-type">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(typeLabel).map(([type, label]) => (
              <SelectItem key={type} value={type}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {form.type === "reference" ? (
        <ReferenceTarget value={form.to} disabled={created} onChange={(to) => change({ to })} />
      ) : null}
      <div className="flex items-center gap-2">
        <Checkbox
          id="field-list"
          checked={form.list}
          disabled={created}
          onCheckedChange={(list) => change({ list })}
        />
        <Label htmlFor="field-list">{m.takes_several_values()}</Label>
      </div>
      {canTranslate(form.type) ? (
        <div className="flex items-center gap-2">
          <Checkbox
            id="field-translated"
            checked={form.translated && !hasChoices}
            disabled={created || hasChoices}
            onCheckedChange={(translated) => change({ translated })}
          />
          <Label htmlFor="field-translated">{m.written_separately_for_each_language()}</Label>
        </div>
      ) : null}
      {form.type === "text" && !form.translated ? (
        <div className="flex flex-col gap-1">
          <Label htmlFor="field-choices">{m.allowed_values_one_per_line()}</Label>
          <Textarea
            id="field-choices"
            value={form.choices}
            placeholder={m.cotton_linen()}
            onChange={(event) => change({ choices: event.target.value })}
          />
          <Hint>{m.leave_empty_to_allow_any_text()}</Hint>
        </div>
      ) : null}
      {limit ? (
        <div className="grid grid-cols-2 gap-3">
          {(["min", "max"] as const).map((side) => (
            <div key={side} className="flex flex-col gap-1">
              <Label htmlFor={`field-${side}`}>
                {side === "min" ? m.smallest() : m.largest()} {limit}
              </Label>
              <Input
                id={`field-${side}`}
                type="number"
                step="any"
                value={form[side]}
                onChange={(event) => change({ [side]: event.target.value })}
              />
            </div>
          ))}
        </div>
      ) : null}
      <div className="flex flex-col gap-1">
        <Label htmlFor="field-description">{m.help_text_for_your_team()}</Label>
        <Input
          id="field-description"
          value={form.description}
          maxLength={500}
          onChange={(event) => change({ description: event.target.value })}
        />
      </div>
      {TEAM_ONLY.has(entity) ? null : (
        <div className="flex items-center gap-2">
          <Switch
            id="field-public"
            checked={form.public}
            onCheckedChange={(shown) => change({ public: shown })}
          />
          <Label htmlFor="field-public">{m.show_in_the_shop()}</Label>
        </div>
      )}
      {form.public && !TEAM_ONLY.has(entity)
        ? languages.map((lang) => (
            <div key={lang} className="flex flex-col gap-1">
              <Label htmlFor={`field-label-${lang}`}>
                {m.name_in_the_shop({ lang: languageName(lang) })}
              </Label>
              <Input
                id={`field-label-${lang}`}
                value={form.labels[lang] ?? ""}
                maxLength={100}
                placeholder={form.name}
                onChange={(event) =>
                  change({ labels: { ...form.labels, [lang]: event.target.value } })
                }
              />
            </div>
          ))
        : null}
    </>
  )
}
