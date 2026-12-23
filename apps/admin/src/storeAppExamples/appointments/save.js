const TIME = /^([01]\d|2[0-3]):[0-5]\d$/

/** Saves what is offered for one product; `remove` ends it. Appointments already made stay. */
export default async ({ product, minutes, hours, closed, remove }, { store }) => {
  if (remove) return store("records.remove", { type: "service", key: product })
  if (!Number.isInteger(minutes) || minutes < 5 || minutes > 720) {
    throw new Error("The length must be between 5 and 720 minutes")
  }
  for (const [from, to] of Object.values(hours)) {
    if (!TIME.test(from) || !TIME.test(to) || from >= to) throw new Error("Check the opening hours")
  }
  const found = await store("products.get", { publicId: product })
  const data = {
    name: found.translations[0]?.name ?? product,
    skus: found.variants.map(({ sku }) => sku),
    minutes,
    hours,
    closed: closed ?? [],
  }
  await store("records.put", { type: "service", key: product, data })
}
