import type { AppFunction } from "@openmers/app"
import { all, isBooked, type Slot } from "../lib/records"
import { addDays, clock } from "../lib/times"

/** Every morning: a word to those who come tomorrow. */
const remind: AppFunction = async (_input, { store, log }) => {
  const tomorrow = addDays((await clock(store)).slice(0, 10), 1)
  for (const { data } of await all<Slot>(store, "slot")) {
    if (!isBooked(data) || !data.start.startsWith(tomorrow)) continue
    const time = data.start.slice(11)
    try {
      await store("mail.send", {
        key: `reminder:${data.order}:${data.start}`,
        order: data.order,
        subject: {
          en: `Tomorrow at ${time}: ${data.service}`,
          tr: `Yarın ${time}: ${data.service}`,
        },
        text: {
          en: `We expect you tomorrow, ${data.start}, for ${data.service}.`,
          tr: `Sizi yarın, ${data.start}, ${data.service} için bekliyoruz.`,
        },
      })
    } catch (error) {
      // one buyer without an address must not keep the others from hearing
      log(`${data.number}: ${(error as Error).message}`)
    }
  }
}

export default remind
