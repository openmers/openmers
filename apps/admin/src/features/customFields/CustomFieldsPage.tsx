import { Container, Heading, Tabs, TabsList, TabsTrigger, Text } from "@openmers/ui"
import { useState } from "react"
import { m } from "../../paraglide/messages.js"
import { FieldDefinitionsSection } from "./FieldDefinitionsSection"
import { ENTITIES, entityLabel, type RecordEntity } from "./fieldTypes"

/** Settings → Custom fields: the shop's own fields, per kind of record. */
export function CustomFieldsPage() {
  const [entity, setEntity] = useState<RecordEntity>("product")
  return (
    <Container className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <Heading level="h2">{m.custom_fields()}</Heading>
        <Text size="small" className="text-muted-foreground">
          {m.add_your_own_details_to_records_such_as()}
        </Text>
      </div>
      <Tabs value={entity} onValueChange={(next) => setEntity(next as RecordEntity)}>
        <TabsList className="flex-wrap">
          {ENTITIES.map((item) => (
            <TabsTrigger key={item} value={item}>
              {entityLabel[item]}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <FieldDefinitionsSection key={entity} entity={entity} />
    </Container>
  )
}
