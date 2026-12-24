import { RadioGroup as RadioGroupPrimitive } from "radix-ui"
import type * as React from "react"
import { cn } from "../utils/cn"

function RadioGroup({
  className,
  ...props
}: React.ComponentProps<typeof RadioGroupPrimitive.Root>) {
  return (
    <RadioGroupPrimitive.Root
      data-slot="radio-group"
      className={cn("grid w-full gap-2", className)}
      {...props}
    />
  )
}

function RadioGroupItem({
  className,
  ...props
}: React.ComponentProps<typeof RadioGroupPrimitive.Item>) {
  return (
    <RadioGroupPrimitive.Item
      data-slot="radio-group-item"
      className={cn(
        "group/radio-group-item peer relative grid size-4 shrink-0 place-items-center rounded-full bg-card shadow-(--elevation-choice) transition-[background-color,box-shadow] duration-100 ease-(--ease-swift) after:absolute after:-inset-2 data-unchecked:hover:bg-muted outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring focus-visible:outline-solid disabled:cursor-not-allowed disabled:bg-neutral disabled:shadow-none aria-invalid:shadow-(--elevation-input-error) data-checked:bg-primary data-checked:shadow-(--elevation-choice-checked) data-checked:disabled:bg-disabled",
        className,
      )}
      {...props}
    >
      <RadioGroupPrimitive.Indicator
        data-slot="radio-group-indicator"
        className="size-2 rounded-full bg-primary-foreground duration-100 data-checked:animate-in data-checked:zoom-in-50"
      />
    </RadioGroupPrimitive.Item>
  )
}

export { RadioGroup, RadioGroupItem }
