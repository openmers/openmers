import { describe, expect, it } from "vitest"
import { store } from "../store"
import { emailFromEnv, workingEmail } from "./email"

/** The modules this repository ships in `store.config.ts`: Resend and SMTP. */
const emailConfigFromEnv = (env: Record<string, string>) => emailFromEnv(store.email, env)
const problemOf = (env: Record<string, string>) => emailConfigFromEnv(env)?.problem

describe("emailConfigFromEnv", () => {
  it("stays disabled when both variables are empty", () => {
    expect(emailConfigFromEnv({})).toBeUndefined()
    expect(emailConfigFromEnv({ OPENMERS_SMTP_URL: "", OPENMERS_EMAIL_FROM: "" })).toBeUndefined()
  })

  it("names the missing variable when only one is set, and refuses every mail with it", async () => {
    expect(problemOf({ OPENMERS_EMAIL_FROM: "no-reply@example.com" })).toMatch(/OPENMERS_SMTP_URL/)
    const config = emailConfigFromEnv({
      OPENMERS_SMTP_URL: "smtp://user:pass@mail.example.com:587",
    })
    expect(config?.problem).toMatch(/OPENMERS_EMAIL_FROM/)
    const message = {
      to: "a@b.test",
      from: "",
      subject: "",
      html: "",
      text: "",
      idempotencyKey: "k",
    }
    await expect(config?.email.send(message)).rejects.toThrow(/OPENMERS_EMAIL_FROM must be set/)
    expect(workingEmail(config)).toBeUndefined()
  })

  it("uses Resend when its key is set and refuses two providers", () => {
    const from = "no-reply@example.com"
    const key = { OPENMERS_RESEND_API_KEY: "re_test" }
    const config = emailConfigFromEnv({ ...key, OPENMERS_EMAIL_FROM: from })
    expect(config).toMatchObject({ from })
    expect(workingEmail(config)).toBe(config)
    expect(problemOf(key)).toMatch(/OPENMERS_EMAIL_FROM/)
    expect(problemOf({ ...key, OPENMERS_EMAIL_FROM: from, OPENMERS_SMTP_URL: "smtp://h" })).toMatch(
      /only one/,
    )
  })

  it("rejects a bad url without echoing the value", () => {
    const url = "https://user:secret-pass@mail.example.com"
    const problem = problemOf({
      OPENMERS_SMTP_URL: url,
      OPENMERS_EMAIL_FROM: "no-reply@example.com",
    })
    expect(problem).toContain("OPENMERS_SMTP_URL")
    expect(problem).not.toContain("secret-pass")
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
