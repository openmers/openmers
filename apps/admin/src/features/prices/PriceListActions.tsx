import { Button } from "@openmers/ui"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { m } from "../../paraglide/messages.js"
import { DeletePriceListDialog } from "./DeletePriceListDialog"
import { DuplicatePriceListButton } from "./DuplicatePriceListButton"
import { EditPriceListDialog } from "./EditPriceListDialog"
import type { PriceList } from "./priceForm"

/** Changing the settings of a list; the base list is neither copied nor deleted. */
export function PriceListActions({ list }: { list: PriceList }) {
  const navigate = useNavigate()
  const [open, setOpen] = useState<"edit" | "delete" | null>(null)
  const close = () => setOpen(null)
  return (
    <>
      <Button type="button" size="small" variant="secondary" onClick={() => setOpen("edit")}>
        {m.edit()}
      </Button>
      {list.type === "base" ? null : (
        <>
          <DuplicatePriceListButton publicId={list.publicId} />
          <Button type="button" size="small" variant="danger" onClick={() => setOpen("delete")}>
            {m.delete()}
          </Button>
        </>
      )}
      {open === "edit" ? <EditPriceListDialog list={list} onClose={close} /> : null}
      {open === "delete" ? (
        <DeletePriceListDialog
          list={list}
          onClose={close}
          onDeleted={() => void navigate({ to: "/settings/prices" })}
        />
      ) : null}
    </>
  )
}
