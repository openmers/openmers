import { addDays, all, clock } from "./times.js"

/** Every morning: a word to those who come tomorrow. */
export default async (_input, { store, log }) => {
  const tomorrow = addDays((await clock(store)).slice(0, 10), 1)
  for (const { data } of await all(store, "slot")) {
    if (!data.order || !data.start.startsWith(tomorrow)) continue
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
      log(`${data.number}: ${error.message}`)
    }
  }
}
