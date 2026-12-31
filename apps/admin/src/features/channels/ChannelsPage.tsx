import { Alert, Badge, Heading, SkeletonCard, Text } from "@openmers/ui"
import { Store } from "@openmers/ui/icons"
import { useQuery } from "@tanstack/react-query"
import { LinkRow, LinkRows } from "../../components/LinkRows"
import { EmptyCard } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { languageName } from "../../lib/languages"
import { m } from "../../paraglide/messages.js"
import { PageContainer } from "../shell/PageContainer"

/** Every channel; a store has few, so no pagination. */
export function ChannelsPage() {
  const query = useQuery(rpc.admin.channels.list.queryOptions())
  return (
    <PageContainer>
      <Heading level="h1">{m.channels()}</Heading>
      {query.error ? (
        <Alert variant="error">{toApiError(query.error).message}</Alert>
      ) : !query.data ? (
        <SkeletonCard className="h-24" />
      ) : query.data.length === 0 ? (
        <EmptyCard icon={Store} title={m.no_channels_yet()} />
      ) : (
        <LinkRows>
          {query.data.map(
            ({ id, statementName, code, defaultCurrency, defaultLang, isDefault }) => (
              <LinkRow
                key={id}
                link={{ to: "/settings/channels/$channelId", params: { channelId: id } }}
                title={statementName ?? code}
                hint={[code, defaultCurrency, languageName(defaultLang)].join(" · ")}
                end={isDefault ? <Badge>{m.default()}</Badge> : null}
              />
            ),
          )}
        </LinkRows>
      )}
    </PageContainer>
  )
}
