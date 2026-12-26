import { contract, RpcError } from "@openmers/contract"
import { applyCompany, listOwnCompanies } from "@openmers/core"
import { Hono } from "hono"
import type { RpcEnv } from "../../rpc/context"
import { shopInput, shopOutput } from "../../rpc/shopRoute"
import { companyApprovalRoutes } from "./companyApprovals"
import { requireCustomer } from "./requireCustomer"

const company = contract.shop.account.company
const applyOut = shopOutput(company.apply)

/** Core rows use `publicId`; the contract calls it `id`. */
const toView = (row: {
  publicId: string
  name: string
  status: "pending" | "approved" | "suspended"
  role: "admin" | "buyer" | "approver" | "viewer"
  paymentTermsDays: number | null
  priceListName: string | null
}) => ({
  id: row.publicId,
  name: row.name,
  status: row.status,
  role: row.role,
  paymentTermsDays: row.paymentTermsDays,
  priceListName: row.priceListName,
})

/**
 * The session customer's company application (`/rpc/shop/account/company/*`). Guests are refused
 * with 401; an unverified customer (no bound session in practice) gets 403 from core.
 */
export const companyRoutes = new Hono<RpcEnv>()
  .post("/get", async (c) => {
    const context = c.var.rpc
    const customer = requireCustomer(context)
    const companies = await listOwnCompanies(context.platform, customer.id)
    return c.json(
      { company: companies[0] ? toView(companies[0]) : null, companies: companies.map(toView) },
      200,
    )
  })
  .post("/apply", shopInput(company.apply), async (c) => {
    const context = c.var.rpc
    const customer = requireCustomer(context)
    const limit = await context.platform.rateLimit(`company:customer:${customer.id}`)
    if (!limit.ok) throw new RpcError("RATE_LIMITED", { message: "too many company applications" })
    const created = await applyCompany(context.ctx, {
      customerId: customer.id,
      ...c.req.valid("json"),
    })
    return c.json(applyOut({ ok: true as const, company: toView(created) }), 200)
  })
  .route("/approvals", companyApprovalRoutes)
