import { contract } from "@openmers/contract"
import {
  deleteCustomerAddress,
  getCustomerContact,
  hasWhatsappConnection,
  saveCustomerAddress,
  setCustomerMarketing,
  setCustomerPhoneConsent,
  updateAdminCustomer,
} from "@openmers/core"
import { Hono } from "hono"
import { fromContract } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"
import { readySmsApp } from "../storeApps/sms"
import { assertCustomerAccess } from "./access"

const contact = fromContract(contract.admin.customers.contact)
const update = fromContract(contract.admin.customers.update)
const saveAddress = fromContract(contract.admin.customers.saveAddress)
const deleteAddress = fromContract(contract.admin.customers.deleteAddress)
const setMarketing = fromContract(contract.admin.customers.setMarketing)
const setSms = fromContract(contract.admin.customers.setSms)
const setWhatsapp = fromContract(contract.admin.customers.setWhatsapp)

/** Corrections to a customer record (`/rpc/admin/customers/{contact,update,...}`). */
export const contactRoutes = new Hono<RpcEnv>()
  .post("/contact", contact.guard, contact.input, async (c) => {
    const { id } = c.req.valid("json")
    await assertCustomerAccess(c.var.rpc, contract.admin.customers.get, id)
    const { ctx } = c.var.rpc
    const channelId = ctx.channel.id
    const [{ addresses, ...found }, writesWhatsapp, smsApp] = await Promise.all([
      getCustomerContact(c.var.rpc.platform, { customerPublicId: id, channelId }),
      hasWhatsappConnection(c.var.rpc.platform, channelId),
      readySmsApp(c.var.rpc.platform),
    ])
    c.header("cache-control", "no-store")
    return c.json(
      {
        ...found,
        writesWhatsapp,
        writesSms: smsApp !== null,
        addresses: addresses.map(({ publicId, ...row }) => ({ id: publicId, ...row })),
      },
      200,
    )
  })
  .post("/update", update.guard, update.input, async (c) => {
    const { id, ...input } = c.req.valid("json")
    await assertCustomerAccess(c.var.rpc, contract.admin.customers.update, id)
    const { ctx } = c.var.rpc
    const { version } = await updateAdminCustomer(ctx, {
      customerPublicId: id,
      channelId: ctx.channel.id,
      ...input,
    })
    return c.json({ ok: true as const, version }, 200)
  })
  .post("/saveAddress", saveAddress.guard, saveAddress.input, async (c) => {
    const { id, addressId, ...input } = c.req.valid("json")
    await assertCustomerAccess(c.var.rpc, contract.admin.customers.saveAddress, id)
    const { ctx } = c.var.rpc
    const saved = await saveCustomerAddress(ctx, {
      customerPublicId: id,
      channelId: ctx.channel.id,
      addressPublicId: addressId,
      ...input,
    })
    return c.json({ ok: true as const, addressId: saved.publicId, version: saved.version }, 200)
  })
  .post("/deleteAddress", deleteAddress.guard, deleteAddress.input, async (c) => {
    const { id, addressId, version } = c.req.valid("json")
    await assertCustomerAccess(c.var.rpc, contract.admin.customers.deleteAddress, id)
    const { ctx } = c.var.rpc
    const deleted = await deleteCustomerAddress(ctx, {
      customerPublicId: id,
      channelId: ctx.channel.id,
      addressPublicId: addressId,
      version,
    })
    return c.json({ ok: true as const, version: deleted.version }, 200)
  })
  .post("/setMarketing", setMarketing.guard, setMarketing.input, async (c) => {
    const { id, granted, reason } = c.req.valid("json")
    await assertCustomerAccess(c.var.rpc, contract.admin.customers.setMarketing, id)
    const { ctx } = c.var.rpc
    const { changed } = await setCustomerMarketing(ctx, {
      customerPublicId: id,
      channelId: ctx.channel.id,
      granted,
      reason,
    })
    return c.json({ ok: true as const, changed }, 200)
  })
  .post("/setWhatsapp", setWhatsapp.guard, setWhatsapp.input, async (c) => {
    const { id, ...input } = c.req.valid("json")
    await assertCustomerAccess(c.var.rpc, contract.admin.customers.setWhatsapp, id)
    const { ctx } = c.var.rpc
    const { changed } = await setCustomerPhoneConsent(ctx, {
      customerPublicId: id,
      channelId: ctx.channel.id,
      channel: "whatsapp",
      ...input,
    })
    return c.json({ ok: true as const, changed }, 200)
  })
  .post("/setSms", setSms.guard, setSms.input, async (c) => {
    const { id, ...input } = c.req.valid("json")
    await assertCustomerAccess(c.var.rpc, contract.admin.customers.setSms, id)
    const { ctx } = c.var.rpc
    const { changed } = await setCustomerPhoneConsent(ctx, {
      customerPublicId: id,
      channelId: ctx.channel.id,
      channel: "sms",
      ...input,
    })
    return c.json({ ok: true as const, changed }, 200)
  })
