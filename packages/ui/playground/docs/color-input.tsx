import { ColorInput } from "@openmers/ui"
import { useState } from "react"

export default function Example() {
  const [color, setColor] = useState("#1a73e8")
  return <ColorInput aria-label="Color" value={color} fallback="#171717" onValueChange={setColor} />
}
