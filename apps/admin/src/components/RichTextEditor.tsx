import { Editor } from "@tinymce/tinymce-react"
import { useMemo } from "react"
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

/** TinyMCE editor wrapper; loaded eagerly with the admin bundle. */
export function RichTextEditor({ value, onChange, placeholder, disabled }: RichTextEditorProps) {
  const init = useMemo(
    () => ({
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
    }),
    [placeholder],
  )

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
