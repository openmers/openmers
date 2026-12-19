/** Name and a short message only: provider errors may echo request or response bodies. */
export function errorReason(error: unknown): string {
  if (!(error instanceof Error)) return "non-error thrown"
  return `${error.name}: ${error.message}`.slice(0, 160)
}
