export const IMAGE_ACCEPT = "image/png,image/jpeg,image/webp,image/gif"
export const VIDEO_ACCEPT = "video/mp4,video/webm"

export type EditorImageDeps = {
  upload: (file: File) => Promise<string>
  resolveUrl: (mediaId: string) => Promise<string>
  onError: (message: string) => void
  describeError?: (error: unknown) => string
}

export type EditorBlobInfo = {
  blob: () => Blob
  filename: () => string
  name?: () => string
}

export type PickerCallback = (url: string, meta: Record<string, unknown>) => void
export type ProgressFn = (percent: number) => void

export function isImageFile(file: File): boolean {
  return file.type.startsWith("image/")
}

export function imageAlt(file: File): string {
  const base = file.name.replace(/\.[^.]+$/, "").trim()
  return base || "Image"
}

function messageOf(error: unknown, deps: EditorImageDeps): string {
  if (deps.describeError) return deps.describeError(error)
  return error instanceof Error && error.message ? error.message : "Image upload failed."
}

/**
 * Uploads one image through the media pipeline and resolves the ready public URL.
 * Pure orchestration: storage, lookups and error reporting are injected by the caller.
 */
export async function uploadEditorImage(
  file: File,
  deps: Pick<EditorImageDeps, "upload" | "resolveUrl">,
): Promise<{ url: string; alt: string }> {
  if (!isImageFile(file)) throw new Error("Only image files can be uploaded.")
  const mediaId = await deps.upload(file)
  const url = await deps.resolveUrl(mediaId)
  return { url, alt: imageAlt(file) }
}

function report(deps: EditorImageDeps, error: unknown): void {
  deps.onError(messageOf(error, deps))
}

/** TinyMCE `file_picker_callback`; passes the filename as alt text to the image dialog. */
export function createFilePickerCallback(
  deps: EditorImageDeps & { pickFile: () => Promise<File | null> },
): (callback: PickerCallback, value: string, meta?: { filetype?: string }) => Promise<void> {
  return async (callback, _value, meta) => {
    if (meta?.filetype && meta.filetype !== "image") return
    try {
      const file = await deps.pickFile()
      if (!file) return
      const { url, alt } = await uploadEditorImage(file, deps)
      callback(url, { alt })
    } catch (error) {
      report(deps, error)
    }
  }
}

function blobInfoFile(blobInfo: EditorBlobInfo): File {
  const blob = blobInfo.blob()
  const name = blobInfo.filename() || blobInfo.name?.() || "image"
  return new File([blob], name, { type: blob.type })
}

/** TinyMCE `images_upload_handler`; rejects with a readable message on failure. */
export function createImagesUploadHandler(deps: EditorImageDeps) {
  return async (blobInfo: EditorBlobInfo, progress: ProgressFn): Promise<string> => {
    try {
      const { url } = await uploadEditorImage(blobInfoFile(blobInfo), deps)
      progress(100)
      return url
    } catch (error) {
      report(deps, error)
      throw error instanceof Error ? error : new Error(messageOf(error, deps))
    }
  }
}
