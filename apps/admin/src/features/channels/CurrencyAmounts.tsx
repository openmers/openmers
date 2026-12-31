import type { ContractClient, contract } from "@openmers/contract"
import {
  Badge,
  Container,
  Money,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  Text,
} from "@openmers/ui"
import { SettingsSection } from "../../components/SettingsPage"
import { m } from "../../paraglide/messages.js"

export type CurrencyPlan = Awaited<
  ReturnType<ContractClient<typeof contract>["admin"]["channels"]["previewCurrency"]>
>
type Item = CurrencyPlan["items"][number]

const KINDS: Record<Item["kind"], () => string> = {
  shipping: m.shipping_method,
  payment: m.payment_method,
  promotion: m.promotion,
  offer: m.offers_title,
  deliveryRule: m.delivery_rules,
  returns: m.return_shipping_fee,
  collection: m.collection,
  minOrder: m.smallest_order,
}

function Amounts({ amounts, currency }: { amounts: number[] | null; currency: string }) {
  if (!amounts) return "—"
  return (
    <span className="flex flex-col">
      {amounts.map((amount, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: amounts have no name, and their order is fixed
        <Money key={index} amount={amount} currency={currency} />
      ))}
    </span>
  )
}

/** Every fee, discount and limit that changes with the currency, before and after. */
export function CurrencyAmounts({ plan }: { plan: CurrencyPlan }) {
  return (
    <SettingsSection title={m.amounts_that_change()}>
      <Container>
        {plan.items.length === 0 ? (
          <Text size="small" className="text-muted-foreground">
            {m.no_amounts_change()}
          </Text>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHeaderCell>{m.where_it_is_used()}</TableHeaderCell>
                <TableHeaderCell>{m.now_in_currency({ currency: plan.from })}</TableHeaderCell>
                <TableHeaderCell>{m.after_in_currency({ currency: plan.to })}</TableHeaderCell>
              </TableRow>
            </TableHeader>
            <TableBody>
              {plan.items.map((item) => (
                <TableRow key={`${item.kind}:${item.id}`}>
                  <TableCell>
                    <span className="flex flex-col items-start gap-1">
                      {item.name || KINDS[item.kind]()}
                      {item.name ? (
                        <Text size="xsmall" className="text-muted-foreground">
                          {KINDS[item.kind]()}
                        </Text>
                      ) : null}
                      {item.typed ? <Badge>{m.you_typed_it_in()}</Badge> : null}
                      {item.shared ? <Badge>{m.used_by_another_channel()}</Badge> : null}
                    </span>
                  </TableCell>
                  <TableCell>
                    <Amounts amounts={item.before} currency={plan.from} />
                  </TableCell>
                  <TableCell>
                    <Amounts amounts={item.after} currency={plan.to} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Container>
    </SettingsSection>
  )
}
