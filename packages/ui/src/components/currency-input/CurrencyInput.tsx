import { type ChangeEvent, type ComponentProps, type FormEvent, useState } from "react"
import { InputGroup, InputGroupAddon, InputGroupInput } from "../../ui/input-group"
import { cn } from "../../utils/cn"

type Props = Omit<ComponentProps<"input">, "size" | "prefix"> & {
  size?: "base" | "small"
  symbol: string
  code: string
}

export function CurrencyInput({
  size = "base",
  symbol,
  code,
  disabled,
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
    <InputGroup className={cn(size === "small" && "h-7", className)}>
      <InputGroupAddon role="presentation" className="uppercase">
        {code}
      </InputGroupAddon>
      <InputGroupInput
        className="text-right"
        disabled={disabled}
        aria-invalid={ariaInvalid || !valid || undefined}
        onInvalid={handleInvalid}
        onChange={handleChange}
        {...rest}
      />
      {symbol === code ? null : (
        <InputGroupAddon role="presentation" align="inline-end">
          {symbol}
        </InputGroupAddon>
      )}
    </InputGroup>
  )
}
