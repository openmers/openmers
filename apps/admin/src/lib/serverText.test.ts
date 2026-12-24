import { afterEach, expect, it } from "vitest"
import { overwriteGetLocale } from "../paraglide/runtime.js"
import { serverLabel, serverText } from "./serverText"

afterEach(() => overwriteGetLocale(() => "en"))

it("says a server sentence in the panel's language, with its values", () => {
  overwriteGetLocale(() => "tr")
  expect(serverText("email is already in use")).toBe("Bu e-posta zaten kullanılıyor")
  expect(serverText("CSV has 12 data rows; the limit is 10")).toBe("CSV'de 12 satır var; sınır 10")
  expect(serverText("a sentence nobody translated")).toBeUndefined()
  expect(serverLabel("iyzico")).toBe("iyzico")
})

it("keeps the server's own words in English", () => {
  expect(serverText("a sentence nobody translated")).toBe("a sentence nobody translated")
})
