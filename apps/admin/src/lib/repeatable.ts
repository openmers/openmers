import { RpcError } from "./api"
import { toApiError } from "./apiError"

/**
 * Runs a request that is safe to repeat (an import part) again when the server did not answer: a long
 * import can hit a short outage or a platform limit. A refusal is final and thrown at once.
 */
export async function repeatable<T>(
  send: () => Promise<T>,
  waitsMs: readonly number[] = [2_000, 6_000],
): Promise<T> {
  for (const wait of waitsMs) {
    try {
      return await send()
    } catch (failure) {
      if (failure instanceof RpcError && toApiError(failure).code !== "INTERNAL") throw failure
      await new Promise((resolve) => setTimeout(resolve, wait))
    }
  }
  return send()
}
