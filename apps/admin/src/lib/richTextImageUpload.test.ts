import { describe, expect, it, vi } from "vitest"
import {
  createFilePickerCallback,
  createImagesUploadHandler,
  type EditorBlobInfo,
  imageAlt,
  isImageFile,
  uploadEditorImage,
} from "./richTextImageUpload"

const png = (name = "photo.png") => new File(["png"], name, { type: "image/png" })

const blobInfo = (file: File): EditorBlobInfo => ({
  blob: () => file,
  filename: () => file.name,
})

describe("richTextImageUpload", () => {
  it("rejects non-image files", async () => {
    const upload = vi.fn(async () => "med_1")
    const resolveUrl = vi.fn(async () => "https://media.test/a.png")
    await expect(
      uploadEditorImage(new File(["x"], "doc.pdf", { type: "application/pdf" }), {
        upload,
        resolveUrl,
      }),
    ).rejects.toThrow(/Only image files/)
    expect(upload).not.toHaveBeenCalled()
    expect(isImageFile(new File(["x"], "doc.pdf", { type: "application/pdf" }))).toBe(false)
  })

  it("derives a readable alt text from the filename", () => {
    expect(imageAlt(new File(["x"], "Hero Image.webp", { type: "image/webp" }))).toBe("Hero Image")
    expect(imageAlt(new File(["x"], ".png", { type: "image/png" }))).toBe("Image")
  })

  it("uploads through the media pipeline and returns the public URL with alt", async () => {
    const file = png()
    const upload = vi.fn(async () => "med_1")
    const resolveUrl = vi.fn(async () => "https://media.test/public/media/a.png")
    await expect(uploadEditorImage(file, { upload, resolveUrl })).resolves.toEqual({
      url: "https://media.test/public/media/a.png",
      alt: "photo",
    })
    expect(upload).toHaveBeenCalledWith(file)
    expect(resolveUrl).toHaveBeenCalledWith("med_1")
  })

  it("picker callback inserts the URL with alt text and ignores non-image requests", async () => {
    const file = png("Banner.png")
    const callback = vi.fn()
    const onError = vi.fn()
    const pickFile = vi.fn(async () => file)
    const handler = createFilePickerCallback({
      pickFile,
      upload: async () => "med_1",
      resolveUrl: async () => "https://media.test/public/media/a.png",
      onError,
    })

    await handler(callback, "", { filetype: "media" })
    expect(callback).not.toHaveBeenCalled()
    expect(pickFile).not.toHaveBeenCalled()

    await handler(callback, "", { filetype: "image" })
    expect(callback).toHaveBeenCalledWith("https://media.test/public/media/a.png", {
      alt: "Banner",
    })
    expect(onError).not.toHaveBeenCalled()
  })

  it("picker and handler report failures through onError", async () => {
    const onError = vi.fn()
    const picker = createFilePickerCallback({
      pickFile: async () => new File(["x"], "notes.txt", { type: "text/plain" }),
      upload: vi.fn(async () => "med_1"),
      resolveUrl: vi.fn(async () => "https://media.test/a.png"),
      onError,
    })
    const callback = vi.fn()
    await picker(callback, "", { filetype: "image" })
    expect(callback).not.toHaveBeenCalled()
    expect(onError).toHaveBeenCalledWith("Only image files can be uploaded.")

    const handler = createImagesUploadHandler({
      upload: async () => {
        throw new Error("Upload failed")
      },
      resolveUrl: async () => "https://media.test/a.png",
      onError,
    })
    const progress = vi.fn()
    await expect(handler(blobInfo(png()), progress)).rejects.toThrow("Upload failed")
    expect(progress).not.toHaveBeenCalled()
    expect(onError).toHaveBeenLastCalledWith("Upload failed")
  })

  it("images upload handler returns the URL and reports full progress", async () => {
    const progress = vi.fn()
    const onError = vi.fn()
    const handler = createImagesUploadHandler({
      upload: async () => "med_1",
      resolveUrl: async () => "https://media.test/public/media/a.png",
      onError,
    })
    await expect(handler(blobInfo(png()), progress)).resolves.toBe(
      "https://media.test/public/media/a.png",
    )
    expect(progress).toHaveBeenCalledWith(100)
    expect(onError).not.toHaveBeenCalled()
  })
})
