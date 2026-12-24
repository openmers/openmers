import { RadioGroup as RadioGroupPrimitive } from "radix-ui"
import { type ComponentProps, useId } from "react"
import { cn } from "../../utils/cn"

export { RadioGroup, RadioGroupItem } from "../../ui/radio-group"

export function RadioGroupChoiceBox({
  className,
  id,
  label,
  description,
  ...rest
}: Omit<ComponentProps<typeof RadioGroupPrimitive.Item>, "children"> & {
  label: string
  description: string
}) {
  const generatedId = useId()
  const boxId = id ?? generatedId
  const descriptionId = `${boxId}-description`
  return (
    <RadioGroupPrimitive.Item
      className={cn(
        "group squircle flex items-start gap-2 rounded-xl p-3 text-start shadow-(--elevation-input) transition-shadow outline-none hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring focus-visible:outline-solid disabled:cursor-not-allowed disabled:text-disabled-foreground data-checked:bg-muted data-checked:shadow-[0_0_0_1.5px_var(--primary)]",
        className,
      )}
      id={boxId}
      aria-describedby={descriptionId}
      {...rest}
    >
      <span className="my-0.5 grid size-4 shrink-0 place-items-center rounded-full bg-card shadow-(--elevation-choice) group-data-checked:bg-primary group-data-checked:shadow-(--elevation-choice-checked)">
        <RadioGroupPrimitive.Indicator className="size-2 rounded-full bg-primary-foreground" />
      </span>
      <div className="flex flex-col items-start">
        <span className="text-sm font-medium">{label}</span>
        <span
          className="text-start text-xs text-muted-foreground group-disabled:text-disabled-foreground"
          id={descriptionId}
        >
          {description}
        </span>
      </div>
    </RadioGroupPrimitive.Item>
  )
}
