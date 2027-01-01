import {
  Alert,
  buttonVariants,
  cn,
  Hint,
  SelectChip,
  SelectItem,
  Switch,
  SwitchChip,
} from "@openmers/ui"
import { History } from "@openmers/ui/icons"
import { Link } from "@tanstack/react-router"
import { type ReactNode, useState } from "react"
import { usePermissions } from "../../../lib/permissions"
import { m } from "../../../paraglide/messages.js"
import { CustomFieldsEditor } from "../../customFields/CustomFieldsEditor"
import { FacetValuesField } from "../FacetValuesField"
import { useFacetValueOptions } from "../facetValueOptions"
import type { ProductDetail } from "../productFormState"
import { QuantityPricesCard } from "../QuantityPricesCard"
import type { useVariantCells } from "../useVariantCells"
import type { TaxCategory, VariantDetail } from "../variantFormState"
import { PriceChips } from "./PriceChips"
import { Chips, Section } from "./Section"
import { SetContents } from "./SetContents"
import { UnitFactor } from "./UnitFactor"
import { isNew, type VariantDrafts } from "./useVariantDrafts"
import { ValueChip } from "./ValueChip"
import { VariantDelivery } from "./VariantDelivery"
import { VariantHead } from "./VariantHead"
import type { VariantTool } from "./VariantMenu"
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
  head,
  locked = false,
  alone = false,
}: {
  product: Pick<ProductDetail, "publicId" | "options" | "productType" | "googleCategory">
  variant: VariantDetail
  cells: ReturnType<typeof useVariantCells>
  drafts: VariantDrafts
  /** Its picture. */
  url: string | null
  taxCategories: TaxCategory[]
  disabled: boolean
  /** In place of the variant's own head: how a new one is told apart. */
  head?: ReactNode
  /** Nothing below the head can be filled in yet. */
  locked?: boolean
  /** Nothing stands above it. */
  alone?: boolean
}) {
  const [tool, setTool] = useState<VariantTool | null>(null)
  const closeTool = () => setTool(null)
  const fresh = isNew(variant.publicId)
  const { can } = usePermissions()
  const facets = useFacetValueOptions()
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
  const giftCard = values.fulfillmentType === "gift_card"
  return (
    <div className="flex min-w-0 flex-col **:data-[slot=card]:rounded-none **:data-[slot=card]:bg-transparent **:data-[slot=card]:p-0 **:data-[slot=card]:shadow-none">
      {head ?? (
        <VariantHead
          product={product}
          variant={variant}
          url={url}
          disabled={disabled}
          onTool={setTool}
        />
      )}
      {tool === "set" ? <SetContents variant={variant} onClose={closeTool} /> : null}
      {tool === "factor" ? <UnitFactor variantId={variant.publicId} onClose={closeTool} /> : null}
      {errors.form ? (
        <Alert variant="error" data-error="" className="mb-4">
          {errors.form}
        </Alert>
      ) : null}
      {!head && product.options.length > 0 ? (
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

      <div
        inert={locked}
        className={cn(
          "flex flex-col transition-opacity duration-200",
          locked && "opacity-50",
          alone && "*:first:border-t-0 *:first:pt-0",
        )}
      >
        <Section title={m.price()}>
          <VariantPrice variant={variant} cells={cells} />
          <PriceChips
            values={values}
            errors={errors}
            taxCategories={taxCategories}
            disabled={disabled}
            change={change}
          />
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
            {can("stock:read") && variant.trackInventory && !fresh ? (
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
          {fresh ? null : (
            <QuantityPricesCard key={variant.publicId} variantId={variant.publicId} />
          )}
        </div>
        {/* Without options the filters of the product say it all. */}
        {(product.options.length > 0 && facets.groups.length > 0) || facetValues.length > 0 ? (
          <div className="border-divider border-t py-5">
            <FacetValuesField
              groups={facets.groups}
              value={facetValues}
              disabled={disabled}
              hint={m.filters_of_this_variant()}
              onChange={(next) => drafts.change(variant, { facetValues: next })}
            />
          </div>
        ) : null}
        <CustomFieldsEditor
          entity="variant"
          product={product}
          value={customFields}
          disabled={disabled}
          onChange={(next) => drafts.change(variant, { customFields: next })}
        />
      </div>
    </div>
  )
}
