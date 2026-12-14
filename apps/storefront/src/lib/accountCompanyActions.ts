import { RpcError } from "@openmers/contract/client"
import { parseCompanyForm } from "./accountCompany"
import type { ShopClient } from "./api"

// JS-free company application mutation over FormData and the shop client; redirects carry known codes only.

export type CompanyActionResult = {
  kind: "redirect"
  location: string
  status: 302 | 303
}

export type CompanyActionContext = {
  companyPath: string
  signInPath: string
}

function redirect(location: string, status: 302 | 303 = 303): CompanyActionResult {
  return { kind: "redirect", location, status }
}

function withError(context: CompanyActionContext, code: string): CompanyActionResult {
  return redirect(`${context.companyPath}?error=${code}`)
}

export async function runApplyCompany(
  formData: FormData,
  api: ShopClient,
  context: CompanyActionContext,
): Promise<CompanyActionResult> {
  const parsed = parseCompanyForm(formData)
  if (!parsed.ok) return withError(context, "invalid")
  try {
    await api.account.company.apply(parsed.input)
    return redirect(`${context.companyPath}?status=applied`)
  } catch (error) {
    if (error instanceof RpcError) {
      if (error.code === "UNAUTHENTICATED") return redirect(context.signInPath, 302)
      if (error.code === "INVALID_INPUT") return withError(context, "invalid")
      if (error.code === "CONFLICT") return withError(context, "already_member")
      if (error.code === "FORBIDDEN") return withError(context, "unverified")
      if (error.code === "RATE_LIMITED") return withError(context, "rate_limited")
    }
    return withError(context, "request_failed")
  }
}
