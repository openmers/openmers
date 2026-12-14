import { describe, expect, it } from "vitest"
import { withRequestLog } from "./requestLog"

describe("withRequestLog", () => {
  it("writes one line with the request id, masked address, status and duration", async () => {
    const lines: string[] = []
    let clock = 1_700_000_000_000
    const handler = withRequestLog(
      () => {
        clock += 12
        return new Response(null, {
          status: 404,
          headers: { "x-request-id": "3f0c2b7e-1111-4222-8333-944455566677" },
        })
      },
      (line) => lines.push(line),
      () => clock,
    )

    const response = await handler(
      new Request("https://shop.test/api/x?token=otk_secret&page=2&sig=abc"),
    )

    expect(response.status).toBe(404)
    expect(lines).toHaveLength(1)
    expect(JSON.parse(lines[0] ?? "")).toMatchObject({
      msg: "request",
      requestId: "3f0c2b7e-1111-4222-8333-944455566677",
      method: "GET",
      url: "/api/x?token=[redacted]&page=2&sig=[redacted]",
      status: 404,
      durationMs: 12,
    })
  })
})
