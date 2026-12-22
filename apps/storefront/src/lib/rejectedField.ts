import { RpcError } from "@openmers/contract/client"

/** Top-level input field the API's schema check refused first (`{ data: { issues: [{ path }] } }`). */
export function rejectedField(error: unknown): string | undefined {
  if (!(error instanceof RpcError) || error.code !== "BAD_REQUEST") return undefined
  const { issues } = (error.data ?? {}) as { issues?: { path?: unknown[] }[] }
  const field = issues?.[0]?.path?.[0]
  return typeof field === "string" ? field : undefined
}
