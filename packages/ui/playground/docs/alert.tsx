import { Alert } from "@openmers/ui"

export default function Example() {
  return (
    <div className="flex flex-col gap-3">
      <Alert variant="success">The prices are saved.</Alert>
      <Alert variant="error" dismissible>
        The file has no column named SKU.
      </Alert>
    </div>
  )
}
