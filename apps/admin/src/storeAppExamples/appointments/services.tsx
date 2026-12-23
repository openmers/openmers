import { shop } from "@openmers/app"
import {
  Alert,
  Button,
  Container,
  Heading,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Text,
  toast,
} from "@openmers/ui"
import { type FormEvent, useEffect, useState } from "react"

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
const WEEK = [1, 2, 3, 4, 5, 6, 0]
/** Offered for a product that has no hours yet: working days. */
const USUAL = Object.fromEntries([1, 2, 3, 4, 5].map((day) => [day, ["09:00", "17:00"]]))

export type Service = {
  key: string
  data: { name: string; minutes: number; hours: Record<string, [string, string]>; closed: string[] }
}

/** Which products are sold with a time, how long it takes and when the shop is open for it. */
export function Services({
  services,
  onChange,
}: {
  services: Service[]
  onChange(): Promise<void>
}) {
  const [products, setProducts] = useState<{ id: string; name: string }[]>([])
  const [product, setProduct] = useState("")
  const [problem, setProblem] = useState<string>()
  useEffect(() => {
    shop
      .run("products")
      .then((found) => setProducts(found as typeof products))
      .catch((error: Error) => setProblem(error.message))
  }, [])
  const current = services.find(({ key }) => key === product)?.data

  async function send(input: object, done: string) {
    setProblem(undefined)
    try {
      await shop.run("save", { product, ...input })
      toast.success(done)
      await onChange()
    } catch (error) {
      setProblem((error as Error).message)
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const hours = Object.fromEntries(
      WEEK.map((day) => [day, [form.get(`from${day}`), form.get(`to${day}`)]] as const).filter(
        ([, [from, to]]) => from && to,
      ),
    )
    const closed = String(form.get("closed")).match(/\d{4}-\d\d-\d\d/g) ?? []
    return send({ minutes: Number(form.get("minutes")), hours, closed }, "Saved")
  }

  return (
    <Container className="flex flex-col gap-3">
      <Heading level="h2">Products sold with a time</Heading>
      <Text size="small">
        {services.length === 0
          ? "None yet. Pick a product; its page then asks for a time."
          : services.map(({ data }) => `${data.name} (${data.minutes} min)`).join(", ")}
      </Text>
      {problem ? <Alert variant="error">{problem}</Alert> : null}
      <div className="flex flex-col gap-1">
        <Label htmlFor="product">Product</Label>
        <Select value={product} onValueChange={setProduct}>
          <SelectTrigger id="product">
            <SelectValue placeholder="Pick a product" />
          </SelectTrigger>
          <SelectContent>
            {products.map(({ id, name }) => (
              <SelectItem key={id} value={id}>
                {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {product ? (
        <form key={product} onSubmit={save} className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <Label htmlFor="minutes">Length in minutes</Label>
            <Input
              id="minutes"
              name="minutes"
              type="number"
              min={5}
              max={720}
              defaultValue={current?.minutes ?? 60}
              required
            />
          </div>
          {WEEK.map((day) => (
            <div key={day} className="flex items-center gap-3">
              <Text className="w-28">{DAYS[day]}</Text>
              {(["from", "to"] as const).map((edge, i) => (
                <Input
                  key={edge}
                  name={`${edge}${day}`}
                  type="time"
                  aria-label={`${DAYS[day]} ${edge}`}
                  defaultValue={(current?.hours ?? USUAL)[day]?.[i] ?? ""}
                />
              ))}
            </div>
          ))}
          <div className="flex flex-col gap-1">
            <Label htmlFor="closed">Closed on (dates like 2027-01-01)</Label>
            <Input id="closed" name="closed" defaultValue={current?.closed.join(", ")} />
          </div>
          <div className="flex gap-2">
            <Button type="submit">Save</Button>
            {current ? (
              <Button
                type="button"
                variant="secondary"
                onClick={() => send({ remove: true }, "Removed")}
              >
                Sell without a time
              </Button>
            ) : null}
          </div>
        </form>
      ) : null}
    </Container>
  )
}
