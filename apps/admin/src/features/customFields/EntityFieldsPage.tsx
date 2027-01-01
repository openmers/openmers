import { SettingsPage } from "../../components/SettingsPage"
import { m } from "../../paraglide/messages.js"
import { NotFound } from "../shell/NotFound"
import { usePageTitle } from "../shell/usePageTitle"
import { FieldDefinitionPage } from "./FieldDefinitionPage"
import { FieldDefinitionsSection } from "./FieldDefinitionsSection"
import { entityLabel, type RecordEntity } from "./fieldTypes"

const isRecordEntity = (value: string): value is RecordEntity => Object.hasOwn(entityLabel, value)

/** The own fields of one kind of record, or the one of them that is open. */
export function EntityFieldsPage({ entity, field }: { entity: string; field?: string }) {
  if (!isRecordEntity(entity)) return <NotFound />
  if (field === undefined) return <EntityFields key={entity} entity={entity} />
  return (
    <FieldDefinitionPage
      entity={entity}
      field={field}
      closeTo={`/settings/custom-fields/${entity}`}
      parent={entityLabel[entity]}
    />
  )
}

function EntityFields({ entity }: { entity: RecordEntity }) {
  usePageTitle(entityLabel[entity])
  return (
    <SettingsPage title={entityLabel[entity]} hint={m.add_your_own_details_to_records_such_as()}>
      <FieldDefinitionsSection
        entity={entity}
        name={entityLabel[entity]}
        linkTo={(field) => ({
          to: "/settings/custom-fields/$entity/$field",
          params: { entity, field },
        })}
      />
    </SettingsPage>
  )
}
