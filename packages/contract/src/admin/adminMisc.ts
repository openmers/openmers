import { adminBackInStock } from "./backInStock"
import { adminDraftOrders } from "./draftOrders"
import { adminCampaigns } from "./emailCampaigns"
import { adminReviews } from "./reviews"
import { adminSavedViews } from "./savedViews"
import { adminWishlist } from "./wishlist"

export const adminMisc = {
  draftOrders: adminDraftOrders,
  savedViews: adminSavedViews,
  reviews: adminReviews,
  wishlist: adminWishlist,
  backInStock: adminBackInStock,
  campaigns: adminCampaigns,
}
