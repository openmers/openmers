import {
  Hint,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@openmers/ui"
import { useId } from "react"
import { COMPANY_ORDER_NOT_ALLOWED_MESSAGE } from "../../lib/apiError"

type CompanyMembership = { id: string; name: string; status: string; role: string }

const ORDER_ROLES = new Set(["admin", "buyer"])

/** Mirrors storefront checkout: non-approved companies or non-ordering roles are blocked. */
export function companyBlockReason(row: Pick<CompanyMembership, "status" | "role">): string | null {
  if (row.status === "pending") return "Pending approval"
  if (row.status !== "approved") return "Suspended"
  if (!ORDER_ROLES.has(row.role)) return "Your role cannot place orders"
  return null
}

export function isCompanyBlocked(row: Pick<CompanyMembership, "status" | "role">): boolean {
  return companyBlockReason(row) !== null
}

/** Company choice for the manual order form; a lone blocked company shows the refusal instead. */
export function OrderCompanySelect({
  companies,
  value,
  onChange,
  disabled,
}: {
  companies: readonly CompanyMembership[]
  value: string
  onChange: (value: string) => void
  disabled: boolean
}) {
  const companyId = useId()
  const onlyBlocked = companies.length === 1 ? companyBlockReason(companies[0]!) : null
  if (companies.length < 2) {
    return onlyBlocked ? <Hint variant="error">{COMPANY_ORDER_NOT_ALLOWED_MESSAGE}</Hint> : null
  }
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={companyId}>Company</Label>
      <Select value={value} onValueChange={onChange} disabled={disabled}>
        <SelectTrigger id={companyId}>
          <SelectValue placeholder="Choose company" />
        </SelectTrigger>
        <SelectContent>
          {companies.map((row) => {
            const reason = companyBlockReason(row)
            return (
              <SelectItem key={row.id} value={row.id} disabled={reason !== null}>
                {reason ? `${row.name} · ${reason}` : row.name}
              </SelectItem>
            )
          })}
        </SelectContent>
      </Select>
    </div>
  )
}
