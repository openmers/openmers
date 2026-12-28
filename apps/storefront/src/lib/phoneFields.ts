import { getCountries } from "libphonenumber-js/min"
import { flagUrl } from "./flags"
import { callingCode, formatPhone, hasNumber, isComplete, isTooLong } from "./phoneFormat"

const countDigits = (text: string) => text.replace(/\D/g, "").length

/** The place right behind the `count`th digit. */
function behindDigit(text: string, count: number): number {
  let at = 0
  for (let seen = 0; at < text.length && seen < count; at++) if (/\d/.test(text[at] ?? "")) seen++
  return at
}

function install(field: HTMLElement): void {
  const input = field.querySelector("input")
  const select = field.querySelector("select")
  const flag = field.querySelector("img")
  if (!input || !select || !flag) return
  const names = new Intl.DisplayNames([document.documentElement.lang || "en"], { type: "region" })
  const countries = getCountries()
    .map((code) => ({ code, name: names.of(code) ?? code }))
    .sort((a, b) => a.name.localeCompare(b.name, document.documentElement.lang))
  let country = select.value
  let last = ""
  select.replaceChildren(
    ...countries.map(({ code, name }) => new Option(`${name} (${callingCode(code)})`, code)),
  )

  const show = (typed: string, from = country) => {
    const next = formatPhone(typed, from)
    country = next.country
    last = next.text
    input.value = next.text
    input.placeholder = callingCode(country)
    select.value = country
    const url = flagUrl(country)
    flag.hidden = !url
    if (url) flag.src = url
  }
  const check = () => {
    const ok =
      input.value === "" ? true : hasNumber(input.value, country) && isComplete(input.value)
    input.setCustomValidity(ok ? "" : (field.dataset.invalid ?? ""))
  }

  show(input.value)
  input.addEventListener("focus", () => {
    if (input.value === "" && country) input.value = `${callingCode(country)} `
  })
  input.addEventListener("input", () => {
    const caret = input.selectionStart ?? input.value.length
    const behind = countDigits(input.value.slice(caret))
    // taking away the plus alone does not make it a number of this country
    if (input.value === last.slice(1)) input.value = last
    if (isTooLong(formatPhone(input.value, country).text, last)) input.value = last
    show(input.value)
    const at = behindDigit(input.value, countDigits(input.value) - behind)
    input.setSelectionRange(at, at)
    input.setCustomValidity("")
  })
  // the code alone is no number: an optional field goes back to being empty
  const leave = () => {
    if (!hasNumber(input.value, country)) input.value = ""
    check()
  }
  input.addEventListener("blur", leave)
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") leave()
  })
  select.addEventListener("change", () => {
    const own = hasNumber(input.value, country)
    const rest = own ? input.value.replace(/[^\d+]/g, "").slice(callingCode(country).length) : ""
    show(own ? `${callingCode(select.value)}${rest}` : "", select.value)
    input.focus()
  })
  // the number is most likely from where the order goes
  const address = input.form?.elements.namedItem(input.name.replace(/phone$/, "country"))
  if (address instanceof HTMLSelectElement) {
    address.addEventListener("change", () => {
      if (input.value === "" && address.value) show("", address.value)
    })
  }
}

export function installPhoneFields(): void {
  for (const field of document.querySelectorAll<HTMLElement>("[data-phone]")) install(field)
}
