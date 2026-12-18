export const MIN_PASSWORD = 8

/** Visible password requirement shared by every new-password field. */
export function passwordHint(): string {
  return `At least ${MIN_PASSWORD} characters`
}
