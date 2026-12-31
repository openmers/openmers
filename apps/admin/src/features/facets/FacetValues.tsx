import { buttonVariants } from "@openmers/ui"
import { ListFilter, Plus } from "@openmers/ui/icons"
import { Link } from "@tanstack/react-router"
import { LinkRow, LinkRows } from "../../components/LinkRows"
import { EmptyCard, SettingsSection } from "../../components/SettingsPage"
import { mainTranslation } from "../../lib/languages"
import { m } from "../../paraglide/messages.js"
import { ChannelsCell } from "../channels/ChannelsCell"
import type { FacetDetail } from "./facetsForm"

/** Values of one facet; a row opens the value. */
export function FacetValues({
  facet,
  languages,
  canWrite,
}: {
  facet: FacetDetail
  languages: string[]
  canWrite: boolean
}) {
  return (
    <SettingsSection
      title={m.values()}
      action={
        canWrite ? (
          <Link
            to="/settings/facets/$facetCode/new-value"
            params={{ facetCode: facet.code }}
            className={buttonVariants({ size: "small", variant: "secondary" })}
          >
            <Plus aria-hidden />
            {m.add_value()}
          </Link>
        ) : null
      }
    >
      {facet.values.length === 0 ? (
        <EmptyCard icon={ListFilter} title={m.no_values_yet()} />
      ) : (
        <LinkRows label={m.values()}>
          {facet.values.map(({ code, translations, channelIds }) => (
            <LinkRow
              key={code}
              link={{
                to: "/settings/facets/$facetCode/values/$code",
                params: { facetCode: facet.code, code },
              }}
              title={mainTranslation(translations, languages)?.name || code}
              hint={code}
              end={<ChannelsCell channelIds={channelIds} isPending={false} isError={false} />}
            />
          ))}
        </LinkRows>
      )}
    </SettingsSection>
  )
}
