import {
  Container,
  Hint,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@openmers/ui"
import type { ReactNode } from "react"
import { MoneyField } from "../../components/ScaledInput"
import { formatMoney } from "../../lib/format"
import { m } from "../../paraglide/messages.js"
import { CompanyPriceListSelect } from "./CompanyPriceListSelect"
import {
  type CompanyFormValues,
  type CompanyStatus,
  type CreditLimit,
  companyStatuses,
  companyStatusLabel,
  type FieldErrors,
} from "./companiesForm"

type UpdateField = <K extends keyof CompanyFormValues>(key: K, value: CompanyFormValues[K]) => void

/** Editable company record fields (name, tax, payment terms, price list, status). */
export function CompanyFields({
  values,
  errors,
  canSave,
  currency,
  owed,
  update,
}: {
  values: CompanyFormValues
  errors: FieldErrors
  canSave: boolean
  /** Currency of the credit limit. */
  currency: string | null | undefined
  owed: CreditLimit[]
  update: UpdateField
}) {
  return (
    <Container className="grid max-w-3xl grid-cols-2 gap-4">
      <div className="col-span-2 flex flex-col gap-1">
        <Label htmlFor="company-name">{m.name()}</Label>
        <Input
          id="company-name"
          maxLength={200}
          value={values.name}
          disabled={!canSave}
          aria-describedby={errors.name ? "company-name-error" : undefined}
          onChange={(event) => update("name", event.currentTarget.value)}
        />
        {errors.name ? <FieldError id="company-name-error">{errors.name}</FieldError> : null}
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="company-tax-id">{m.tax_id()}</Label>
        <Input
          id="company-tax-id"
          maxLength={32}
          value={values.taxId}
          disabled={!canSave}
          aria-describedby={errors.taxId ? "company-tax-id-error" : undefined}
          onChange={(event) => update("taxId", event.currentTarget.value)}
        />
        {errors.taxId ? <FieldError id="company-tax-id-error">{errors.taxId}</FieldError> : null}
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="company-tax-type">{m.tax_id_type()}</Label>
        <Input
          id="company-tax-type"
          maxLength={16}
          value={values.taxIdType}
          disabled={!canSave}
          placeholder={m.e_g_vkn()}
          aria-describedby={errors.taxIdType ? "company-tax-id-type-error" : undefined}
          onChange={(event) => update("taxIdType", event.currentTarget.value)}
        />
        {errors.taxIdType ? (
          <FieldError id="company-tax-id-type-error">{errors.taxIdType}</FieldError>
        ) : null}
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="company-payment-terms">{m.payment_terms_days()}</Label>
        <Input
          id="company-payment-terms"
          type="number"
          min={0}
          max={3650}
          value={values.paymentTermsDays}
          disabled={!canSave}
          aria-describedby={errors.paymentTermsDays ? "company-payment-terms-error" : undefined}
          onChange={(event) => update("paymentTermsDays", event.currentTarget.value)}
        />
        {errors.paymentTermsDays ? (
          <FieldError id="company-payment-terms-error">{errors.paymentTermsDays}</FieldError>
        ) : null}
      </div>
      <div className="flex flex-col gap-1">
        <MoneyField
          id="company-credit-limit"
          label={m.credit_limit()}
          currency={currency}
          value={values.creditLimit}
          disabled={!canSave || currency === undefined}
          onChange={(value) => update("creditLimit", value)}
        />
        {errors.creditLimit ? <FieldError>{errors.creditLimit}</FieldError> : null}
        <Hint>
          {m.the_most_it_may_owe_on_orders_paid({
            detail:
              owed.length > 0
                ? m.owes_now({
                    owed: owed.map((debt) => formatMoney(debt.amount, debt.currency)).join(", "),
                  })
                : "",
          })}
        </Hint>
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="company-price-list">{m.price_list()}</Label>
        <CompanyPriceListSelect
          id="company-price-list"
          value={values.priceListId}
          disabled={!canSave}
          onValueChange={(value) => update("priceListId", value)}
        />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="company-status">{m.status()}</Label>
        <Select
          value={values.status}
          disabled={!canSave}
          onValueChange={(value) => update("status", value as CompanyStatus)}
        >
          <SelectTrigger id="company-status" aria-label={m.status()}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {companyStatuses.map((status) => (
              <SelectItem key={status} value={status}>
                {companyStatusLabel[status]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </Container>
  )
}

export function FieldError({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <span id={id} role="alert" className="text-xs text-destructive">
      {children}
    </span>
  )
}
