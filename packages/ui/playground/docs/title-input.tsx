import { TitleInput } from "@openmers/ui"
import { useState } from "react"

export default function Example() {
  const [name, setName] = useState("Stoneware mug")
  return (
    <TitleInput
      aria-label="Title"
      placeholder="Add a title"
      value={name}
      onChange={(event) => setName(event.target.value)}
    />
  )
}
