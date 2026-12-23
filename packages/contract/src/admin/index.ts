import { adminAdmins, adminApiKeys, adminRoles } from "./access"
import { adminMisc } from "./adminMisc"
import { adminAgent } from "./agent"
import { adminAgentMemory } from "./agentMemory"
import { adminAgents } from "./agents"
import { adminApps } from "./apps"
import { adminAudit } from "./audit"
import { adminAuth, adminMe, adminSetupCreate, adminSetupTaxCountries } from "./auth"
import { adminCarts } from "./carts"
import { adminChannels } from "./channels"
import { adminCheckout } from "./checkout"
import { adminCollections } from "./collections"
import { adminCompanies } from "./companies"
import { adminContentEntries, adminContentTypes } from "./content"
import { adminCustomersWithGroups } from "./customerGroups"
import { adminDocuments } from "./documents"
import { adminFacets } from "./facets"
import { adminFieldDefinitions } from "./fieldDefinitions"
import { adminFulfillments } from "./fulfillments"
import { adminGiftCards } from "./giftCards"
import { adminInvites } from "./invites"
import { adminMarkets } from "./markets"
import { adminMedia } from "./media"
import { adminMenus } from "./menus"
import { adminNotifications } from "./notifications"
import { adminOnboarding } from "./onboarding"
import { adminOrders } from "./orders"
import { adminOutbox } from "./outbox"
import { adminPages } from "./pages"
import { adminPaymentCredentials } from "./paymentCredentials"
import { adminPaymentMethods } from "./paymentMethods"
import { adminPayments } from "./payments"
import { adminPostsWithComments } from "./posts"
import { adminPostTags } from "./postTags"
import { adminPriceLists, adminPrices } from "./pricing"
import { adminProducts } from "./products"
import { adminPromotions } from "./promotions"
import { adminRecordFields } from "./recordFields"
import { adminRedirects } from "./redirects"
import { adminReports } from "./reports"
import { adminReturns } from "./returns"
import { adminServiceKeys, adminWeb } from "./serviceKeys"
import { adminShippingMethods } from "./shippingMethods"
import { stockContract } from "./stock"
import { adminStore } from "./store"
import { adminStoreApps } from "./storeApps"
import { adminSystem } from "./system"
import { adminTax } from "./tax"
import { adminThemes } from "./themes"
export const admin = {
  setup: { create: adminSetupCreate, taxCountries: adminSetupTaxCountries },
  auth: adminAuth,
  me: adminMe,
  audit: adminAudit,
  carts: adminCarts,
  channels: adminChannels,
  checkout: adminCheckout,
  invites: adminInvites,
  apiKeys: adminApiKeys,
  roles: adminRoles,
  admins: adminAdmins,
  products: adminProducts,
  facets: adminFacets,
  contentTypes: adminContentTypes,
  contentEntries: adminContentEntries,
  fieldDefinitions: adminFieldDefinitions,
  recordFields: adminRecordFields,
  fulfillments: adminFulfillments,
  giftCards: adminGiftCards,
  collections: adminCollections,
  companies: adminCompanies,
  customers: adminCustomersWithGroups,
  pages: adminPages,
  ...adminPostsWithComments,
  postTags: adminPostTags,
  promotions: adminPromotions,
  redirects: adminRedirects,
  reports: adminReports,
  returns: adminReturns,
  shippingMethods: adminShippingMethods,
  priceLists: adminPriceLists,
  prices: adminPrices,
  ...stockContract,
  store: adminStore,
  system: adminSystem,
  tax: adminTax,
  themes: adminThemes,
  documents: adminDocuments,
  orders: adminOrders,
  payments: adminPayments,
  paymentMethods: adminPaymentMethods,
  paymentCredentials: adminPaymentCredentials,
  outbox: adminOutbox,
  markets: adminMarkets,
  media: adminMedia,
  menus: adminMenus,
  notifications: adminNotifications,
  onboarding: adminOnboarding,
  agent: adminAgent,
  agentMemory: adminAgentMemory,
  agents: adminAgents,
  apps: adminApps,
  serviceKeys: adminServiceKeys,
  storeApps: adminStoreApps,
  web: adminWeb,
  ...adminMisc,
}
export * from "./access"
export { adminAgent, adminAgentApprove, agentEventSchema } from "./agent"
export * from "./agentMemory"
export * from "./apps"
export { adminAudit, adminAuditList } from "./audit"
export {
  adminAuthAcceptInvite,
  adminAuthChangePassword,
  adminAuthLogin,
  adminAuthLogout,
  adminAuthRequestPasswordReset,
  adminAuthResetPassword,
  adminEmailSchema,
  adminMe,
  adminPasswordSchema,
  adminSetupCreate,
  adminSetupTaxCountries,
} from "./auth"
export * from "./backInStock"
export {
  adminChannelDomainsAdd,
  adminChannelDomainsRemove,
  adminChannelDomainsSetPrimary,
  adminChannels,
  adminChannelsGet,
  adminChannelsList,
  adminChannelsUpdate,
  channelUpdateInputSchema,
} from "./channels"
export * from "./checkout"
export {
  adminCollections,
  adminCollectionsAddProducts,
  adminCollectionsCreate,
  adminCollectionsDelete,
  adminCollectionsGet,
  adminCollectionsList,
  adminCollectionsMove,
  adminCollectionsRemoveProducts,
  adminCollectionsSetChannels,
  adminCollectionsSetProducts,
  adminCollectionsUpdate,
  collectionCreateInputSchema,
  collectionMoveInputSchema,
  collectionSetChannelsInputSchema,
  collectionSetProductsInputSchema,
  collectionUpdateInputSchema,
} from "./collections"
export * from "./companies"
export * from "./customerMerge"
export * from "./customers"
export * from "./documents"
export * from "./emailCampaigns"
export {
  adminFacets,
  adminFacetsCreate,
  adminFacetsDelete,
  adminFacetsGet,
  adminFacetsList,
  adminFacetsSetChannels,
  adminFacetsUpdate,
  adminFacetValuesCreate,
  adminFacetValuesDelete,
  adminFacetValuesSetChannels,
  adminFacetValuesUpdate,
  facetCreateInputSchema,
  facetSetChannelsInputSchema,
  facetUpdateInputSchema,
  facetValueCreateInputSchema,
  facetValueSetChannelsInputSchema,
  facetValueUpdateInputSchema,
} from "./facets"
export * from "./fieldDefinitions"
export * from "./giftCards"
export { adminInvites } from "./invites"
export * from "./markets"
export * from "./media"
export * from "./menus"
export * from "./notifications"
export * from "./onboarding"
export * from "./orders"
export { adminOutbox, adminOutboxListDead, adminOutboxRequeue } from "./outbox"
export * from "./pages"
export * from "./paymentCredentials"
export * from "./paymentMethods"
export * from "./posts"
export * from "./postTags"
export {
  adminPriceLists,
  adminPriceListsCreate,
  adminPriceListsDelete,
  adminPriceListsDuplicate,
  adminPriceListsList,
  adminPriceListsUpdate,
  adminPrices,
  adminPricesGet,
  adminPricesNoPrice,
  adminPricesSet,
} from "./pricing"
export {
  adminProducts,
  adminProductsCreate,
  adminProductsCreateMany,
  adminProductsDelete,
  adminProductsDeleteMany,
  adminProductsGet,
  adminProductsImportCsv,
  adminProductsList,
  adminProductsUpdate,
  adminProductsUpsertMany,
  adminVariantsCreate,
  adminVariantsRemove,
  adminVariantsUpdate,
  PRODUCT_IMPORT_MAX_CSV_CHARS,
  productCreateInputSchema,
  productImportResultSchema,
  productImportRowSchema,
  productStatusSchema,
  productUpdateInputSchema,
} from "./products"
export * from "./promotions"
export * from "./recordFields"
export * from "./redirects"
export * from "./returns"
export * from "./reviews"
export {
  adminShippingMethods,
  adminShippingMethodsCreate,
  adminShippingMethodsDelete,
  adminShippingMethodsGet,
  adminShippingMethodsList,
  adminShippingMethodsSetChannels,
  adminShippingMethodsUpdate,
  shippingMethodCreateInputSchema,
  shippingMethodSetChannelsInputSchema,
  shippingMethodUpdateInputSchema,
} from "./shippingMethods"
export * from "./stock"
export * from "./store"
export { adminSystem, adminSystemStatus } from "./system"
export * from "./tax"
export * from "./themes"
export * from "./wishlist"
