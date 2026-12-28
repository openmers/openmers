import { Alert, Skeleton, StatusBadge } from "@openmers/ui"
import {
  Building2,
  FileText,
  Globe,
  Image,
  Lock,
  MapPin,
  Settings,
  Store,
} from "@openmers/ui/icons"
import { useQuery } from "@tanstack/react-query"
import type { ReactNode } from "react"
import { LinkRow, LinkRows } from "../../components/LinkRows"
import { SettingsPage, SettingsSection } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { languageName, useShopLanguages } from "../../lib/languages"
import { usePermissions } from "../../lib/permissions"
import { useActiveChannel } from "../../lib/useChannelCurrency"
import { m } from "../../paraglide/messages.js"
import { NotFound } from "../shell/NotFound"
import { StoreAddresses } from "./StoreAddresses"
import { StoreDetailsForm } from "./StoreDetailsForm"
import { StoreLock } from "./StoreLock"
import { isStoreSection, STORE_SECTIONS, type StoreSection } from "./storeSections"

const linkTo = (section: StoreSection) => ({
  to: "/settings/store/$section" as const,
  params: { section },
})

/** Settings → Store details: what the shop says about itself, and whether visitors get in. */
export function StoreSettingsPage({ section }: { section?: string }) {
  const { can } = usePermissions()
  const [main = "en"] = useShopLanguages()
  const query = useQuery(rpc.admin.store.settings.get.queryOptions())
  const lock = useQuery(rpc.admin.store.lock.get.queryOptions())
  const addresses = useQuery(rpc.admin.store.addresses.get.queryOptions())
  // The name, the currency and the language live on the channel.
  const channel = useActiveChannel()

  if (section !== undefined && !isStoreSection(section)) return <NotFound />
  const error = query.error ?? lock.error ?? addresses.error
  if (error) return <Alert variant="error">{toApiError(error).message}</Alert>
  if (!query.data || !lock.data || !addresses.data) return <Skeleton className="h-96 w-full" />
  const settings = query.data
  const name = channel?.statementName ?? channel?.code

  if (section === "addresses") return <StoreAddresses saved={addresses.data} />
  if (section === "access") return <StoreLock saved={lock.data} />
  if (section) return <StoreDetailsForm key={section} section={section} settings={settings} />

  return (
    <SettingsPage title={name ?? m.store_details()}>
      <Section title={m.contact_details()}>
        <LinkRow
          link={linkTo("contact")}
          icon={Store}
          title={STORE_SECTIONS.contact}
          hint={`${settings.contactEmail || m.no_e_mail()} · ${settings.phone || m.no_phone_number()}`}
        />
        <LinkRow
          link={linkTo("address")}
          icon={MapPin}
          title={STORE_SECTIONS.address}
          hint={settings.address.split("\n").join(", ") || m.not_set()}
        />
        <LinkRow
          link={linkTo("company")}
          icon={Building2}
          title={STORE_SECTIONS.company}
          hint={[settings.legalName, settings.taxId].filter(Boolean).join(" · ") || m.not_set()}
        />
      </Section>
      <Section title={m.brand()}>
        {can("media:read") ? (
          <LinkRow
            link={linkTo("logo")}
            icon={Image}
            title={STORE_SECTIONS.logo}
            hint={settings.logoMediaId ? m.shown_at_the_top_of_the_storefront() : m.no_logo()}
            end={
              settings.logoUrl ? (
                <img src={settings.logoUrl} alt="" className="h-8 max-w-24 object-contain" />
              ) : null
            }
          />
        ) : null}
        <LinkRow
          link={linkTo("description")}
          icon={FileText}
          title={STORE_SECTIONS.description}
          hint={settings.description[main] || m.not_set()}
        />
      </Section>
      <Section title={m.store_defaults()}>
        {channel ? (
          <LinkRow
            link={{ to: "/settings/channels/$channelId", params: { channelId: channel.id } }}
            icon={Settings}
            title={m.name_currency_and_language()}
            hint={[name, channel.defaultCurrency, languageName(channel.defaultLang)].join(" · ")}
          />
        ) : null}
        <LinkRow
          link={linkTo("addresses")}
          icon={Globe}
          title={STORE_SECTIONS.addresses}
          hint={addresses.data.short ? m.short_addresses() : m.addresses_with_their_section()}
        />
      </Section>
      <Section title={m.store_access()}>
        <LinkRow
          link={linkTo("access")}
          icon={Lock}
          title={STORE_SECTIONS.access}
          hint={m.store_access_hint()}
          end={
            <StatusBadge color={lock.data.closed ? "orange" : "green"}>
              {lock.data.closed ? m.closed_to_visitors() : m.open_to_visitors()}
            </StatusBadge>
          }
        />
      </Section>
    </SettingsPage>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <SettingsSection title={title}>
      <LinkRows label={title}>{children}</LinkRows>
    </SettingsSection>
  )
}
