import { Button, IconButton, Skeleton } from "@openmers/ui"
import { Trash2, Undo2 } from "@openmers/ui/icons"
import { m } from "../../../paraglide/messages.js"
import type { ProductDetail } from "../productFormState"
import type { TaxCategory } from "../variantFormState"
import { OptionsBar } from "./OptionsBar"
import { Picture } from "./Picture"
import type { DraftVariants } from "./useDraftVariants"
import { useVariantGroups } from "./useVariantGroups"
import { VariantPanel } from "./VariantPanel"
import { VariantsBody } from "./VariantsBody"

/** Price, stock and delivery of a new product, or of each of its variants once it has options. */
export function NewVariantsCard({
  draft,
  product,
  taxCategories,
}: {
  draft: DraftVariants
  /** What the product is, for fields that are only for some categories. */
  product: Pick<ProductDetail, "productType" | "googleCategory">
  taxCategories: TaxCategory[]
}) {
  const { detail: options, variants, current, cells, drafts } = draft
  const list = useVariantGroups({ variants, options }, current)
  const many = options.length > 0
  if (cells.isLoading || !current) return <Skeleton className="h-96 w-full" />
  return (
    <section
      aria-label={m.variants()}
      className="squircle @container rounded-(--radius-card) bg-accent/60"
    >
      <OptionsBar options={draft.options} disabled={false} live={draft.change}>
        {draft.removed > 0 ? (
          <Button type="button" size="small" variant="transparent" onClick={draft.restore}>
            <Undo2 aria-hidden />
            {m.restore_variants({ count: draft.removed })}
          </Button>
        ) : null}
      </OptionsBar>
      <div className="squircle rounded-(--radius-card) bg-card shadow-(--elevation-card)">
        <VariantsBody
          options={options}
          list={list}
          cells={cells}
          pictureOf={() => null}
          view={draft.view}
          onView={draft.setView}
          many={many}
          current={current.publicId}
          onPick={draft.pick}
        >
          <VariantPanel
            key={current.publicId}
            product={{ ...product, publicId: "", options }}
            variant={current}
            cells={cells}
            drafts={drafts}
            url={null}
            taxCategories={taxCategories}
            disabled={false}
            alone={!many}
            head={
              many ? (
                <div className="flex items-center gap-3 pb-4">
                  <Picture url={null} size="large" />
                  <h3 className="min-w-0 flex-1 font-medium text-sm">{current.sku}</h3>
                  {variants.length > 1 ? (
                    <IconButton
                      type="button"
                      variant="transparent"
                      className="text-destructive hover:text-destructive"
                      aria-label={m.remove({ name: current.sku })}
                      title={m.remove_2()}
                      onClick={() => draft.remove(current.publicId)}
                    >
                      <Trash2 aria-hidden />
                    </IconButton>
                  ) : null}
                </div>
              ) : (
                // one variant is the product itself: it needs no name
                <span className="hidden" />
              )
            }
          />
        </VariantsBody>
      </div>
    </section>
  )
}
