import { Toaster, toast } from "@openmers/ui"
import { useEffect } from "react"

export default function Example() {
  useEffect(() => {
    toast.success("Saved", { description: "The shop shows it in a moment.", duration: 60_000 })
  }, [])
  return <Toaster />
}
