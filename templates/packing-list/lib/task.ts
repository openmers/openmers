/** An order that waits, as the app keeps it. */
export type Task = {
  number: string
  lines: { name: string; quantity: number }[]
  packedBy: string | null
}
