import { adminAutomations } from "./automations"
import { adminBackInStock } from "./backInStock"
import { adminCustomerEvents } from "./customerEvents"
import { adminDraftOrders } from "./draftOrders"
import { adminCampaigns } from "./emailCampaigns"
import { adminLaunches } from "./launches"
import { adminMarketing } from "./marketing"
import { adminMessageTemplates } from "./messageTemplates"
import { adminOffers } from "./offers"
import { adminReviews } from "./reviews"
import { adminSavedViews } from "./savedViews"
import { adminTelegram } from "./telegram"
import { adminWhatsapp } from "./whatsapp"
import { adminWishlist } from "./wishlist"

export const adminMisc = {
  draftOrders: adminDraftOrders,
  customerEvents: adminCustomerEvents,
  savedViews: adminSavedViews,
  reviews: adminReviews,
  wishlist: adminWishlist,
  backInStock: adminBackInStock,
  automations: adminAutomations,
  campaigns: adminCampaigns,
  messageTemplates: adminMessageTemplates,
  launches: adminLaunches,
  marketing: adminMarketing,
  offers: adminOffers,
  telegram: adminTelegram,
  whatsapp: adminWhatsapp,
}
