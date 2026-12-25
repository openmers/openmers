import { shop } from "@openmers/app"
import { Alert } from "@openmers/ui"
import { useEffect, useState } from "react"

export default function Note() {
  const [text, setText] = useState("")
  useEffect(() => {
    // a visitor who cannot see the note can still buy
    shop
      .run("read")
      .then((saved) => setText(saved as string))
      .catch(() => undefined)
  }, [])
  return text ? <Alert variant="info">{text}</Alert> : null
}
