import { contract, RpcError } from "@openmers/contract"
import {
  addCompanyAddress,
  addCompanyMember,
  createCompany,
  getCompany,
  listCompanies,
  listCustomerCompanies,
  removeCompanyAddress,
  removeCompanyMember,
  updateCompany,
  updateCompanyAddress,
  updateCompanyMember,
} from "@openmers/core"
import { Hono } from "hono"
import { fromContract } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"
import { withContacts } from "../contactPrivacy"
import { assertGlobalAccess } from "../globalAccess"

const list = fromContract(contract.admin.companies.list)
const get = fromContract(contract.admin.companies.get)
const forCustomer = fromContract(contract.admin.companies.forCustomer)
const create = fromContract(contract.admin.companies.create)
const update = fromContract(contract.admin.companies.update)
const addMember = fromContract(contract.admin.companies.addMember)
const updateMember = fromContract(contract.admin.companies.updateMember)
const removeMember = fromContract(contract.admin.companies.removeMember)
const addAddress = fromContract(contract.admin.companies.addAddress)
const updateAddress = fromContract(contract.admin.companies.updateAddress)
const removeAddress = fromContract(contract.admin.companies.removeAddress)

/** Core rows use `publicId`; the contract calls it `id`. */
const withId = <T extends { publicId: string }>({ publicId, ...rest }: T) => ({
  id: publicId,
  ...rest,
})

/** Admin companies (`/rpc/admin/companies/*`): installation-wide rows, so every route needs global access. */
export const companiesRoutes = new Hono<RpcEnv>()
  .post("/list", list.guard, list.input, async (c) => {
    const rpc = c.var.rpc
    assertGlobalAccess(rpc, contract.admin.companies.list)
    const page = await listCompanies(rpc.platform, c.req.valid("json"))
    return c.json({ items: page.items.map(withId), nextCursor: page.nextCursor }, 200)
  })
  .post("/get", get.guard, get.input, async (c) => {
    const rpc = c.var.rpc
    assertGlobalAccess(rpc, contract.admin.companies.get)
    const company = await getCompany(rpc.platform, c.req.valid("json").id)
    if (!company) throw new RpcError("NOT_FOUND")
    const members = company.members.map(({ customerPublicId, ...member }) => ({
      ...withContacts(rpc, withId(member)),
      customerId: customerPublicId,
    }))
    const addresses = company.addresses.map(withId)
    return c.json({ company: { ...withId(company), members, addresses } }, 200)
  })
  .post("/forCustomer", forCustomer.guard, forCustomer.input, async (c) => {
    const rpc = c.var.rpc
    assertGlobalAccess(rpc, contract.admin.companies.forCustomer)
    const items = await listCustomerCompanies(rpc.platform, c.req.valid("json").customerId)
    if (!items) throw new RpcError("NOT_FOUND")
    return c.json({ items: items.map(({ publicId, ...rest }) => ({ id: publicId, ...rest })) }, 200)
  })
  .post("/create", create.guard, create.input, async (c) => {
    const rpc = c.var.rpc
    assertGlobalAccess(rpc, contract.admin.companies.create)
    const input = c.req.valid("json")
    const { publicId, version } = await createCompany(rpc.ctx, input)
    return c.json({ ok: true as const, id: publicId, version }, 200)
  })
  .post("/update", update.guard, update.input, async (c) => {
    const rpc = c.var.rpc
    assertGlobalAccess(rpc, contract.admin.companies.update)
    const input = c.req.valid("json")
    const { publicId, version } = await updateCompany(rpc.ctx, {
      publicId: input.id,
      version: input.version,
      patch: input.patch,
    })
    return c.json({ ok: true as const, id: publicId, version }, 200)
  })
  .post("/addMember", addMember.guard, addMember.input, async (c) => {
    const rpc = c.var.rpc
    assertGlobalAccess(rpc, contract.admin.companies.addMember)
    const input = c.req.valid("json")
    const { publicId } = await addCompanyMember(rpc.ctx, {
      companyPublicId: input.id,
      customerPublicId: input.customerId,
      role: input.role,
    })
    return c.json({ ok: true as const, id: publicId }, 200)
  })
  .post("/updateMember", updateMember.guard, updateMember.input, async (c) => {
    const rpc = c.var.rpc
    assertGlobalAccess(rpc, contract.admin.companies.updateMember)
    const input = c.req.valid("json")
    const { changed } = await updateCompanyMember(rpc.ctx, {
      companyPublicId: input.id,
      memberPublicId: input.memberId,
      role: input.role,
    })
    return c.json({ ok: true as const, changed }, 200)
  })
  .post("/removeMember", removeMember.guard, removeMember.input, async (c) => {
    const rpc = c.var.rpc
    assertGlobalAccess(rpc, contract.admin.companies.removeMember)
    const input = c.req.valid("json")
    const { changed } = await removeCompanyMember(rpc.ctx, {
      companyPublicId: input.id,
      memberPublicId: input.memberId,
    })
    return c.json({ ok: true as const, changed }, 200)
  })
  .post("/addAddress", addAddress.guard, addAddress.input, async (c) => {
    const rpc = c.var.rpc
    assertGlobalAccess(rpc, contract.admin.companies.addAddress)
    const { id, ...address } = c.req.valid("json")
    const { publicId } = await addCompanyAddress(rpc.ctx, { companyPublicId: id, address })
    return c.json({ ok: true as const, id: publicId }, 200)
  })
  .post("/updateAddress", updateAddress.guard, updateAddress.input, async (c) => {
    const rpc = c.var.rpc
    assertGlobalAccess(rpc, contract.admin.companies.updateAddress)
    const { id, addressId, ...address } = c.req.valid("json")
    const { publicId } = await updateCompanyAddress(rpc.ctx, {
      companyPublicId: id,
      addressPublicId: addressId,
      address,
    })
    return c.json({ ok: true as const, id: publicId }, 200)
  })
  .post("/removeAddress", removeAddress.guard, removeAddress.input, async (c) => {
    const rpc = c.var.rpc
    assertGlobalAccess(rpc, contract.admin.companies.removeAddress)
    const input = c.req.valid("json")
    const { changed } = await removeCompanyAddress(rpc.ctx, {
      companyPublicId: input.id,
      addressPublicId: input.addressId,
    })
    return c.json({ ok: true as const, changed }, 200)
  })
