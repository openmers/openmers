import { Button, buttonVariants, toast } from "@openmers/ui"
import { Download, Upload } from "@openmers/ui/icons"
import { useMutation } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import { exportPrices } from "./priceFile"
import type { PriceList } from "./priceForm"

/** The list as a CSV file, out and in. */
export function PriceFileActions({ list, canWrite }: { list: PriceList; canWrite: boolean }) {
  const save = useMutation({
    mutationFn: () => exportPrices(list),
    onError: (failure) => toast.error(toApiError(failure).message),
  })
  return (
    <>
      <Button
        type="button"
        size="small"
        variant="secondary"
        isLoading={save.isPending}
        onClick={() => save.mutate()}
      >
        <Download aria-hidden />
        {m.export()}
      </Button>
      {canWrite ? (
        <Link
          to="/settings/prices/$priceListId/import"
          params={{ priceListId: list.publicId }}
          className={buttonVariants({ size: "small", variant: "secondary" })}
        >
          <Upload aria-hidden />
          {m.import()}
        </Link>
      ) : null}
    </>
  )
}
