import { useState } from "react"
import { readStored, writeStored } from "./storage"

/** How much of the stored unit one of these is, and how many decimals are worth showing. */
type Unit = { size: number; decimals: number }

/** Weights are stored in whole grams, sides in whole millimetres. */
export const MEASURES = {
  weight: {
    kg: { size: 1000, decimals: 3 },
    g: { size: 1, decimals: 0 },
    lb: { size: 453.59237, decimals: 2 },
    oz: { size: 28.349523125, decimals: 2 },
  },
  side: {
    cm: { size: 10, decimals: 1 },
    mm: { size: 1, decimals: 0 },
    m: { size: 1000, decimals: 3 },
    in: { size: 25.4, decimals: 2 },
  },
} satisfies Record<string, Record<string, Unit>>

/** 1250 grams as "1.25" kilograms. */
export const toUnit = (stored: string, { size, decimals }: Unit): string =>
  stored.trim() === "" ? "" : String(Number((Number(stored) / size).toFixed(decimals)))

/** "1,25" kilograms as 1250 grams; nothing for a text that is no number yet. */
export function fromUnit(text: string, { size }: Unit): string {
  const amount = Number(text.replace(",", "."))
  return text.trim() === "" || Number.isNaN(amount) ? "" : String(Math.round(amount * size))
}

/** The unit this person measures in, kept in the browser. */
export function useUnit(of: keyof typeof MEASURES) {
  const units: Record<string, Unit> = MEASURES[of]
  const key = `openmers-unit-${of}`
  const names = Object.keys(units)
  const [chosen, setChosen] = useState(() => readStored(key) ?? "")
  const name = names.includes(chosen) ? chosen : (names[0] ?? "")
  return {
    name,
    unit: units[name] ?? { size: 1, decimals: 0 },
    options: names.map((value) => ({ value, label: value })),
    choose: (next: string) => {
      writeStored(key, next)
      setChosen(next)
    },
  }
}
