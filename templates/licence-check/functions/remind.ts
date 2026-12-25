import type { AppFunction } from "@openmers/app"
import type { Sale } from "../lib/register"

const MONTH = 30 * 86_400_000

/** Every Monday: writes to buyers whose licence ends within a month. The key sends each mail once. */
const remind: AppFunction = async (_input, { store }) => {
  for (const { key, data } of await store<Sale>("records.list", { type: "sale" })) {
    if (Date.parse(data.until) > Date.now() + MONTH) continue
    await store("mail.send", {
      key: `ends:${key}`,
      order: key,
      subject: { en: "Your licence ends soon", tr: "Lisansınızın süresi doluyor" },
      text: { en: `It ends on ${data.until}.`, tr: `Bitiş tarihi: ${data.until}.` },
    })
  }
}

export default remind
