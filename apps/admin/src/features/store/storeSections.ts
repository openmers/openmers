import type { rpc } from "../../lib/api"
import { m } from "../../paraglide/messages.js"

export type StoreSettings = Awaited<ReturnType<typeof rpc.admin.store.settings.get>>

/** Parts of the store details, each with a form of its own at `/settings/store/<part>`. */
export const STORE_SECTIONS = {
  contact: m.e_mail_and_phone(),
  address: m.store_address(),
  company: m.company(),
  logo: m.logo(),
  description: m.store_description(),
  addresses: m.page_addresses(),
  access: m.close_the_store(),
}

export type StoreSection = keyof typeof STORE_SECTIONS

export const isStoreSection = (value: string): value is StoreSection =>
  Object.hasOwn(STORE_SECTIONS, value)
