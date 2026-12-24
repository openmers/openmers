import { type ComponentProps, useState } from "react"
import { Checkbox as BaseCheckbox } from "../../ui/checkbox"

type Props = Omit<
  ComponentProps<typeof BaseCheckbox>,
  "checked" | "defaultChecked" | "onCheckedChange"
> & {
  checked?: boolean
  defaultChecked?: boolean
  /** Controlled by the consumer: clear it in `onCheckedChange` once the user picks a value. */
  indeterminate?: boolean
  onCheckedChange?: (checked: boolean) => void
}

export function Checkbox({
  checked,
  defaultChecked = false,
  indeterminate = false,
  onCheckedChange,
  ...rest
}: Props) {
  const [innerChecked, setInnerChecked] = useState(defaultChecked)
  return (
    <BaseCheckbox
      checked={indeterminate ? "indeterminate" : (checked ?? innerChecked)}
      onCheckedChange={(value) => {
        const next = value === true
        setInnerChecked(next)
        onCheckedChange?.(next)
      }}
      {...rest}
    />
  )
}
