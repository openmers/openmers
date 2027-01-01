import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { expect, it, vi } from "vitest"
import { MediaGallery } from "./MediaGallery"

const items = ["a", "b", "c"].map((id) => ({ id, src: `/${id}.jpg`, alt: id }))

it("makes another picture the cover, moves with the keyboard, removes and adds", async () => {
  const user = userEvent.setup()
  const onItemsChange = vi.fn()
  const onAdd = vi.fn()
  const onReject = vi.fn()
  const { container } = render(
    <MediaGallery items={items} onItemsChange={onItemsChange} onAdd={onAdd} onReject={onReject} />,
  )
  const last = () => onItemsChange.mock.lastCall?.[0].map((item: { id: string }) => item.id)

  await user.click(screen.getByRole("checkbox", { name: "Select c" }))
  await user.click(screen.getByRole("button", { name: "Make it the cover" }))
  expect(last()).toEqual(["c", "a", "b"])

  screen.getByRole("button", { name: "a, position 1" }).focus()
  await user.keyboard("{Alt>}{ArrowRight}{/Alt}")
  expect(last()).toEqual(["b", "a", "c"])
  await user.keyboard("{Alt>}{ArrowLeft}{/Alt}")
  expect(onItemsChange).toHaveBeenCalledTimes(2)

  await user.click(screen.getByRole("checkbox", { name: "Select a" }))
  await user.click(screen.getByRole("checkbox", { name: "Select b" }))
  await user.click(screen.getByRole("button", { name: "Remove" }))
  expect(last()).toEqual(["c"])

  const input = container.querySelector("input[type=file]") as HTMLInputElement
  const picture = new File(["x"], "x.png", { type: "image/png" })
  await user.upload(input, picture)
  expect(onAdd).toHaveBeenCalledWith([picture])
})

it("only shows without a way to change", () => {
  render(<MediaGallery items={items} />)
  expect(screen.queryByRole("checkbox")).toBeNull()
  expect(screen.queryByRole("button", { name: "Add files" })).toBeNull()
})
