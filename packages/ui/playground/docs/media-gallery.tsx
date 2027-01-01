import { MediaGallery } from "@openmers/ui"
import { useState } from "react"

const picture = (color: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="${color}"/></svg>`)}`

export default function Example() {
  const [items, setItems] = useState(
    Object.entries({ Green: "#a7d7b5", Blue: "#a9cdf0", Sand: "#ead9b5" }).map(([name, color]) => ({
      id: name,
      alt: name,
      src: picture(color),
    })),
  )
  return (
    <MediaGallery
      items={items}
      onItemsChange={setItems}
      onAdd={(files) =>
        setItems([
          ...items,
          ...files.map((file) => ({
            id: file.name,
            alt: file.name,
            src: URL.createObjectURL(file),
          })),
        ])
      }
    />
  )
}
