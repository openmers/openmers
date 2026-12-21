import { expect } from "vitest"
import { crmSetup } from "./crm"

export async function setup() {
  const t = await crmSetup()
  t.customer("cus_own", [t.wholesale], t.crmId)
  t.customer("cus_shared", [t.wholesale, t.main])
  t.customer("cus_hidden", [t.main])
  return t
}

export async function group(t: Awaited<ReturnType<typeof setup>>, name = "VIP") {
  const created = await t.asOwner("customers/groups/create", { name, affectsCommerce: true })
  expect(created.status).toBe(200)
  return created.body.id as string
}
