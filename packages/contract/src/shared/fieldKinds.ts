// What a custom field can hold. One list for the contract, the checks in core and the admin's forms.

export const FIELD_TYPES = [
  "text",
  "multiline",
  "richText",
  "email",
  "id",
  "integer",
  "decimal",
  "money",
  "rating",
  "boolean",
  "date",
  "dateTime",
  "url",
  "link",
  "color",
  "language",
  "weight",
  "dimension",
  "volume",
  "measurement",
  "json",
  "reference",
] as const
export type FieldType = (typeof FIELD_TYPES)[number]

/** What a `measurement` measures, with its units; the value is stored and shown as entered. */
export const MEASURES = {
  antenna_gain: ["dBi", "dBd"],
  area: ["mm²", "cm²", "m²", "ha", "km²", "in²", "ft²", "ac"],
  battery_charge: ["mAh", "Ah"],
  battery_energy: ["Wh", "kWh"],
  capacitance: ["pF", "nF", "µF", "F"],
  concentration: ["mg/ml", "g/l", "%", "ppm"],
  data_storage: ["KB", "MB", "GB", "TB"],
  data_rate: ["kbit/s", "Mbit/s", "Gbit/s", "MB/s"],
  display_density: ["ppi", "ppcm"],
  distance: ["m", "km", "ft", "yd", "mi"],
  duration: ["ms", "s", "min", "h", "d"],
  electric_current: ["mA", "A"],
  electrical_resistance: ["Ω", "kΩ", "MΩ"],
  energy: ["J", "kJ", "cal", "kcal"],
  frequency: ["Hz", "kHz", "MHz", "GHz"],
  illuminance: ["lx", "fc"],
  inductance: ["µH", "mH", "H"],
  luminous_flux: ["lm"],
  mass_flow: ["g/s", "kg/h", "lb/h"],
  power: ["mW", "W", "kW", "hp"],
  pressure: ["Pa", "kPa", "bar", "psi"],
  resolution: ["MP"],
  rotational_speed: ["rpm"],
  sound_level: ["dB", "dBA"],
  speed: ["m/s", "km/h", "mph"],
  temperature: ["°C", "°F", "K"],
  thermal_power: ["W", "kW", "BTU/h"],
  voltage: ["mV", "V", "kV"],
  volumetric_flow: ["l/min", "l/h", "m³/h", "gal/min"],
} as const
export type Measure = keyof typeof MEASURES
export const MEASURE_NAMES = Object.keys(MEASURES) as [Measure, ...Measure[]]
/** These can be below zero. */
export const SIGNED_MEASURES: ReadonlySet<string> = new Set<Measure>([
  "antenna_gain",
  "sound_level",
  "temperature",
])

const OWN_UNITS: Partial<Record<FieldType, readonly string[]>> = {
  weight: ["g", "kg", "oz", "lb"],
  dimension: ["mm", "cm", "m", "in", "ft"],
  volume: ["ml", "l", "fl oz", "gal"],
}
/** Units of a measured field; none for the other types. */
export const unitsOf = (type: FieldType, measure?: string): readonly string[] | undefined =>
  type === "measurement" ? MEASURES[measure as Measure] : OWN_UNITS[type]

/** What a reference can point at, besides an entry of a content type (its `cty_` id). */
export const REFERENCE_TARGETS = [
  "product",
  "variant",
  "collection",
  "page",
  "post",
  "file",
  "customer",
  "order",
  "company",
  "mixed",
] as const
/** Records the shop never shows to a visitor, so a field that points at them is for the team. */
export const PRIVATE_TARGETS: ReadonlySet<string> = new Set(["customer", "order", "company"])
/** A `mixed` reference may point at any of these; the start of the id says which one it is. */
export const MIXED_TARGETS = {
  prod_: "product",
  var_: "variant",
  col_: "collection",
  pg_: "page",
  post_: "post",
  med_: "file",
  cen_: "entry",
} as const
export const mixedTarget = (id: string) =>
  MIXED_TARGETS[id.slice(0, id.indexOf("_") + 1) as keyof typeof MIXED_TARGETS]
