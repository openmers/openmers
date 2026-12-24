import { Eye, EyeOff, Search } from "lucide-react"
import { type ComponentProps, useState } from "react"
import { Input as BaseInput } from "../../ui/input"
import { cn } from "../../utils/cn"
import { IconButton } from "../icon-button"

type Props = Omit<ComponentProps<"input">, "size"> & { size?: "base" | "small" }

export function Input({ className, type, size = "base", ...rest }: Props) {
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
          isSearch && "pl-8.5",
          isPassword && "pr-8.5",
          className,
        )}
        {...rest}
      />
      {isSearch ? (
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-2.5 my-auto size-4 text-muted-foreground"
        />
      ) : null}
      {isPassword ? (
        <IconButton
          type="button"
          size="xsmall"
          variant="transparent"
          className="absolute inset-y-0 right-1 my-auto"
          aria-label={shown ? "Hide password" : "Show password"}
          onClick={() => setShown(!shown)}
        >
          {shown ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
        </IconButton>
      ) : null}
    </div>
  )
}
