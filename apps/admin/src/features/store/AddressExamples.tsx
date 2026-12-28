import { sectionName } from "@openmers/contract/shortAddress"
import { Hint, Text } from "@openmers/ui"
import { useShopLanguages } from "../../lib/languages"
import { useShopUrl } from "../../lib/useShopUrl"
import { m } from "../../paraglide/messages.js"

/** What the addresses of the shop look like with the switch as it stands, saved or not. */
export function AddressExamples({ short }: { short: boolean }) {
  const shop = useShopUrl()
  const [lang = "en"] = useShopLanguages()
  const address = (section: "products" | "collections", slug: string, isShort: boolean) =>
    [shop, ...(isShort ? [] : [sectionName(lang, section)]), slug].join("/")
  const product = m.sample_product_slug()
  const examples = [
    { id: "product", label: m.product_address(), value: address("products", product, short) },
    {
      id: "collection",
      label: m.collection_address(),
      value: address("collections", m.sample_collection_slug(), short),
    },
    {
      id: "redirected",
      label: m.redirected_address(),
      value: address("products", product, !short),
      hint: m.redirected_address_hint(),
    },
  ]
  return (
    <div className="flex flex-col gap-3">
      <Text size="small" className="text-muted-foreground">
        {m.addresses_look_like_this()}
      </Text>
      <dl className="flex flex-col gap-3">
        {examples.map(({ id, label, value, hint }) => (
          <div key={id} className="flex flex-col">
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="text-sm font-medium break-all" dir="ltr">
              {value}
            </dd>
            {hint ? (
              <dd>
                <Hint>{hint}</Hint>
              </dd>
            ) : null}
          </div>
        ))}
      </dl>
    </div>
  )
}
