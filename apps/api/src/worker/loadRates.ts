import { BULLETIN_URL } from "@openmers/core"

/** The central bank's exchange rates of the day, as XML. */
export async function loadRates(): Promise<string> {
  const response = await fetch(BULLETIN_URL, { signal: AbortSignal.timeout(15_000) })
  if (!response.ok) throw new Error(`exchange rates answered ${response.status}`)
  return response.text()
}
