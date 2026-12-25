import type { AppStore } from "@openmers/app"

/** A licence as the register answers it. */
export type Licence = { holder: string; until: string }

/** What is kept of an order with a licence. */
export type Sale = Licence & { number: string }

/** Asks the register; null when it does not know the licence. */
export async function licenceOf(store: AppStore, number: string): Promise<Licence | null> {
  const answer = await store("fetch", {
    url: `https://register.example.com/licences/${encodeURIComponent(number)}`,
    headers: { authorization: "Bearer {{REGISTER_KEY}}" },
  })
  if (answer.status === 404) return null
  if (answer.status !== 200) throw new Error("The register does not answer.")
  return JSON.parse(answer.text)
}
