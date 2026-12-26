import { RpcError } from "@openmers/contract/client"
import type { CompanyActionContext, CompanyActionResult } from "./accountCompanyActions"
import type { ShopClient } from "./api"
import { formatPrice } from "./money"

// Orders that wait for an approver of the company: the model of the page and its forms.

type Item = Awaited<
  ReturnType<ShopClient["account"]["company"]["approvals"]["list"]>
>["items"][number]

export type CompanyApprovalModel = {
  id: string
  version: number
  companyId: string
  companyName: string
  buyerName: string
  dateText: string
  note: string | null
  status: Item["status"]
  statusLabel: string
  reason: string | null
  totalText: string
  lines: { name: string; sku: string; quantity: number; amountText: string }[]
  own: boolean
  canDecide: boolean
}

const STATUS_LABELS: Record<Item["status"], string> = {
  waiting: "Waiting for approval",
  approved: "Approved",
  rejected: "Not approved",
}

export function toApprovalModel(item: Item, lang: string): CompanyApprovalModel {
  return {
    id: item.id,
    version: item.version,
    companyId: item.company.id,
    companyName: item.company.name,
    buyerName: item.buyer.name ?? item.buyer.email,
    dateText: new Intl.DateTimeFormat(lang, { dateStyle: "medium" }).format(item.requestedAt),
    note: item.note,
    status: item.status,
    statusLabel: STATUS_LABELS[item.status],
    reason: item.reason,
    totalText: formatPrice(item.total, item.currency, lang),
    lines: item.lines.map(({ amount, ...line }) => ({
      ...line,
      amountText: formatPrice(amount, item.currency, lang),
    })),
    own: item.own,
    canDecide: item.canDecide,
  }
}

/** `approve`, `reject` and `resume` of one order; resuming leads to its checkout. */
export async function runApprovalAction(
  formData: FormData,
  api: ShopClient,
  context: CompanyActionContext & { checkoutPath: string },
): Promise<CompanyActionResult> {
  const text = (name: string) => {
    const value = formData.get(name)
    return typeof value === "string" ? value.trim() : ""
  }
  const back = (query: string, status: 302 | 303 = 303): CompanyActionResult => ({
    kind: "redirect",
    location: `${context.companyPath}?${query}`,
    status,
  })
  const action = text("action")
  const id = text("id")
  if (!id || !["approve", "reject", "resume"].includes(action)) return back("error=invalid")
  try {
    if (action === "resume") {
      await api.account.company.approvals.resume({ id })
      const query = new URLSearchParams({ company: text("company") })
      return { kind: "redirect", location: `${context.checkoutPath}?${query}`, status: 303 }
    }
    const approve = action === "approve"
    const reason = text("reason")
    await api.account.company.approvals.decide({
      id,
      version: Number(text("version")),
      approve,
      ...(reason ? { reason } : {}),
    })
    return back(`status=approval_${approve ? "approved" : "rejected"}`)
  } catch (error) {
    if (error instanceof RpcError) {
      if (error.code === "UNAUTHENTICATED") {
        return { kind: "redirect", location: context.signInPath, status: 302 }
      }
      if (error.code === "CONFLICT" || error.code === "NOT_FOUND")
        return back("error=approval_gone")
    }
    return back("error=request_failed")
  }
}
