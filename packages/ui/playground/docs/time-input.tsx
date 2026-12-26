import { Time } from "@internationalized/date"
import { TimeInput } from "@openmers/ui"

export default function Example() {
  return <TimeInput defaultValue={new Time(14, 30)} />
}
