const FILES = import.meta.glob<string>("../../node_modules/country-flag-icons/3x2/??.svg", {
  query: "?url&no-inline",
  import: "default",
  eager: true,
})
const BY_COUNTRY = new Map(
  Object.entries(FILES).map(([path, url]) => [path.slice(-"XX.svg".length, -".svg".length), url]),
)

/** Address of a country's flag; drawn, because Windows shows letters for the flags of the font. */
export const flagUrl = (country: string): string | undefined => BY_COUNTRY.get(country)
