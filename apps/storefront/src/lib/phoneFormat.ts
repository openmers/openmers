import {
  AsYouType,
  type CountryCode,
  getCountryCallingCode,
  isSupportedCountry,
  isValidPhoneNumber,
  Metadata,
  validatePhoneNumberLength,
} from "libphonenumber-js/min"

export type Phone = { text: string; country: string }

/** A zero that is only dialled inside the country, such as the one of 0553; Italy's belongs to the number. */
function dropsZero(country: CountryCode): boolean {
  const metadata = new Metadata()
  metadata.selectNumberingPlan(country)
  // the package has it, its types do not
  const plan = metadata.numberingPlan as unknown as { nationalPrefix(): string | undefined }
  return plan.nationalPrefix() === "0"
}

export const callingCode = (country: string): string =>
  isSupportedCountry(country) ? `+${getCountryCallingCode(country)}` : "+"

/** What is typed, grouped as in its country and with the country's code in front. */
export function formatPhone(typed: string, country: string): Phone {
  const digits = typed.replace(/\D/g, "")
  if (digits === "") return { text: typed.includes("+") ? "+" : "", country }
  const code = callingCode(country)
  const abroad = typed.trimStart().startsWith("+") ? digits : /^00(.+)/.exec(digits)?.[1]
  let number = abroad === undefined ? `${code}${digits}` : `+${abroad}`
  const typing = new AsYouType()
  typing.input(number)
  // some countries share a code: the chosen one stays while it can be right
  const found =
    (number.startsWith(code) && code !== "+" ? country : null) ?? typing.getCountry() ?? country
  const own = callingCode(found)
  if (isSupportedCountry(found) && dropsZero(found) && number.startsWith(`${own}0`)) {
    number = own + number.slice(own.length + 1)
  }
  return { text: new AsYouType().input(number), country: found }
}

/** There is more in it than the code of the country. */
export const hasNumber = (text: string, country: string): boolean =>
  !["", "+", callingCode(country)].includes(text.replace(/[^\d+]/g, ""))

/** One digit more than the finished number that stood there. */
export const isTooLong = (text: string, before = ""): boolean =>
  validatePhoneNumberLength(text.replace(/[^\d+]/g, "")) === "TOO_LONG" ||
  (text.replace(/\D/g, "").length > before.replace(/\D/g, "").length &&
    isValidPhoneNumber(before) &&
    !isValidPhoneNumber(text))

/** Long enough to be dialled. Whether it exists is not known here. */
export const isComplete = (text: string): boolean =>
  validatePhoneNumberLength(text.replace(/[^\d+]/g, "")) === undefined
