import { z } from "zod"

/** Units a piece can be measured in: what they measure and how many of the smallest unit they are. */
const UNITS = {
  ml: ["volume", 1],
  cl: ["volume", 10],
  l: ["volume", 1000],
  g: ["weight", 1],
  kg: ["weight", 1000],
  cm: ["length", 1],
  m: ["length", 100],
  m2: ["area", 1],
  item: ["count", 1],
} as const satisfies Record<string, readonly [string, number]>

export type MeasureUnit = keyof typeof UNITS
export const MEASURE_UNITS = Object.keys(UNITS) as MeasureUnit[]

/** Whether both units measure the same thing, so one can be priced per the other. */
export const sameMeasure = (a: MeasureUnit, b: MeasureUnit) => UNITS[a][0] === UNITS[b][0]

const unit = z.enum(MEASURE_UNITS)
/** What one piece contains and the amount its unit price is given for: 750 ml per 1 l. */
export const unitMeasureSchema = z
  .object({
    quantity: z.number().positive().max(1_000_000),
    unit,
    perQuantity: z.number().int().positive().max(1000),
    perUnit: unit,
  })
  .refine((value) => sameMeasure(value.unit, value.perUnit), {
    message: "both units have to measure the same thing",
    path: ["perUnit"],
  })
export type UnitMeasure = z.infer<typeof unitMeasureSchema>

/** Minor units for `perQuantity perUnit`, e.g. 1500 for 750 ml → 2000 per litre. */
export function unitPrice(amount: number, measure: UnitMeasure): number {
  const contained = measure.quantity * UNITS[measure.unit][1]
  return Math.round((amount * measure.perQuantity * UNITS[measure.perUnit][1]) / contained)
}
