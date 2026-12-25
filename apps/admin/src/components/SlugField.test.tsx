import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { expect, it } from "vitest"
import { SlugField } from "./SlugField"

function Field() {
  const [slug, setSlug] = useState("")
  return <SlugField lang="tr" name="Çok Şık Ürün" value={slug} onChange={setSlug} />
}

it("shows the slug it will get and turns what is typed into one", async () => {
  render(<Field />)
  const field = screen.getByRole("textbox")
  expect(field).toHaveAttribute("placeholder", "cok-sik-urun")
  await userEvent.type(field, "Yeni Ürün & Işık!")
  await userEvent.tab()
  expect(field).toHaveValue("yeni-urun-ve-isik")
})
