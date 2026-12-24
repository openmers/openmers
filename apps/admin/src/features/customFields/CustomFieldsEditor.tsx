import { Alert, Container, Heading, Hint, Label } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { languageName, useShopLanguages } from "../../lib/languages"
import { m } from "../../paraglide/messages.js"
import { FieldValueList } from "./FieldValueList"
import type { FieldDefinition, FieldEntity, FieldValues } from "./fieldTypes"

type Props = {
  entity: FieldEntity
  value: FieldValues
  disabled?: boolean
  onChange: (value: FieldValues) => void
}

export const useFields = (entity: FieldEntity) => {
  // one read for every kind of record: the same answer serves the whole admin
  const query = useQuery(rpc.admin.fieldDefinitions.list.queryOptions({ input: {} }))
  return {
    error: query.error,
    fields: query.data?.items.filter((field) => field.entity === entity) ?? [],
  }
}

/** The editor in its own card; no card when the shop has no field for this kind of record. */
export function CustomFieldsCard(props: Props) {
  // read once here: a second reader of a failed answer would ask again and remount in a loop
  const state = useFields(props.entity)
  if (state.fields.length === 0 && !state.error) return null
  return (
    <Container>
      <Fields {...props} {...state} />
    </Container>
  )
}

/**
 * The shop's own fields of one record. It only edits `value`: the record's form saves it with the rest,
 * and keys without a definition pass through untouched. Nothing is rendered when there is no field.
 */
export function CustomFieldsEditor(props: Props) {
  return <Fields {...props} {...useFields(props.entity)} />
}

function Fields({
  value,
  disabled = false,
  onChange,
  fields,
  error,
}: Props & Pick<ReturnType<typeof useFields>, "fields" | "error">) {
  if (error) return <Alert variant="error">{toApiError(error).message}</Alert>
  if (fields.length === 0) return null
  return (
    <fieldset disabled={disabled} className="flex flex-col gap-4">
      <Heading level="h2">{m.custom_fields()}</Heading>
      {fields.map((field) => (
        <FieldRow
          key={field.id}
          field={field}
          value={value[field.key]}
          disabled={disabled}
          onChange={(next) => onChange({ ...value, [field.key]: next })}
        />
      ))}
    </fieldset>
  )
}

function FieldRow({
  field,
  value,
  disabled,
  onChange,
}: {
  field: FieldDefinition
  value: unknown
  disabled: boolean
  onChange: (value: unknown) => void
}) {
  const languages = useShopLanguages()
  const id = `custom-${field.entity}-${field.key}`
  const byLang = (value ?? {}) as Record<string, unknown>
  return (
    <div className="flex flex-col gap-1">
      {field.translated && languages.length > 1 ? (
        languages.map((lang) => (
          <div key={lang} className="flex flex-col gap-1">
            <Label htmlFor={`${id}-${lang}`}>
              {field.name} ({languageName(lang)})
            </Label>
            <FieldValueList
              id={`${id}-${lang}`}
              field={field}
              value={byLang[lang]}
              disabled={disabled}
              onChange={(next) => onChange({ ...byLang, [lang]: next })}
            />
          </div>
        ))
      ) : (
        <>
          <Label htmlFor={id}>{field.name}</Label>
          <FieldValueList
            id={id}
            field={field}
            value={field.translated ? byLang[languages[0] ?? "en"] : value}
            disabled={disabled}
            onChange={(next) =>
              onChange(field.translated ? { ...byLang, [languages[0] ?? "en"]: next } : next)
            }
          />
        </>
      )}
      {field.description ? <Hint>{field.description}</Hint> : null}
    </div>
  )
}
