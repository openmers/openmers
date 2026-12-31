import { Alert, buttonVariants, Container, SkeletonCard } from "@openmers/ui"
import { Megaphone, Plus } from "@openmers/ui/icons"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { EmptyCard, SettingsPage, SettingsSection } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { useReportRange } from "../dashboard/useReportRange"
import { FiguresTable } from "./FiguresTable"

/** Promotions → Marketing campaigns: what each campaign brought, and where buyers came from. */
export function MarketingPage() {
  const canWrite = usePermissions().can("promotions:write")
  const { range, selector } = useReportRange("last30")
  const query = useQuery({
    ...rpc.admin.marketing.report.queryOptions({ input: range }),
    placeholderData: keepPreviousData,
  })
  const report = query.data
  const create = canWrite ? (
    <Link to="/marketing/new" className={buttonVariants({ size: "small", variant: "secondary" })}>
      <Plus aria-hidden />
      {m.new_marketing_campaign()}
    </Link>
  ) : null
  return (
    <SettingsPage
      title={m.marketing_campaigns()}
      hint={m.marketing_campaigns_hint()}
      action={report?.campaigns.length ? create : null}
    >
      {selector}
      {query.error ? (
        <Alert variant="error">{toApiError(query.error).message}</Alert>
      ) : !report ? (
        <SkeletonCard className="h-48" />
      ) : (
        <>
          {report.campaigns.length === 0 ? (
            <EmptyCard
              icon={Megaphone}
              title={m.no_marketing_campaigns_yet()}
              description={m.no_marketing_campaigns_hint()}
            >
              {create}
            </EmptyCard>
          ) : (
            <Container>
              <FiguresTable
                label={m.campaign()}
                rows={report.campaigns.map(({ publicId, name, code, figures }) => ({
                  id: publicId,
                  hint: code,
                  figures,
                  name: (
                    <Link
                      to="/marketing/$campaignId"
                      params={{ campaignId: publicId }}
                      className="font-medium hover:underline"
                    >
                      {name}
                    </Link>
                  ),
                }))}
              />
            </Container>
          )}
          {report.unassigned.length > 0 ? (
            <SettingsSection title={m.untracked_campaigns()} hint={m.untracked_campaigns_hint()}>
              <Container>
                <FiguresTable
                  label={m.campaign()}
                  rows={report.unassigned.map(({ code, ...figures }) => ({
                    id: code,
                    figures,
                    name: canWrite ? (
                      <Link to="/marketing/new" search={{ code }} className="hover:underline">
                        {code}
                      </Link>
                    ) : (
                      code
                    ),
                  }))}
                />
              </Container>
            </SettingsSection>
          ) : null}
          {report.sources.length > 0 ? (
            <SettingsSection title={m.where_buyers_came_from()} hint={m.where_buyers_hint()}>
              <Container>
                <FiguresTable
                  label={m.came_from()}
                  rows={report.sources.map(({ source, ...figures }) => ({
                    id: source ?? "null",
                    name: source === null ? m.not_seen_coming() : source || m.direct(),
                    figures,
                  }))}
                />
              </Container>
            </SettingsSection>
          ) : null}
        </>
      )}
    </SettingsPage>
  )
}
