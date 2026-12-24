import { useStore } from "@nanostores/react"
import { buttonVariants, Text } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { rpc } from "../../lib/api"
import { $channel } from "../../lib/channel"
import { languageName } from "../../lib/languages"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"

/** The shop's name, currency and language with the way to change them; they live on the channel. */
export function StoreIdentity() {
  const { can } = usePermissions()
  const code = useStore($channel)
  const channels = useQuery({
    ...rpc.admin.channels.list.queryOptions(),
    enabled: can("channels:read"),
  })
  const channel = channels.data?.find((item) => (code ? item.code === code : item.isDefault))
  if (!channel) return null
  return (
    <div className="flex max-w-lg items-center justify-between gap-3">
      <div className="min-w-0">
        <Text size="small" weight="plus">
          {channel.statementName ?? channel.code}
        </Text>
        <Text size="small" className="text-muted-foreground">
          {channel.defaultCurrency} · {languageName(channel.defaultLang)}
        </Text>
      </div>
      <Link
        to="/settings/channels/$channelId"
        params={{ channelId: channel.id }}
        className={buttonVariants({ size: "small", variant: "secondary" })}
      >
        {m.edit_name_currency_and_language()}
      </Link>
    </div>
  )
}
