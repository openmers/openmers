import type { LegalPageRole } from "../legalRoles"

/**
 * `{{seller}}`, `{{address}}`, `{{email}}` and `{{days}}` are filled from the shop's settings; what
 * only the shop knows stands in [square brackets].
 */
export type TemplateTexts = Record<LegalPageRole, { title: string; bodyMd: string }>
