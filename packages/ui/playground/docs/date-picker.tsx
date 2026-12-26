import { DatePicker, parseDate } from "@openmers/ui"

export default function Example() {
  return <DatePicker defaultValue={parseDate("2027-03-12")} />
}
