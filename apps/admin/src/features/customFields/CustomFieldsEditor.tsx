import { fitsCategory } from "@openmers/contract/fieldUses"
import { Alert, buttonVariants, Container, Heading, Hint, Label } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { languageName, useShopLanguages } from "../../lib/languages"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { FieldValueList } from "./FieldValueList"
import { entityLabel, type FieldDefinition, type FieldEntity, type FieldValues } from "./fieldTypes"
import { NewField } from "./NewField"

type Props = {
  entity: FieldEntity
  value: FieldValues
  disabled?: boolean
  onChange: (value: FieldValues) => void
  /** What the record is, for fields that are only for some categories. */
  product?: { productType?: string | null; googleCategory?: string | null }
}

export const useFields = (entity: FieldEntity) => {
  // one read for every kind of record: the same answer serves the whole admin
  const query = useQuery(rpc.admin.fieldDefinitions.list.queryOptions({ input: {} }))
  return {
    error: query.error,
    fields: query.data?.items.filter((field) => field.entity === entity) ?? [],
  }
}

/** A value written before the category changed stays in sight: lists and collections still use it. */
const shownFor = (fields: FieldDefinition[], { value, product = {} }: Props) =>
  fields.filter(
    ({ key, rules }) => fitsCategory(rules.categories, product) || value[key] !== undefined,
  )

/** The product's fields in a card of their own, and the button that adds one. */
export function CustomFieldsCard(props: Props & { entity: "product" }) {
  const { entity } = props
  const canAdd = usePermissions().can("settings:write")
  // read once here: a second reader of a failed answer would ask again and remount in a loop
  const state = useFields(entity)
  const defined = state.fields.length > 0
  const fields = shownFor(state.fields, props)
  const none = fields.length === 0 && !state.error
  if (none && !canAdd) return null
  return (
    <Container className="flex flex-col gap-4">
      {none ? (
        <div className="flex flex-col gap-1">
          <Heading level="h2">{m.custom_fields()}</Heading>
          <Hint>{defined ? m.no_field_for_category() : m.custom_fields_empty()}</Hint>
        </div>
      ) : (
        <Fields {...props} fields={fields} error={state.error} />
      )}
      {canAdd ? (
        <div className="flex flex-wrap gap-2">
          <NewField entity={entity} name={entityLabel[entity]} />
          {defined ? (
            <Link
              to="/settings/custom-fields/$entity"
              params={{ entity }}
              className={buttonVariants({ size: "small", variant: "transparent" })}
            >
              {m.manage_fields()}
            </Link>
          ) : null}
        </div>
      ) : null}
    </Container>
  )
}

/**
 * The shop's own fields of one record. It only edits `value`: the record's form saves it with the rest,
 * and keys without a definition pass through untouched. Nothing is rendered when there is no field.
 */
export function CustomFieldsEditor(props: Props) {
  const { fields, error } = useFields(props.entity)
  return <Fields {...props} fields={shownFor(fields, props)} error={error} />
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
