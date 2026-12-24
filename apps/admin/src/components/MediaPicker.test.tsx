import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { MediaPicker, mediaLabel, mediaOptionsFor } from "./MediaPicker"

const option = (name: string) => {
  const items = [...document.querySelectorAll<HTMLElement>("[data-slot=select-item]")]
  return items.find((item) => item.textContent?.trim() === name)
}

describe("media picker labels", () => {
  it("uses the file name, falling back to the id", () => {
    expect(mediaLabel({ publicId: "med_1", url: "/a.png", fileName: "cover.png" })).toBe(
      "cover.png",
    )
    expect(mediaLabel({ publicId: "med_1", url: "/a.png", fileName: null })).toBe("med_1")
    expect(mediaLabel({ publicId: "med_1", url: "/a.png", fileName: "  " })).toBe("med_1")
    expect(mediaLabel({ publicId: "med_1", url: "/a.png" })).toBe("med_1")
  })

  it("keeps a selected item that is not on the loaded page", () => {
    const options = mediaOptionsFor("med_old", [
      { publicId: "med_1", url: "/a.png", fileName: "a.png" },
    ])
    expect(options.map((item) => item.publicId)).toEqual(["med_old", "med_1"])

    expect(
      mediaOptionsFor("med_1", [{ publicId: "med_1", url: "/a.png", fileName: "a.png" }]).map(
        (item) => item.publicId,
      ),
    ).toEqual(["med_1"])
    expect(mediaOptionsFor("", [])).toEqual([])
  })

  it("renders a thumbnail and the file-name label per option", async () => {
    const user = userEvent.setup()
    render(
      <MediaPicker
        id="cover"
        label="Cover image"
        value=""
        noneLabel="No cover"
        options={[
          { publicId: "med_1", url: "/a.png", fileName: "cover.png" },
          { publicId: "med_2", url: "/b.png", fileName: null },
        ]}
        onChange={() => undefined}
      />,
    )

    await user.click(screen.getByRole("combobox", { name: "Cover image" }))
    await waitFor(() => expect(option("cover.png")).toBeTruthy())
    const first = option("cover.png") as HTMLElement
    expect(first.querySelector("img")?.getAttribute("src")).toBe("/a.png")
    expect(option("med_2")).toBeTruthy()
    expect(option("No cover")).toBeTruthy()
  })

  it("shows the selected-but-unloaded item and selects a new option", async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(
      <MediaPicker
        id="logo"
        label="Logo"
        value="med_old"
        noneLabel="No logo"
        options={[{ publicId: "med_1", url: "/a.png", fileName: "logo.png" }]}
        onChange={onChange}
      />,
    )

    expect(screen.getByRole("combobox", { name: "Logo" })).toHaveTextContent("med_old")
    await user.click(screen.getByRole("combobox", { name: "Logo" }))
    await waitFor(() => expect(option("med_old")).toBeTruthy())
    await user.click(option("logo.png") as HTMLElement)
    expect(onChange).toHaveBeenCalledWith("med_1")

    onChange.mockClear()
    await user.click(screen.getByRole("combobox", { name: "Logo" }))
    await waitFor(() => expect(option("No logo")).toBeTruthy())
    await user.click(option("No logo") as HTMLElement)
    expect(onChange).toHaveBeenCalledWith("")
  })
})
