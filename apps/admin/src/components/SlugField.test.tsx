import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { expect, it, vi } from "vitest"
import { SlugField, useSlugs } from "./SlugField"

function Form({ onSlug }: { onSlug: (slug: string) => void }) {
  const [item, setItem] = useState({ lang: "tr", name: "Fincan", slug: "fincan-2" })
  const slugs = useSlugs([item], [item.name])
  onSlug(item.slug)
  return (
    <>
      <input
        aria-label="Name"
        value={item.name}
        onChange={({ target: { value: name } }) =>
          setItem({ ...item, name, slug: slugs.follow("tr", name, item.slug) })
        }
      />
      <SlugField
        lang="tr"
        name={item.name}
        value={item.slug}
        slugs={slugs}
        onChange={(slug) => setItem({ ...item, slug })}
      />
    </>
  )
}

it("follows the name until it is edited, and again once it is emptied", async () => {
  const user = userEvent.setup()
  const onSlug = vi.fn()
  render(<Form onSlug={onSlug} />)
  const name = screen.getByLabelText("Name")
  const slug = () => screen.getByLabelText("Address ending (slug)")
  expect(slug()).toBeDisabled()
  expect(slug()).toHaveValue("fincan-2")

  await user.type(name, " Şık")
  expect(slug()).toHaveValue("fincan-sik")
  // the server writes it, so a taken one gets its number
  expect(onSlug).toHaveBeenLastCalledWith("")
  await user.type(name, "{Backspace}{Backspace}{Backspace}{Backspace}")
  expect(slug()).toHaveValue("fincan-2")

  const edit = () => user.click(screen.getByRole("button", { name: "Edit the address ending" }))
  // looked at only: locked again, and it still follows
  await edit()
  await user.tab()
  expect(slug()).toBeDisabled()
  await user.type(name, " B")
  expect(slug()).toHaveValue("fincan-b")

  await edit()
  expect(slug()).toHaveFocus()
  await user.clear(slug())
  await user.type(slug(), "Yeni Ürün & Işık!")
  await user.type(name, " A")
  expect(slug()).toBeDisabled()
  expect(slug()).toHaveValue("yeni-urun-ve-isik")

  await edit()
  await user.clear(slug())
  await user.tab()
  expect(slug()).toBeDisabled()
  expect(slug()).toHaveValue("fincan-b-a")
})
