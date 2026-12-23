import { Alert, Button, Container, Heading, Skeleton, Text } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { FieldDefinitionsSection } from "../customFields/FieldDefinitionsSection"
import { PageContainer } from "../shell/PageContainer"
import { usePageTitle } from "../shell/usePageTitle"
import { ContentEntriesTable } from "./ContentEntriesTable"
import { ContentTypeDialog } from "./ContentTypeDialog"
import { DeleteContent } from "./DeleteContent"

/** One content type: its entries and the fields an entry has. */
export function ContentTypePage({ id }: { id: string }) {
  const navigate = useNavigate()
  const canWrite = usePermissions().canGlobal("pages:write")
  const [renaming, setRenaming] = useState(false)
  const query = useQuery(rpc.admin.contentTypes.list.queryOptions())
  const type = query.data?.items.find((item) => item.id === id)
  usePageTitle(type?.name ?? null)
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <Skeleton className="h-48 w-full" />
  if (!type) return <Alert variant="error">The content type was not found.</Alert>
  return (
    <PageContainer>
      <Container className="flex flex-wrap items-center justify-between gap-3">
        <Heading level="h1">{type.name}</Heading>
        {canWrite ? (
          <div className="flex items-center gap-2">
            <Button size="small" variant="secondary" onClick={() => setRenaming(true)}>
              Rename
            </Button>
            <DeleteContent
              name={type.name}
              note="Its fields are deleted too. A type that still has entries, or that a custom field points at, stays."
              remove={() => rpc.admin.contentTypes.delete({ id: type.id })}
              onDone={() => void navigate({ to: "/content" })}
            />
          </div>
        ) : null}
        <ContentTypeDialog type={type} open={renaming} onClose={() => setRenaming(false)} />
      </Container>
      <ContentEntriesTable type={type} canWrite={canWrite} />
      <Container className="flex flex-col gap-3 px-0">
        <div className="flex flex-col gap-1 px-6">
          <Heading level="h2">Fields</Heading>
          <Text size="small" className="text-muted-foreground">
            What every entry of this type is made of.
          </Text>
        </div>
        <FieldDefinitionsSection entity={type.id} />
      </Container>
    </PageContainer>
  )
}
