import { m } from "../paraglide/messages.js"
export const MIN_PASSWORD = 8

/** Visible password requirement shared by every new-password field. */
export function passwordHint(): string {
  return m.at_least_characters({ count: MIN_PASSWORD })
}
