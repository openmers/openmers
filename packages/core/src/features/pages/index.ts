export { createPage } from "./createPage"
export { deletePage } from "./deletePage"
export { duplicatePage } from "./duplicatePage"
export { getPage } from "./getPage"
export {
  assertNotAutomated,
  automatePolicy,
  syncAutomatedPolicies,
} from "./legal/automatedPolicies"
export {
  getLegalRoleAssignment,
  type LegalRoleAssignment,
  setLegalRoleAssignment,
} from "./legal/legalRoleAssignment"
export {
  LEGAL_PAGE_ROLES,
  LEGAL_PAGES_KEY,
  type LegalPageRole,
  type LegalPagesSetting,
  type LegalPageVersion,
  type LegalPageVersions,
  type LegalSnapshotCtx,
  legalPagesSchema,
  legalSnapshot,
  resolveLegalPages,
} from "./legal/legalRoles"
export {
  listPolicies,
  type PolicyView,
  policyPage,
  removePolicy,
  type SavePolicyInput,
  savePolicy,
} from "./legal/policies"
export { getShopLegalPages, type ShopLegalPageLink } from "./legal/shopLegalPages"
export { type LegalTemplate, legalTemplates } from "./legal/templates"
export { listPolicyVariables, type PolicyVariable } from "./legal/variables/list"
export { listPages, PAGE_PAGE_DEFAULT, PAGE_PAGE_MAX } from "./listPages"
export { setPageChannels } from "./setPageChannels"
export type {
  CreatePageInput,
  PageAdminCtx,
  PageDetail,
  PageListItem,
  PagePatch,
  PageStatus,
  PageTranslation,
  PageTranslationInput,
  SetPageChannelsInput,
  UpdatePageInput,
} from "./types"
export { PageError } from "./types"
export { updatePage } from "./updatePage"
