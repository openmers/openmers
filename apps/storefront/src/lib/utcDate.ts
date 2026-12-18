export function formatUtcDate(
  lang: string,
  options: Intl.DateTimeFormatOptions,
  milliseconds: number,
): string {
  const base = { ...options, timeZone: "UTC" } as Intl.DateTimeFormatOptions
  let locale = lang
  try {
    new Intl.DateTimeFormat(lang, base)
  } catch {
    locale = "en-US"
  }
  return new Intl.DateTimeFormat(locale, base).format(milliseconds)
}
