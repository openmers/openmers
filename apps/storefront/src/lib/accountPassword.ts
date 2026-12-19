import { MIN_PASSWORD } from "./accountHints"

/** Mirrors `customerPasswordSchema` max in `packages/contract/src/shop/account.ts`. */
export const MAX_PASSWORD = 128

export function passwordLengthError(password: string): boolean {
  return password.length < MIN_PASSWORD || password.length > MAX_PASSWORD
}
