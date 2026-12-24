import type { ComponentProps } from "react"
import { Badge } from "../badge"

/** The state of a record. Same look as `Badge`; the name tells the reader what the label means. */
export function StatusBadge(props: ComponentProps<typeof Badge>) {
  return <Badge {...props} />
}
