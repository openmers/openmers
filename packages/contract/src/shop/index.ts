import { shopAccount } from "./account"
import { shopApps } from "./apps"
import { shopBackInStock } from "./backInStock"
import { shopBlogComments } from "./blog"
import { shopCart } from "./cart"
import { shopCatalog } from "./catalog"

export { shopImage } from "./image"

import { shopCheckout } from "./checkout"
import { shopDownloads } from "./downloads"
import { shopHealth } from "./health"
import { shopLock } from "./lock"
import { shopOffers } from "./offers"
import { shopOrders } from "./orders"
import { shopReorder } from "./reorder"
import { shopReturns } from "./returns"
import { shopReviews } from "./reviews"
import { shopUploads } from "./uploads"
import { shopVisits } from "./visits"
import { shopWishlist } from "./wishlist"

/** Shop API contract; one file per resource (`shop/<resource>.ts`). */
export const shop = {
  health: shopHealth,
  apps: shopApps,
  account: shopAccount,
  catalog: shopCatalog,
  cart: shopCart,
  checkout: shopCheckout,
  offers: shopOffers,
  orders: shopOrders,
  reorder: shopReorder,
  downloads: shopDownloads,
  returns: shopReturns,
  uploads: shopUploads,
  reviews: shopReviews,
  wishlist: shopWishlist,
  backInStock: shopBackInStock,
  blogComments: shopBlogComments,
  visits: shopVisits,
  lock: shopLock,
}

export {
  customerEmailSchema,
  customerPasswordSchema,
  shopAccount,
  shopAddressInput,
  shopAddressOutput,
  shopCompanyApplicationSchema,
} from "./account"
export { shopApps } from "./apps"
export { shopBackInStock } from "./backInStock"
export {
  shopBlog,
  shopBlogComments,
  shopPost,
  shopPostComment,
  shopPostListItem,
  shopPostPage,
  shopPostTag,
  shopPostTagDetail,
} from "./blog"
export { shopCart, shopCartView } from "./cart"
export {
  type ShopMenuItem,
  shopCatalog,
  shopCatalogCard,
  shopCatalogPage,
  shopCollection,
  shopMenu,
  shopPage,
} from "./catalog"
export { type CheckoutRefusal, shopCheckout, TERMS_CONSENT } from "./checkout"
export { downloadSchema, shopDownloads } from "./downloads"
export { shopHealth, shopHealthOutput } from "./health"
export { shopCatalogOffers, shopOffer, shopOffers } from "./offers"
export {
  orderRefSchema,
  orderSummarySchema,
  orderViewSchema,
  shopOrders,
} from "./orders"
export { shopReorder } from "./reorder"
export { shopReturns } from "./returns"
export {
  productRatingSummarySchema,
  ratingSummarySchema,
  shopReviewSchema,
  shopReviews,
} from "./reviews"
export { shopUploads, uploadResultSchema, uploadTicketSchema } from "./uploads"
export { shopWishlist, shopWishlistItem } from "./wishlist"
