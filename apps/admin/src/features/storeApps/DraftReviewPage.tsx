import { Alert, Container, Heading, Skeleton, Text } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { usePermissions } from "../../lib/permissions"
import { statusLabel } from "../../lib/statusLabel"
import { lower } from "../../lib/text"
import { m } from "../../paraglide/messages.js"
import { serverErrorMessage } from "../apps/appsForm"
import { usePageTitle } from "../shell/usePageTitle"
import { AppPageView } from "./AppPageView"
import { DraftActions } from "./DraftActions"
import { DraftChanges } from "./DraftChanges"
import { DraftCheckout } from "./DraftCheckout"
import { DraftRights } from "./DraftRights"
import { DraftStorefront } from "./DraftStorefront"
import { TryDraft } from "./TryDraft"

/** Everything a person needs to decide about a draft: its problems, rights, files and a trial. */
export function DraftReviewPage({ id }: { id: string }) {
  const { canGlobal } = usePermissions()
  const [passOnFailure, setPassOnFailure] = useState(false)
  const query = useQuery(rpc.admin.storeApps.drafts.review.queryOptions({ input: { id } }))
  usePageTitle(query.data?.app.name ?? null)
  if (query.error) return <Alert variant="error">{serverErrorMessage(query.error)}</Alert>
  if (!query.data) return <Skeleton className="h-96 w-full" />
  const review = query.data
  const open = review.status === "open"
  const works = open && canGlobal("apps:write") && review.problems.length === 0
  return (
    <div className="flex flex-col gap-4">
      <Container className="flex flex-col gap-3">
        <Heading level="h1">{review.app.name}</Heading>
        <Text size="small" className="text-muted-foreground">
          {review.liveVersion === null
            ? m.a_new_app_nothing_of_it_is_live()
            : m.a_change_to_the_live_version({ liveVersion: review.liveVersion })}
        </Text>
        {open ? null : (
          <Alert variant="info">
            {m.this_draft_was({ status: lower(statusLabel(review.status)) })}
          </Alert>
        )}
        {open && review.outdated ? (
          <Alert variant="warning">{m.a_newer_version_went_live_since_this_draft()}</Alert>
        ) : null}
        {review.problems.map((problem) => (
          <Alert key={problem} variant="error">
            {problem}
          </Alert>
        ))}
        {open && canGlobal("apps:write") ? (
          <DraftActions review={review} passOnFailure={passOnFailure} />
        ) : null}
      </Container>
      <DraftRights review={review} />
      <DraftStorefront review={review} works={works} />
      <DraftCheckout
        checkout={review.checkout}
        passOnFailure={passOnFailure}
        onChange={open ? setPassOnFailure : undefined}
      />
      {works && review.hasPage ? (
        <Container className="flex h-144 flex-col gap-3">
          <Heading level="h2">{m.its_page()}</Heading>
          <AppPageView key={review.revision} draft={review.id} />
        </Container>
      ) : null}
      {works ? <TryDraft key={review.functions.join()} review={review} /> : null}
      <DraftChanges changes={review.changes} />
    </div>
  )
}
