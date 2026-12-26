import { StatusBadge } from "@openmers/ui"

export default function Example() {
  return (
    <div className="flex gap-2">
      <StatusBadge color="green">Paid</StatusBadge>
      <StatusBadge color="red">Failed</StatusBadge>
    </div>
  )
}
