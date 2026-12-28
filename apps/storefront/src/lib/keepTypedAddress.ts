const KEY = "om-checkout-address"

/** Carries the address form over the reload that a discount code causes. It stays in this tab and is read once. */
export function keepTypedAddress(): void {
  const form = document.querySelector<HTMLFormElement>("form[data-checkout-address]")
  const fields = [...(form?.elements ?? [])].filter(
    (field): field is HTMLInputElement | HTMLSelectElement =>
      (field instanceof HTMLInputElement && field.type !== "hidden") ||
      // the one without a name only helps with the phone number
      (field instanceof HTMLSelectElement && field.name !== ""),
  )
  const saved = sessionStorage.getItem(KEY)
  sessionStorage.removeItem(KEY)
  if (saved) {
    const values: Record<string, string | boolean> = JSON.parse(saved)
    for (const field of fields) {
      const value = values[field.name]
      if (typeof value === "string") field.value = value
      else if (value !== undefined && "checked" in field) field.checked = value
    }
  }
  for (const sent of document.querySelectorAll("[data-checkout-discount] form")) {
    sent.addEventListener("submit", () => {
      const values = fields.map((field) => [
        field.name,
        field.type === "checkbox" && "checked" in field ? field.checked : field.value,
      ])
      if (fields.length > 0) sessionStorage.setItem(KEY, JSON.stringify(Object.fromEntries(values)))
    })
  }
}
