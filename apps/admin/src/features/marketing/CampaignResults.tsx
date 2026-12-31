import { Alert, Container, SkeletonCard, Text } from "@openmers/ui"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { SettingsSection } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import { useReportRange } from "../dashboard/useReportRange"
import { PageContainer } from "../shell/PageContainer"
import { FiguresTable } from "./FiguresTable"

/** What one campaign brought in the chosen days, place by place. */
export function CampaignResults({ publicId }: { publicId: string }) {
  const { range, selector } = useReportRange("last30")
  const query = useQuery({
    ...rpc.admin.marketing.report.queryOptions({ input: range }),
    placeholderData: keepPreviousData,
  })
  const found = query.data?.campaigns.find((item) => item.publicId === publicId)
  return (
    <PageContainer className="mt-8">
      <SettingsSection title={m.results()} hint={m.where_buyers_hint()} action={selector}>
        {query.error ? (
          <Alert variant="error">{toApiError(query.error).message}</Alert>
        ) : !query.data ? (
          <SkeletonCard className="h-32" />
        ) : (
          <Container>
            {found && found.sources.length > 0 ? (
              <FiguresTable
                label={m.shared_on()}
                rows={[
                  ...found.sources.map(({ source, ...figures }) => ({
                    id: source,
                    name: source || m.direct(),
                    figures,
                  })),
                  { id: "\u0000all", name: m.all_together(), figures: found.figures },
                ]}
              />
            ) : (
              <Text size="small" className="text-muted-foreground">
                {m.no_visitors_in_this_period()}
              </Text>
            )}
          </Container>
        )}
      </SettingsSection>
    </PageContainer>
  )
}
