import {
  Alert,
  buttonVariants,
  cn,
  Hint,
  QuickField,
  SelectChip,
  SelectItem,
  Switch,
  SwitchChip,
} from "@openmers/ui"
import { History } from "@openmers/ui/icons"
import { Link } from "@tanstack/react-router"
import { MoneyField } from "../../../components/ScaledInput"
import { usePermissions } from "../../../lib/permissions"
import { useChannelCurrency } from "../../../lib/useChannelCurrency"
import { m } from "../../../paraglide/messages.js"
import { CustomFieldsEditor } from "../../customFields/CustomFieldsEditor"
import { currencySymbol, toMajorUnits } from "../../prices/money"
import { FacetValuesField } from "../FacetValuesField"
import { useFacetValueOptions } from "../facetValueOptions"
import type { ProductDetail } from "../productFormState"
import { QuantityPricesCard } from "../QuantityPricesCard"
import type { useVariantCells } from "../useVariantCells"
import { MeasureFields, UNIT_NAMES } from "../VariantGoodsFields"
import type { TaxCategory, VariantDetail } from "../variantFormState"
import { Chips, Section } from "./Section"
import type { VariantDrafts } from "./useVariantDrafts"
import { ValueChip } from "./ValueChip"
import { VariantDelivery } from "./VariantDelivery"
import { VariantHead } from "./VariantHead"
import { VariantPrice } from "./VariantPrice"
import { VariantStock } from "./VariantStock"

/** Everything about one variant; the page's Save button writes what is changed here. */
export function VariantPanel({
  product,
  variant,
  cells,
  drafts,
  url,
  taxCategories,
  disabled,
}: {
  product: ProductDetail
  variant: VariantDetail
  cells: ReturnType<typeof useVariantCells>
  drafts: VariantDrafts
  /** Its picture. */
  url: string | null
  taxCategories: TaxCategory[]
  disabled: boolean
}) {
  const { can } = usePermissions()
  const facets = useFacetValueOptions()
  const channelCurrency = useChannelCurrency()
  const { values, facetValues, customFields } = drafts.draft(variant)
  const errors = drafts.errors(variant)
  const change = (patch: Partial<typeof values>) =>
    drafts.change(variant, { values: { ...values, ...patch } })
  const chip = (
    name: "sku" | "barcode" | "leadTimeDays" | "minOrderQty" | "orderMultiple" | "backorderFloor",
    label: string,
    more: { number?: boolean; max?: number } = {},
  ) => (
    <ValueChip
      id={`variant-${name}`}
      label={label}
      value={values[name]}
      error={errors[name]}
      disabled={disabled}
      onChange={(value) => change({ [name]: value })}
      {...more}
    />
  )
  const costCurrency = values.costCurrency || channelCurrency
  const foreignCost =
    !values.costTouched && values.costCurrency !== "" && values.costCurrency !== channelCurrency
  const { measure } = values
  const giftCard = values.fulfillmentType === "gift_card"
  return (
    <div className="flex min-w-0 flex-col **:data-[slot=card]:rounded-none **:data-[slot=card]:bg-transparent **:data-[slot=card]:p-0 **:data-[slot=card]:shadow-none">
      <VariantHead product={product} variant={variant} url={url} disabled={disabled} />
      {errors.form ? (
        <Alert variant="error" data-error="" className="mb-4">
          {errors.form}
        </Alert>
      ) : null}
      {product.options.length > 0 ? (
        <div className="pb-4">
          <Chips>
            {product.options.map((option) => (
              <SelectChip
                key={option.code}
                label={option.name}
                value={values.optionValues[option.code] ?? ""}
                disabled={disabled}
                onValueChange={(value) =>
                  change({ optionValues: { ...values.optionValues, [option.code]: value } })
                }
              >
                {option.values.map((value) => (
                  <SelectItem key={value.code} value={value.code}>
                    {value.name}
                  </SelectItem>
                ))}
              </SelectChip>
            ))}
          </Chips>
        </div>
      ) : null}

      <Section title={m.price()}>
        <VariantPrice variant={variant} cells={cells} />
        <Chips>
          <QuickField
            label={m.cost_per_item()}
            value={
              values.cost && costCurrency && /^\d+$/.test(values.cost)
                ? `${currencySymbol(costCurrency)}${toMajorUnits(Number(values.cost), costCurrency)}`
                : values.cost
            }
            invalid={Boolean(errors.cost)}
            disabled={disabled}
          >
            <MoneyField
              id="variant-cost"
              label={m.cost_per_item()}
              currency={foreignCost ? values.costCurrency : channelCurrency}
              value={values.cost}
              disabled={foreignCost}
              onChange={(cost) => change({ cost, costTouched: true })}
            />
            <Hint variant={errors.cost ? "error" : undefined}>
              {errors.cost ??
                (foreignCost
                  ? m.entered_in_another_channel_change_it_there()
                  : m.shoppers_do_not_see_this())}
            </Hint>
          </QuickField>
          <QuickField
            label={m.unit_price()}
            value={
              measure.quantity
                ? `${measure.quantity} ${UNIT_NAMES[measure.unit] ?? measure.unit}`
                : ""
            }
            invalid={Boolean(errors.measure)}
            disabled={disabled}
          >
            <MeasureFields values={values} error={errors.measure} change={change} />
          </QuickField>
          <SelectChip
            label={m.tax_category()}
            value={values.taxCategoryCode}
            invalid={Boolean(errors.taxCategoryCode)}
            disabled={disabled}
            onValueChange={(taxCategoryCode) => change({ taxCategoryCode })}
          >
            {taxCategories.map((category) => (
              <SelectItem key={category.code} value={category.code}>
                {category.name}
              </SelectItem>
            ))}
          </SelectChip>
        </Chips>
      </Section>

      <Section
        title={m.stock()}
        action={
          <Switch
            aria-label={m.track_inventory()}
            title={m.track_inventory()}
            checked={values.trackInventory && !giftCard}
            disabled={disabled || giftCard}
            onCheckedChange={(trackInventory) => change({ trackInventory })}
          />
        }
      >
        {values.trackInventory && !giftCard ? (
          <VariantStock variant={variant} cells={cells} />
        ) : (
          <Hint>{m.stock_not_counted()}</Hint>
        )}
        <Chips>
          {can("stock:read") && variant.trackInventory ? (
            <Link
              to="/settings/stock/$variantPublicId"
              params={{ variantPublicId: variant.publicId }}
              className={cn(
                buttonVariants({ size: "small", variant: "secondary" }),
                "rounded-full",
              )}
            >
              <History aria-hidden />
              {m.stock_history()}
            </Link>
          ) : null}
          {chip("sku", m.sku())}
          {chip("barcode", m.barcode())}
          <SwitchChip
            checked={values.allowBackorder}
            disabled={disabled}
            onCheckedChange={(allowBackorder) => change({ allowBackorder })}
          >
            {m.allow_backorder()}
          </SwitchChip>
          {values.allowBackorder ? (
            <>
              {chip("backorderFloor", m.backorder_floor(), { number: true, max: 0 })}
              {chip("leadTimeDays", m.lead_time_days(), { number: true })}
            </>
          ) : null}
          {chip("minOrderQty", m.min_order_qty(), { number: true })}
          {chip("orderMultiple", m.order_multiple(), { number: true })}
        </Chips>
      </Section>

      <VariantDelivery
        variant={variant}
        values={values}
        errors={errors}
        disabled={disabled}
        change={change}
      />
      <div className="border-divider border-t py-5 empty:hidden">
        <QuantityPricesCard key={variant.publicId} variantId={variant.publicId} />
      </div>
      {facets.groups.length > 0 || facetValues.length > 0 ? (
        <div className="border-divider border-t py-5">
          <FacetValuesField
            groups={facets.groups}
            value={facetValues}
            disabled={disabled}
            onChange={(next) => drafts.change(variant, { facetValues: next })}
          />
        </div>
      ) : null}
      <CustomFieldsEditor
        entity="variant"
        value={customFields}
        disabled={disabled}
        onChange={(next) => drafts.change(variant, { customFields: next })}
      />
    </div>
  )
}
