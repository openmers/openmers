import type { OutsideResponse } from "./ports"

const MAX_OUTSIDE_BYTES = 1024 * 1024

/** Reads at most `MAX_OUTSIDE_BYTES` of a response, then lets go of it. */
export async function readOutside(response: Response): Promise<OutsideResponse> {
  const reader = response.body?.getReader()
  const decoder = new TextDecoder()
  let text = ""
  let bytes = 0
  while (reader) {
    const { done, value } = await reader.read()
    if (done) break
    bytes += value.byteLength
    text += decoder.decode(value, { stream: true })
    if (bytes <= MAX_OUTSIDE_BYTES) continue
    await reader.cancel().catch(() => undefined)
    break
  }
  const cut = bytes > MAX_OUTSIDE_BYTES
  return { status: response.status, headers: response.headers, text: text + decoder.decode(), cut }
}
