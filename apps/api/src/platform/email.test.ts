import { describe, expect, it } from "vitest"
import { store } from "../store"
import { emailFromEnv } from "./email"

class EnvError extends Error {}

/** The modules this repository ships in `store.config.ts`: Resend and SMTP. */
const emailConfigFromEnv = (env: Record<string, string>) =>
  emailFromEnv(store.email, env, (message) => new EnvError(message))

describe("emailConfigFromEnv", () => {
  it("stays disabled when both variables are empty", () => {
    expect(emailConfigFromEnv({})).toBeUndefined()
    expect(emailConfigFromEnv({ OPENMERS_SMTP_URL: "", OPENMERS_EMAIL_FROM: "" })).toBeUndefined()
  })

  it("names the missing variable when only one is set", () => {
    expect(() => emailConfigFromEnv({ OPENMERS_EMAIL_FROM: "no-reply@example.com" })).toThrow(
      /OPENMERS_SMTP_URL/,
    )
    expect(() =>
      emailConfigFromEnv({ OPENMERS_SMTP_URL: "smtp://user:pass@mail.example.com:587" }),
    ).toThrow(/OPENMERS_EMAIL_FROM/)
  })

  it("uses Resend when its key is set and refuses two providers", () => {
    const from = "no-reply@example.com"
    const key = { OPENMERS_RESEND_API_KEY: "re_test" }
    expect(emailConfigFromEnv({ ...key, OPENMERS_EMAIL_FROM: from })?.from).toBe(from)
    expect(() => emailConfigFromEnv(key)).toThrow(/OPENMERS_EMAIL_FROM/)
    expect(() =>
      emailConfigFromEnv({ ...key, OPENMERS_EMAIL_FROM: from, OPENMERS_SMTP_URL: "smtp://h" }),
    ).toThrow(/only one/)
  })

  it("rejects a bad url without echoing the value", () => {
    const url = "https://user:secret-pass@mail.example.com"
    let error: unknown
    try {
      emailConfigFromEnv({ OPENMERS_SMTP_URL: url, OPENMERS_EMAIL_FROM: "no-reply@example.com" })
    } catch (value) {
      error = value
    }
    expect(error).toBeInstanceOf(EnvError)
    expect((error as Error).message).toContain("OPENMERS_SMTP_URL")
    expect((error as Error).message).not.toContain("secret-pass")
  })

  it("returns a provider and the sender when both are valid", () => {
    const config = emailConfigFromEnv({
      OPENMERS_SMTP_URL: "smtp://user:pass@mail.example.com:587",
      OPENMERS_EMAIL_FROM: "no-reply@example.com",
    })
    expect(config?.from).toBe("no-reply@example.com")
    expect(typeof config?.email.send).toBe("function")
  })
})
