import { buttonVariants, Label } from "@openmers/ui"
import { Link } from "@tanstack/react-router"
import { currencyLabel, currencySign } from "../../lib/currencies"
import { m } from "../../paraglide/messages.js"
import type { ChannelDetail } from "./channelForm"

/** The default currency; changing it touches prices and fees, so that has a page of its own. */
export function DefaultCurrencyField({
  channel,
  canChange,
}: {
  channel: ChannelDetail
  canChange: boolean
}) {
  return (
    <div className="flex flex-col gap-1">
      <Label>{m.default_currency()}</Label>
      <div className="flex min-h-8 items-center justify-between gap-3 text-sm">
        <span className="flex items-center gap-2">
          <span aria-hidden className="text-muted-foreground">
            {currencySign(channel.defaultCurrency)}
          </span>
          {currencyLabel(channel.defaultCurrency)}
        </span>
        {canChange ? (
          <Link
            to="/settings/channels/$channelId/currency"
            params={{ channelId: channel.id }}
            aria-label={m.change_default_currency()}
            className={buttonVariants({ size: "small", variant: "secondary" })}
          >
            {m.change()}
          </Link>
        ) : null}
      </div>
    </div>
  )
}
