import { toast } from "@openmers/ui"
import { Editor } from "@tinymce/tinymce-react"
import { useMemo, useRef } from "react"
import type { Editor as TinyEditor } from "tinymce"
import {
  createFilePickerCallback,
  createImagesUploadHandler,
  IMAGE_ACCEPT,
} from "../lib/richTextImageUpload"
import { resolveImageUrl, uploadMedia } from "../lib/uploadMedia"
import { VariableList } from "./VariableList"
import { type TextVariable, withChips, withoutChips } from "./variableChips"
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
  /** `{{variables}}` the text may hold; they show as blocks and are offered on typing @. */
  variables?: readonly TextVariable[]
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

// The text lives in a frame the admin stylesheet does not reach.
const CHIP_STYLE =
  "[data-variable]{background:ButtonFace;color:ButtonText;border-radius:4px;padding:1px 6px;white-space:nowrap}"

/** Blocks on the screen, `{{names}}` in everything that is read from or given to the editor. */
function setupVariables(editor: TinyEditor, variables: readonly TextVariable[]) {
  editor.on("BeforeSetContent", (event) => {
    event.content = withChips(event.content, variables)
  })
  editor.on("GetContent", (event) => {
    if (typeof event.content === "string") event.content = withoutChips(event.content)
  })
  editor.ui.registry.addAutocompleter("variables", {
    trigger: "@",
    minChars: 0,
    columns: 1,
    fetch: async (pattern) =>
      variables
        .filter(({ label }) => label.toLowerCase().includes(pattern.toLowerCase()))
        .map(({ name, label }) => ({ type: "autocompleteitem", value: name, text: label })),
    onAction: (api, range, name) => {
      editor.selection.setRng(range)
      editor.insertContent(`{{${name}}}`)
      api.hide()
    },
  })
}

/** TinyMCE editor wrapper; loaded eagerly with the admin bundle. */
export function RichTextEditor({
  value,
  onChange,
  placeholder,
  disabled,
  variables,
}: RichTextEditorProps) {
  const editor = useRef<TinyEditor | null>(null)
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
      // else "/c/coffee" is rewritten against the admin page's address and is dead in the shop
      convert_urls: false,
      plugins: "link image media table lists code",
      toolbar:
        "blocks | bold italic underline forecolor | alignleft aligncenter alignright | link image media table | bullist numlist outdent indent | removeformat | code",
      toolbar_mode: "wrap" as const,
      min_height: 200,
      placeholder: placeholder ?? "",
      file_picker_callback: createFilePickerCallback({ ...deps, pickFile: pickImageFile }),
      images_upload_handler: createImagesUploadHandler(deps),
      ...(variables
        ? {
            content_style: CHIP_STYLE,
            setup: (instance: TinyEditor) => setupVariables(instance, variables),
          }
        : {}),
    }
  }, [placeholder, variables])

  const field = (
    <Editor
      value={value}
      onInit={(_, instance) => {
        editor.current = instance
      }}
      onEditorChange={(html) => onChange(html)}
      init={init}
      licenseKey="gpl"
      disabled={disabled}
    />
  )
  if (!variables || disabled) return field
  return (
    <div className="flex flex-col gap-2">
      <VariableList
        variables={variables}
        onPick={(name) => {
          editor.current?.focus()
          editor.current?.insertContent(`{{${name}}}`)
        }}
      />
      {field}
    </div>
  )
}
