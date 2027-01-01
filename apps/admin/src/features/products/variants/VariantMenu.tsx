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
import { ChangeUnitFactorDialog } from "../ChangeUnitFactorDialog"
import { DeleteVariantDialog } from "../DeleteVariantDialog"
import { SetContentsDialog } from "../SetContentsDialog"
import type { VariantDetail } from "../variantFormState"

/** What is done with a variant rather than written on it. */
export function VariantMenu({ productId, variant }: { productId: string; variant: VariantDetail }) {
  const [open, setOpen] = useState<"set" | "factor" | "delete" | null>(null)
  const close = () => setOpen(null)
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
          <DropdownMenuItem onSelect={() => setOpen("set")}>
            <Blocks aria-hidden />
            {m.set_contents()}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setOpen("factor")}>
            <Hash aria-hidden />
            {m.change_unit_factor()}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => setOpen("delete")}>
            <Trash2 aria-hidden />
            {m.delete()}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {open === "set" ? <SetContentsDialog variant={variant} onClose={close} /> : null}
      {open === "factor" ? (
        <ChangeUnitFactorDialog variantId={variant.publicId} sku={variant.sku} onClose={close} />
      ) : null}
      {open === "delete" ? (
        <DeleteVariantDialog productId={productId} variant={variant} onClose={close} />
      ) : null}
    </>
  )
}
