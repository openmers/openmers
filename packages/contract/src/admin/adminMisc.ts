import { adminBackInStock } from "./backInStock"
import { adminCustomerEvents } from "./customerEvents"
import { adminDraftOrders } from "./draftOrders"
import { adminAutomations } from "./emailAutomations"
import { adminCampaigns } from "./emailCampaigns"
import { adminLaunches } from "./launches"
import { adminMarketing } from "./marketing"
import { adminReviews } from "./reviews"
import { adminSavedViews } from "./savedViews"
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
  launches: adminLaunches,
  marketing: adminMarketing,
}
