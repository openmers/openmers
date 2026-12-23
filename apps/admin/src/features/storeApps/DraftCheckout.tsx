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
import type { DraftReview } from "./types"

const CHOICES = { stop: "Stop the order", pass: "Let the order through" }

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
      <Heading level="h2">At the checkout</Heading>
      {checkout.fields.length > 0 ? (
        <Text size="small">
          Buyers are asked for:{" "}
          {checkout.fields
            .map(({ label, required }) => (required ? `${label} (required)` : label))
            .join(", ")}
        </Text>
      ) : null}
      {checkout.rule ? (
        <>
          <Text size="small">
            It checks every order before it is placed and can refuse it. It sees the buyer's e-mail
            and addresses.
          </Text>
          {onChange ? (
            <div className="flex flex-col gap-1">
              <Label htmlFor="rule-failure">If the check does not answer within a second</Label>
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
