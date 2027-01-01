import { Alert, Button, Container, Heading, SkeletonCard } from "@openmers/ui"
import { Pencil } from "@openmers/ui/icons"
import { useQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { SettingsSection } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { FieldDefinitionPage } from "../customFields/FieldDefinitionPage"
import { FieldDefinitionsSection } from "../customFields/FieldDefinitionsSection"
import { PageContainer } from "../shell/PageContainer"
import { usePageTitle } from "../shell/usePageTitle"
import { ContentEntriesTable } from "./ContentEntriesTable"
import { ContentTypeDialog } from "./ContentTypeDialog"
import { DeleteContent } from "./DeleteContent"

/** One content type: its entries and the fields an entry has, or the field that is open. */
export function ContentTypePage({ id, field }: { id: string; field?: string }) {
  const navigate = useNavigate()
  const canWrite = usePermissions().canGlobal("pages:write")
  const [renaming, setRenaming] = useState(false)
  const query = useQuery(rpc.admin.contentTypes.list.queryOptions())
  const type = query.data?.items.find((item) => item.id === id)
  usePageTitle(field ? null : type?.name)
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <SkeletonCard className="h-48" />
  if (!type) return <Alert variant="error">{m.the_content_type_was_not_found()}</Alert>
  if (field) {
    return (
      <FieldDefinitionPage
        entity={type.id}
        field={field}
        closeTo={`/content/${type.id}`}
        parent={type.name}
      />
    )
  }
  return (
    <PageContainer>
      <Container className="flex flex-wrap items-center justify-between gap-3">
        <Heading level="h1">{type.name}</Heading>
        {canWrite ? (
          <div className="flex items-center gap-2">
            <Button size="small" variant="secondary" onClick={() => setRenaming(true)}>
              <Pencil aria-hidden />
              {m.rename()}
            </Button>
            <DeleteContent
              name={type.name}
              note={m.its_fields_are_deleted_too_a_type_that()}
              remove={() => rpc.admin.contentTypes.delete({ id: type.id })}
              onDone={() => void navigate({ to: "/content" })}
            />
          </div>
        ) : null}
        <ContentTypeDialog type={type} open={renaming} onClose={() => setRenaming(false)} />
      </Container>
      <ContentEntriesTable type={type} canWrite={canWrite} />
      <SettingsSection title={m.fields()} hint={m.what_every_entry_of_this_type_is_made()}>
        <FieldDefinitionsSection
          entity={type.id}
          name={type.name}
          linkTo={(id) => ({
            to: "/content/$typeId/$field",
            params: { typeId: type.id, field: id },
          })}
        />
      </SettingsSection>
    </PageContainer>
  )
}
