import { Button } from "@openmers/ui"

export default function Example() {
  return (
    <div className="flex items-center gap-2">
      <Button>Save</Button>
      <Button variant="secondary">Cancel</Button>
      <Button variant="danger">Delete</Button>
      <Button isLoading>Saving</Button>
    </div>
  )
}
