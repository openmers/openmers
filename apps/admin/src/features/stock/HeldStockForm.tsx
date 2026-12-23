import { Alert, Button, Hint, Input, Label, toast } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { ChoiceField } from "../../components/ChoiceField"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import type { StockLevel } from "./stockForm"

const PARTS = [
  { key: "safety", label: "Safety buffer" },
  { key: "damaged", label: "Damaged" },
  { key: "quality", label: "Quality control" },
] as const

type Values = Record<(typeof PARTS)[number]["key"] | "bin", string>

const COUNT = /^\d{1,9}$/

const valuesOf = (level: StockLevel): Values => ({
  safety: String(level.safety),
  damaged: String(level.damaged),
  quality: String(level.quality),
  bin: level.bin ?? "",
})

/** Units kept out of sale at one location, and the shelf the variant sits on. */
export function HeldStockForm({
  variantPublicId,
  levels,
  nameOf,
}: {
  variantPublicId: string
  levels: StockLevel[]
  nameOf: (location: string) => string
}) {
  const [location, setLocation] = useState("")
  const level = levels.find((item) => item.location === location) ?? levels[0]
  if (!level) return null
  return (
    <div className="flex flex-col gap-3">
      <ChoiceField
        id="held-location"
        label="Location of held stock"
        value={level.location}
        options={levels.map((item) => ({ value: item.location, label: nameOf(item.location) }))}
        disabled={false}
        onChange={setLocation}
      />
      <HeldFields key={level.location} variantPublicId={variantPublicId} level={level} />
    </div>
  )
}

function HeldFields({ variantPublicId, level }: { variantPublicId: string; level: StockLevel }) {
  const queryClient = useQueryClient()
  // only typed fields are kept here, so a refetch shows the new numbers of the others
  const [typed, setTyped] = useState<Partial<Values>>({})
  const values = { ...valuesOf(level), ...typed }
  const save = useMutation({
    mutationFn: () =>
      rpc.admin.stock.levels.set({
        variantPublicId,
        locationPublicId: level.location,
        safety: Number(values.safety),
        damaged: Number(values.damaged),
        quality: Number(values.quality),
        bin: values.bin.trim() || null,
      }),
    onSuccess: async () => {
      toast.success("Stock saved")
      await queryClient.invalidateQueries({ queryKey: rpc.admin.stock.levels.key() })
      setTyped({})
    },
  })
  const valid = PARTS.every(({ key }) => COUNT.test(values[key].trim()))

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (valid) save.mutate()
  }

  return (
    <form className="flex flex-col gap-3" onSubmit={submit} noValidate>
      {save.error ? <Alert variant="error">{toApiError(save.error).message}</Alert> : null}
      <div className="grid gap-3 sm:grid-cols-4">
        {PARTS.map(({ key, label }) => (
          <div key={key} className="flex flex-col gap-1">
            <Label htmlFor={`held-${key}`}>{label}</Label>
            <Input
              id={`held-${key}`}
              inputMode="numeric"
              value={values[key]}
              aria-invalid={COUNT.test(values[key].trim()) ? undefined : true}
              onChange={(event) => setTyped({ ...typed, [key]: event.target.value })}
            />
          </div>
        ))}
        <div className="flex flex-col gap-1">
          <Label htmlFor="held-bin">Shelf or bin</Label>
          <Input
            id="held-bin"
            value={values.bin}
            maxLength={60}
            placeholder="A-12"
            onChange={(event) => setTyped({ ...typed, bin: event.target.value })}
          />
        </div>
      </div>
      <Hint>These units stay on hand but cannot be sold.</Hint>
      <div>
        <Button
          type="submit"
          isLoading={save.isPending}
          disabled={!valid || Object.keys(typed).length === 0}
        >
          Save held stock
        </Button>
      </div>
    </form>
  )
}
