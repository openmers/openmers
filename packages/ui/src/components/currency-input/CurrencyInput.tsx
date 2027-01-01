import { type ChangeEvent, type ComponentProps, type FormEvent, useState } from "react"
import { cn } from "../../utils/cn"
import { NumberInput } from "../number-input"

type Props = Omit<ComponentProps<"input">, "size" | "prefix"> & {
  size?: "base" | "small"
  symbol: string
  code: string
  /** Without the minus and plus buttons, for a table. */
  plain?: boolean
}

export function CurrencyInput({
  symbol,
  code,
  "aria-invalid": ariaInvalid,
  onInvalid,
  onChange,
  className,
  ...rest
}: Props) {
  const [valid, setValid] = useState(true)

  function handleInvalid(event: FormEvent<HTMLInputElement>) {
    setValid(event.currentTarget.validity.valid)
    onInvalid?.(event)
  }

  // an edit clears the error from the last submit; the next submit re-checks validity
  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    setValid(true)
    onChange?.(event)
  }

  return (
    <NumberInput
      // room for the buttons and an amount such as 125000.00
      className={cn("min-w-40", className)}
      prefix={<span title={code}>{symbol}</span>}
      inputClassName="text-end"
      aria-invalid={ariaInvalid || !valid || undefined}
      onInvalid={handleInvalid}
      onChange={handleChange}
      {...rest}
    />
  )
}
