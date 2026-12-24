import { toast } from "@openmers/ui"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { imageAlt, uploadEditorImage } from "./richTextImageUpload"
import { resolveImageUrl, uploadMedia } from "./uploadMedia"

vi.mock("./uploadMedia", () => ({ uploadMedia: vi.fn(), resolveImageUrl: vi.fn() }))

describe("uploadEditorImage", () => {
  beforeEach(() => {
    vi.mocked(uploadMedia).mockReset().mockResolvedValue("med_1")
    vi.mocked(resolveImageUrl).mockReset().mockResolvedValue("https://media.test/a.png")
  })

  it("stores the image and gives its public address with an alt text", async () => {
    const file = new File(["png"], "Banner.png", { type: "image/png" })
    expect(await uploadEditorImage(file)).toEqual({
      src: "https://media.test/a.png",
      alt: "Banner",
    })
    expect(uploadMedia).toHaveBeenCalledWith(file, "public")
    expect(resolveImageUrl).toHaveBeenCalledWith("med_1")
  })

  it("tells why a file was not taken", async () => {
    const tell = vi.spyOn(toast, "error")
    const pdf = new File(["x"], "doc.pdf", { type: "application/pdf" })
    expect(await uploadEditorImage(pdf)).toBeNull()
    expect(uploadMedia).not.toHaveBeenCalled()

    vi.mocked(uploadMedia).mockRejectedValue(new Error("File rejected (type)"))
    expect(await uploadEditorImage(new File(["x"], "a.png", { type: "image/png" }))).toBeNull()
    expect(tell).toHaveBeenCalledTimes(2)
  })

  it("names a file without a name", () => {
    expect(imageAlt(new File(["x"], ".png", { type: "image/png" }))).toBe("Image")
  })
})
