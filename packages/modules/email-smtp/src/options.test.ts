import { describe, expect, it } from "vitest"
import { readSmtpUrl } from "./options"

describe("readSmtpUrl", () => {
  it("uses the default port per scheme", () => {
    expect(readSmtpUrl("smtp://mail.example.com")).toMatchObject({ port: 587, secure: false })
    expect(readSmtpUrl("smtps://mail.example.com")).toMatchObject({ port: 465, secure: true })
    expect(readSmtpUrl("smtp://mail.example.com:2525").port).toBe(2525)
  })

  it("requires STARTTLS on plain smtp except for loopback hosts", () => {
    expect(readSmtpUrl("smtp://mail.example.com").requireTLS).toBe(true)
    expect(readSmtpUrl("smtp://LOCALHOST:25").requireTLS).toBe(false)
    expect(readSmtpUrl("smtp://127.0.0.1:25").requireTLS).toBe(false)
    expect(readSmtpUrl("smtp://[::1]:25")).toMatchObject({ host: "::1", requireTLS: false })
    // smtps is already TLS, so STARTTLS is not requested.
    expect(readSmtpUrl("smtps://mail.example.com").requireTLS).toBe(false)
  })

  it("percent-decodes credentials and lists every form as a secret", () => {
    const result = readSmtpUrl("smtp://us%40er:p%40ss%2Fw@mail.example.com")
    expect(result.auth).toEqual({ user: "us@er", pass: "p@ss/w" })
    expect(result.secrets).toEqual(
      expect.arrayContaining(["us%40er", "p%40ss%2Fw", "us@er", "p@ss/w"]),
    )
    expect(readSmtpUrl("smtp://mail.example.com").auth).toBeUndefined()
  })

  it("keeps a malformed percent sequence as-is", () => {
    expect(readSmtpUrl("smtp://u:%E0%A4%A@mail.example.com").auth?.pass).toBe("%E0%A4%A")
  })

  it("rejects bad input without echoing it", () => {
    const cases = [
      "not a url secret-1",
      "http://user:secret-1@mail.example.com",
      "smtp://user:secret-1@",
    ]
    for (const value of cases) {
      let message = ""
      try {
        readSmtpUrl(value)
      } catch (error) {
        message = (error as Error).message
      }
      expect(message).toMatch(/^smtp url/)
      expect(message).not.toContain("secret-1")
    }
  })
})
