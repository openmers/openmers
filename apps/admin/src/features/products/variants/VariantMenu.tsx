import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  IconButton,
} from "@openmers/ui"
import { Blocks, Ellipsis, Hash, Trash2 } from "@openmers/ui/icons"
import { useState } from "react"
import { m } from "../../../paraglide/messages.js"
import { DeleteVariantDialog } from "../DeleteVariantDialog"
import type { VariantDetail } from "../variantFormState"

/** Done inside the panel, below its head. */
export type VariantTool = "set" | "factor"

/** What is done with a variant rather than written on it. */
export function VariantMenu({
  productId,
  variant,
  onTool,
}: {
  productId: string
  variant: VariantDetail
  onTool: (tool: VariantTool) => void
}) {
  const [deleting, setDeleting] = useState(false)
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <IconButton
            type="button"
            variant="transparent"
            aria-label={m.more_actions_for({ name: variant.sku })}
            title={m.offers_more()}
          >
            <Ellipsis aria-hidden />
          </IconButton>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => onTool("set")}>
            <Blocks aria-hidden />
            {m.set_contents()}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => onTool("factor")}>
            <Hash aria-hidden />
            {m.change_unit_factor()}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(true)}>
            <Trash2 aria-hidden />
            {m.delete()}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {deleting ? (
        <DeleteVariantDialog
          productId={productId}
          variant={variant}
          onClose={() => setDeleting(false)}
        />
      ) : null}
    </>
  )
}
