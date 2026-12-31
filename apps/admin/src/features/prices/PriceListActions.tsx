import { Button, buttonVariants } from "@openmers/ui"
import { Pencil, Trash2 } from "@openmers/ui/icons"
import { Link, useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { m } from "../../paraglide/messages.js"
import { DeletePriceListDialog } from "./DeletePriceListDialog"
import { DuplicatePriceListButton } from "./DuplicatePriceListButton"
import type { PriceList } from "./priceForm"

/** Changing the settings of a list; the base list is neither copied nor deleted. */
export function PriceListActions({ list }: { list: PriceList }) {
  const navigate = useNavigate()
  const [deleting, setDeleting] = useState(false)
  const close = () => setDeleting(false)
  return (
    <>
      <Link
        to="/settings/prices/$priceListId/edit"
        params={{ priceListId: list.publicId }}
        className={buttonVariants({ size: "small", variant: "secondary" })}
      >
        <Pencil aria-hidden />
        {m.edit()}
      </Link>
      {list.type === "base" ? null : (
        <>
          <DuplicatePriceListButton publicId={list.publicId} />
          <Button type="button" size="small" variant="danger" onClick={() => setDeleting(true)}>
            <Trash2 aria-hidden />
            {m.delete()}
          </Button>
        </>
      )}
      {deleting ? (
        <DeletePriceListDialog
          list={list}
          onClose={close}
          onDeleted={() => void navigate({ to: "/settings/prices" })}
        />
      ) : null}
    </>
  )
}
