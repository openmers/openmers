import { Container } from "@openmers/ui"
import { SettingsPage } from "../../components/SettingsPage"
import { m } from "../../paraglide/messages.js"
import { NotFound } from "../shell/NotFound"
import { usePageTitle } from "../shell/usePageTitle"
import { FieldDefinitionsSection } from "./FieldDefinitionsSection"
import { entityLabel, type RecordEntity } from "./fieldTypes"

const isRecordEntity = (value: string): value is RecordEntity => Object.hasOwn(entityLabel, value)

/** The own fields of one kind of record. */
export function EntityFieldsPage({ entity }: { entity: string }) {
  const known = isRecordEntity(entity)
  usePageTitle(known ? entityLabel[entity] : null)
  if (!known) return <NotFound />
  return (
    <SettingsPage title={entityLabel[entity]} hint={m.add_your_own_details_to_records_such_as()}>
      <Container className="flex flex-col gap-3">
        <FieldDefinitionsSection key={entity} entity={entity} />
      </Container>
    </SettingsPage>
  )
}
