import { t } from "./i18n"
export const MIN_PASSWORD = 8

/** Visible password requirement shared by every new-password field. */
export function passwordHint(): string {
  return t("At least {count} characters", { count: MIN_PASSWORD })
}
