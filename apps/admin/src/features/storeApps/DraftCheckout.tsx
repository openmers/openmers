import {
  Container,
  Heading,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Text,
} from "@openmers/ui"
import { m } from "../../paraglide/messages.js"
import type { DraftReview } from "./types"

const PLACES = {
  contact: m.below_the_e_mail_address(),
  address: m.at_the_end_of_the_address(),
  payment: m.below_the_payment_methods(),
}

const CHOICES = { stop: m.stop_the_order(), pass: m.let_the_order_through() }

/** What the app adds to the checkout, and what happens to orders when its rule gives no answer. */
export function DraftCheckout(props: {
  checkout: DraftReview["checkout"]
  passOnFailure: boolean
  /** Left out once the draft is closed. */
  onChange?: (passOnFailure: boolean) => void
}) {
  const { checkout, passOnFailure, onChange } = props
  if (!checkout) return null
  return (
    <Container className="flex flex-col gap-3">
      <Heading level="h2">{m.at_the_checkout()}</Heading>
      {checkout.fields.length > 0 ? (
        <Text size="small">
          {m.buyers_are_asked_for({
            fields: checkout.fields
              .map(({ label, required, place }) => {
                const name = required ? m.required_2({ label }) : label
                return `${name}: ${PLACES[place]}`
              })
              .join(" · "),
          })}
        </Text>
      ) : null}
      {checkout.rule ? (
        <>
          <Text size="small">{m.it_checks_every_order_before_it_is_placed()}</Text>
          {onChange ? (
            <div className="flex flex-col gap-1">
              <Label htmlFor="rule-failure">{m.if_the_check_does_not_answer_within_a()}</Label>
              <Select
                value={passOnFailure ? "pass" : "stop"}
                onValueChange={(value) => onChange(value === "pass")}
              >
                <SelectTrigger id="rule-failure" className="w-64">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="stop">{CHOICES.stop}</SelectItem>
                  <SelectItem value="pass">{CHOICES.pass}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          ) : null}
        </>
      ) : null}
    </Container>
  )
}
