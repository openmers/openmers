import { toast } from "@openmers/ui"
import { Editor } from "@tinymce/tinymce-react"
import { useMemo } from "react"
import { rpc } from "../lib/api"
import {
  createFilePickerCallback,
  createImagesUploadHandler,
  IMAGE_ACCEPT,
} from "../lib/richTextImageUpload"
import { uploadMedia } from "../lib/uploadMedia"
import "tinymce"
import "tinymce/icons/default/icons.js"
import "tinymce/models/dom/model.js"
import "tinymce/plugins/code/plugin.js"
import "tinymce/plugins/image/plugin.js"
import "tinymce/plugins/link/plugin.js"
import "tinymce/plugins/lists/plugin.js"
import "tinymce/plugins/media/plugin.js"
import "tinymce/plugins/table/plugin.js"
import "tinymce/skins/content/default/content.js"
import "tinymce/skins/ui/oxide/content.js"
import "tinymce/skins/ui/oxide/skin.js"
import "tinymce/themes/silver/theme.js"

export type RichTextEditorProps = {
  value: string
  onChange: (html: string) => void
  placeholder?: string
  disabled?: boolean
}

/** Newest media first; the just-confirmed image is on the first page. */
async function resolveImageUrl(mediaId: string): Promise<string> {
  const page = await rpc.admin.media.list({ limit: 50, mime: "image/" })
  const item = page.items.find((entry) => entry.id === mediaId)
  if (!item?.image?.url) throw new Error("Uploaded image is not available.")
  return item.image.url
}

function pickImageFile(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input")
    input.type = "file"
    input.accept = IMAGE_ACCEPT
    const done = (file: File | null) => resolve(file)
    input.addEventListener("change", () => done(input.files?.[0] ?? null), { once: true })
    input.addEventListener("cancel", () => done(null), { once: true })
    input.click()
  })
}

const describeError = (error: unknown) =>
  error instanceof Error && error.message ? error.message : "Image upload failed."

/** TinyMCE editor wrapper; loaded eagerly with the admin bundle. */
export function RichTextEditor({ value, onChange, placeholder, disabled }: RichTextEditorProps) {
  const init = useMemo(() => {
    const deps = {
      upload: (file: File) => uploadMedia(file, "public"),
      resolveUrl: resolveImageUrl,
      onError: (message: string) => toast.error(message),
      describeError,
    }
    return {
      promotion: false,
      branding: false,
      menubar: false,
      statusbar: false,
      skin: "oxide",
      content_css: "default",
      plugins: "link image media table lists code",
      toolbar:
        "blocks | bold italic underline forecolor | alignleft aligncenter alignright | link image media table | bullist numlist outdent indent | removeformat | code",
      toolbar_mode: "wrap" as const,
      min_height: 200,
      placeholder: placeholder ?? "",
      file_picker_callback: createFilePickerCallback({ ...deps, pickFile: pickImageFile }),
      images_upload_handler: createImagesUploadHandler(deps),
    }
  }, [placeholder])

  return (
    <Editor
      value={value}
      onEditorChange={(html) => onChange(html)}
      init={init}
      licenseKey="gpl"
      disabled={disabled}
    />
  )
}
