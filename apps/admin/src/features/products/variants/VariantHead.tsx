import { m } from "../../../paraglide/messages.js"
import type { ProductDetail } from "../productFormState"
import type { VariantDetail } from "../variantFormState"
import { Picture } from "./Picture"
import { VariantMenu, type VariantTool } from "./VariantMenu"

/** What a set is made of, in a line. */
export const contentsOf = ({ components }: VariantDetail) =>
  m.set({ components: components.map((c) => `${c.quantity} × ${c.sku}`).join(", ") })

/** Which variant is open: its picture, its option values and its code. */
export function VariantHead({
  product,
  variant,
  url,
  disabled,
  onTool,
}: {
  product: Pick<ProductDetail, "publicId" | "options">
  variant: VariantDetail
  url: string | null
  disabled: boolean
  onTool: (tool: VariantTool) => void
}) {
  const names = product.options.flatMap((option) => {
    const code = variant.optionValues.find((entry) => entry.option === option.code)?.value
    return code ? [option.values.find((value) => value.code === code)?.name ?? code] : []
  })

  return (
    <div className="flex items-center gap-3 pb-4">
      <Picture url={url} size="large" />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <h3 className="flex flex-wrap items-center divide-x divide-border font-medium text-sm">
          {(names.length > 0 ? names : [variant.sku]).map((name) => (
            <span key={name} className="px-2 leading-4 first:ps-0">
              {name}
            </span>
          ))}
        </h3>
        {names.length > 0 ? (
          <span className="truncate text-muted-foreground text-sm">{variant.sku}</span>
        ) : null}
        {variant.components?.length ? (
          <span className="text-muted-foreground text-sm">{contentsOf(variant)}</span>
        ) : null}
      </div>
      {disabled ? null : (
        <VariantMenu productId={product.publicId} variant={variant} onTool={onTool} />
      )}
    </div>
  )
}
