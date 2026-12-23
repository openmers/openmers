import { Container, Heading, Tabs, TabsList, TabsTrigger, Text } from "@openmers/ui"
import { useState } from "react"
import { FieldDefinitionsSection } from "./FieldDefinitionsSection"
import { ENTITIES, entityLabel, type RecordEntity } from "./fieldTypes"

/** Settings → Custom fields: the shop's own fields, per kind of record. */
export function CustomFieldsPage() {
  const [entity, setEntity] = useState<RecordEntity>("product")
  return (
    <Container className="flex flex-col gap-3 px-0">
      <div className="flex flex-col gap-1 px-6">
        <Heading level="h2">Custom fields</Heading>
        <Text size="small" className="text-muted-foreground">
          Add your own details to records, such as a material or a care guide.
        </Text>
      </div>
      <Tabs
        value={entity}
        onValueChange={(next) => setEntity(next as RecordEntity)}
        className="px-6"
      >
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
