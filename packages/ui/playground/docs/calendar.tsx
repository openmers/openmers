import { Calendar, parseDate } from "@openmers/ui"

export default function Example() {
  return <Calendar defaultValue={parseDate("2027-03-12")} aria-label="Delivery date" />
}
