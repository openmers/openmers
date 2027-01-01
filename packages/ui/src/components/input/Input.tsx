import { Eye, EyeOff, Search } from "lucide-react"
import { type ComponentProps, useState } from "react"
import { m } from "../../paraglide/messages.js"
import { Input as BaseInput } from "../../ui/input"
import { InputGroup, InputGroupAddon, InputGroupInput } from "../../ui/input-group"
import { cn } from "../../utils/cn"
import { IconButton } from "../icon-button"
import { NumberInput } from "../number-input"

type Props = Omit<ComponentProps<"input">, "size"> & {
  size?: "base" | "small"
  /** Stands fixed before what is typed: `products/`. Only for text. */
  before?: string
}

/** A code made of digits is not a number: give it `type="text"` with its `inputMode`. */
const isNumber = ({ type, inputMode }: Props) =>
  type === "number" || (!type && (inputMode === "numeric" || inputMode === "decimal"))

export function Input(props: Props) {
  const { before, ...rest } = props
  if (before) {
    const { size: _, ...field } = rest
    return (
      <InputGroup>
        <InputGroupAddon className="pe-0">{before}</InputGroupAddon>
        <InputGroupInput className="ps-0!" {...field} />
      </InputGroup>
    )
  }
  return isNumber(rest) ? <NumberInput {...rest} /> : <TextInput {...rest} />
}

function TextInput({ className, type, size = "base", ...rest }: Props) {
  const [shown, setShown] = useState(false)
  const isPassword = type === "password"
  const isSearch = type === "search"
  return (
    <div className="relative">
      <BaseInput
        type={isPassword && shown ? "text" : type}
        className={cn(
          "user-invalid:shadow-(--elevation-input-error)",
          size === "small" && "h-7",
          isSearch && "ps-8.5",
          isPassword && "pe-8.5",
          className,
        )}
        {...rest}
      />
      {isSearch ? (
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 start-2.5 my-auto size-4 text-muted-foreground"
        />
      ) : null}
      {isPassword ? (
        <IconButton
          type="button"
          size="xsmall"
          variant="transparent"
          className="absolute inset-y-0 end-1 my-auto"
          aria-label={shown ? m.hide_password() : m.show_password()}
          onClick={() => setShown(!shown)}
        >
          {shown ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
        </IconButton>
      ) : null}
    </div>
  )
}
