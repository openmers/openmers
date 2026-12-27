import { Container, Text } from "@openmers/ui"
import { Link } from "@tanstack/react-router"
import { SettingsSection, SwitchRow } from "../../components/SettingsPage"
import { m } from "../../paraglide/messages.js"
import type { CurrencyPlan } from "./CurrencyAmounts"

/** Where prices come from in the new currency, and the products that have none in it. */
export function CurrencyPrices({
  plan,
  fill,
  onFill,
}: {
  plan: CurrencyPlan
  fill: boolean
  onFill: (fill: boolean) => void
}) {
  const { priceList, missing, to, from, otherLists } = plan
  return (
    <SettingsSection
      title={m.product_prices()}
      hint={
        priceList
          ? m.prices_come_from({ list: priceList.name })
          : m.a_new_main_list_is_made({ currency: to })
      }
    >
      <Container className="flex flex-col gap-3">
        {priceList?.follows ? <Text size="small">{m.list_stops_following()}</Text> : null}
        {missing.count === 0 ? (
          <Text size="small">{m.every_product_has_a_price({ currency: to })}</Text>
        ) : (
          <>
            <Text size="small" weight="plus">
              {m.products_without_a_price_in({ currency: to, count: missing.count })}
            </Text>
            <ul className="flex max-h-60 flex-col gap-1 overflow-y-auto text-sm">
              {missing.items.map((item) => (
                <li key={item.sku} className="flex flex-wrap gap-2">
                  <Link
                    to="/products/$productId"
                    params={{ productId: item.productId }}
                    className="hover:underline"
                  >
                    {item.name}
                  </Link>
                  <span className="text-muted-foreground">{item.sku}</span>
                </li>
              ))}
              {missing.count > missing.items.length ? (
                <li>{m.and_n_more({ count: missing.count - missing.items.length })}</li>
              ) : null}
            </ul>
            <SwitchRow
              label={m.fill_prices_by_rate()}
              hint={m.fill_prices_by_rate_hint()}
              checked={fill}
              onChange={onFill}
            />
          </>
        )}
        {otherLists.length > 0 ? (
          <Text size="small" className="text-muted-foreground">
            {m.lists_buyers_do_not_get({ currency: from, names: otherLists.join(", ") })}
          </Text>
        ) : null}
      </Container>
    </SettingsSection>
  )
}
