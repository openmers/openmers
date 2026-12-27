import {
  Button,
  Container,
  Heading,
  Hint,
  RadioGroup,
  RadioGroupChoiceBox,
  toast,
} from "@openmers/ui"
import { Copy } from "@openmers/ui/icons"
import { useShopUrl } from "../../lib/useShopUrl"
import { m } from "../../paraglide/messages.js"
import { PromotionTextField, type TextField } from "./PromotionTextField"
import { randomCode } from "./promotionCode"
import type { FieldErrors, PromotionFormValues, PromotionMethod } from "./promotionsForm"

const METHODS: { value: PromotionMethod; label: string; description: string }[] = [
  { value: "code", label: m.one_code(), description: m.buyers_enter_it_in_the_cart() },
  { value: "codes", label: m.one_time_codes(), description: m.a_code_for_each_buyer_works_once() },
  { value: "automatic", label: m.automatic(), description: m.comes_off_by_itself_without_a_code() },
]

/** One-time codes are for good, and come from their own card once the promotion exists. */
function offered(mode: "create" | "edit", method: PromotionMethod) {
  if (mode === "create") return METHODS
  return METHODS.filter(({ value }) => (value === "codes") === (method === "codes"))
}

/** How buyers get the discount, with the code and the name that go with it. */
export function PromotionMethodCard({
  mode,
  savedCode,
  values,
  errors,
  disabled,
  onChange,
}: {
  mode: "create" | "edit"
  /** The code buyers can use already, for a link to share. */
  savedCode?: string | null
  values: PromotionFormValues
  errors: FieldErrors
  disabled: boolean
  onChange: (values: PromotionFormValues) => void
}) {
  const { method } = values
  const link = `${useShopUrl()}/discount/${encodeURIComponent(savedCode ?? "")}`
  const name: TextField = {
    name: "name",
    label: m.name(),
    maxLength: 200,
    hint:
      method === "automatic" ? m.buyers_see_this_in_the_cart_and_at() : m.only_your_team_sees_it(),
  }
  const code: TextField = {
    name: "couponCode",
    label: m.coupon_code(),
    maxLength: 64,
    hint: method === "codes" ? m.a_code_for_everybody_as_well_can_stay() : undefined,
  }
  const fields = { values, errors, onChange }

  return (
    <Container>
      <fieldset className="flex flex-col gap-4" disabled={disabled}>
        <Heading level="h2">{m.how_buyers_get_it()}</Heading>
        <RadioGroup
          aria-label={m.how_buyers_get_it()}
          className="sm:grid-cols-3"
          value={method}
          disabled={disabled}
          onValueChange={(next) => onChange({ ...values, method: next as PromotionMethod })}
        >
          {offered(mode, method).map((option) => (
            <RadioGroupChoiceBox key={option.value} {...option} />
          ))}
        </RadioGroup>
        {method === "codes" && mode === "create" ? (
          <Hint>{m.you_create_the_codes_after_saving()}</Hint>
        ) : null}
        {method === "automatic" ? null : (
          <div className="flex flex-col gap-2">
            <PromotionTextField {...fields} field={code} />
            <div className="flex flex-wrap gap-2">
              {disabled ? null : (
                <Button
                  type="button"
                  size="small"
                  variant="secondary"
                  onClick={() => onChange({ ...values, couponCode: randomCode() })}
                >
                  {m.generate_a_random_code()}
                </Button>
              )}
              {savedCode ? (
                <Button
                  type="button"
                  size="small"
                  variant="secondary"
                  onClick={async () => {
                    await navigator.clipboard.writeText(link)
                    toast.success(m.link_copied())
                  }}
                >
                  <Copy />
                  {m.copy_link()}
                </Button>
              ) : null}
            </div>
            {savedCode ? <Hint>{m.the_link_opens_the_shop_with_the_code()}</Hint> : null}
          </div>
        )}
        <PromotionTextField {...fields} field={name} />
      </fieldset>
    </Container>
  )
}
