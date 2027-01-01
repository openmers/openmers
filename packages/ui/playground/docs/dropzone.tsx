import { Dropzone, DropzoneAction, DropzoneHint } from "@openmers/ui"
import { useState } from "react"

export default function Example() {
  const [names, setNames] = useState<string[]>([])
  return (
    <Dropzone accept="image/*" onFiles={(files) => setNames(files.map((file) => file.name))}>
      <DropzoneAction />
      <DropzoneHint>{names.join(", ") || "Drop pictures here or click to browse"}</DropzoneHint>
    </Dropzone>
  )
}
