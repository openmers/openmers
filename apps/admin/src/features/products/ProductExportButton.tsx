import { Button } from "@openmers/ui"
import { Download } from "@openmers/ui/icons"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { useCsvExport } from "../reports/useCsvExport"

/** Downloads a products CSV export in the product CSV import format; large exports queue by e-mail. */
export function ProductExportButton() {
  const { can } = usePermissions()
  const start = useCsvExport()

  if (!can("reports:read") || !can("products:read")) return null

  return (
    <Button
      size="small"
      variant="secondary"
      isLoading={start.isPending}
      onClick={() => start.mutate({ kind: "products" })}
    >
      <Download aria-hidden />
      {m.export_csv()}
    </Button>
  )
}
