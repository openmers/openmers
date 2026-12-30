import { Alert, Heading, Skeleton } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { SettingsPage } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { usePermissions } from "../../lib/permissions"
import { statusLabel } from "../../lib/statusLabel"
import { lower } from "../../lib/text"
import { m } from "../../paraglide/messages.js"
import { serverErrorMessage } from "../apps/appsForm"
import { usePageTitle } from "../shell/usePageTitle"
import { AppPageView } from "./AppPageView"
import { DraftSource } from "./AppSource"
import { DraftActions } from "./DraftActions"
import { DraftChanges } from "./DraftChanges"
import { DraftCheckout } from "./DraftCheckout"
import { DraftRights } from "./DraftRights"
import { DraftStorefront } from "./DraftStorefront"
import { StoreAppIcon } from "./StoreAppIcon"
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
    <SettingsPage
      icon={<StoreAppIcon icon={review.app.icon} className="size-12" />}
      title={review.app.name}
      hint={
        review.liveVersion === null
          ? m.a_new_app_nothing_of_it_is_live()
          : m.a_change_to_the_live_version({ liveVersion: review.liveVersion })
      }
    >
      <div className="flex flex-col gap-3">
        {open ? null : (
          <Alert variant="info">
            {m.this_draft_was({ status: lower(statusLabel(review.status)) })}
          </Alert>
        )}
        {open ? <DraftSource review={review} /> : null}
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
      </div>
      <DraftRights review={review} />
      <DraftStorefront review={review} works={works} />
      <DraftCheckout
        checkout={review.checkout}
        passOnFailure={passOnFailure}
        onChange={open ? setPassOnFailure : undefined}
      />
      {works && review.hasPage ? (
        <section className="flex h-192 flex-col gap-3">
          <Heading level="h2">{m.app_page_preview()}</Heading>
          <Alert variant="info">
            {review.liveVersion === null
              ? m.app_page_preview_hint()
              : m.app_page_preview_change_hint()}
          </Alert>
          <AppPageView key={review.revision} draft={review.id} />
        </section>
      ) : null}
      {works ? <TryDraft key={review.functions.join()} review={review} /> : null}
      <DraftChanges changes={review.changes} />
    </SettingsPage>
  )
}
