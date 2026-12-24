import { shop } from "@openmers/app"
import {
  Alert,
  Button,
  Container,
  Heading,
  Input,
  Label,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  Text,
  toast,
} from "@openmers/ui"
import { type FormEvent, useEffect, useState } from "react"

type Rules = { spend: number; points: number; credit: number; currency: string }
type Card = { customer: string; name: string | null; points: number }

export default function Page() {
  const [rules, setRules] = useState<Rules>()
  const [cards, setCards] = useState<Card[]>()
  const [problem, setProblem] = useState<string>()
  useEffect(() => {
    const load = async () => {
      const [settings, found] = await Promise.all([shop.run("settings"), shop.run("cards")])
      setRules(settings as Rules)
      setCards(found as Card[])
    }
    load().catch((error: Error) => setProblem(error.message))
  }, [])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!rules) return
    const form = new FormData(event.currentTarget)
    const minor = (name: string) => Math.round(Number(form.get(name)) * unit(rules.currency))
    setProblem(undefined)
    try {
      await shop.run("save", {
        spend: minor("spend"),
        points: Number(form.get("points")),
        credit: minor("credit"),
      })
      toast.success("Saved")
    } catch (error) {
      setProblem((error as Error).message)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {problem ? <Alert variant="error">{problem}</Alert> : null}
      <Container className="flex flex-col gap-3">
        <Heading level="h1">Loyalty points</Heading>
        <Text size="small">
          Customers earn points when an order is completed and lose them again when it is refunded.
          They see them at /apps/ and this app's name in the shop.
        </Text>
        {rules ? (
          <form onSubmit={save} className="flex flex-col gap-3">
            {(
              [
                [
                  "spend",
                  `Money for 1 point (${rules.currency})`,
                  rules.spend / unit(rules.currency),
                ],
                ["points", "Points a customer turns in at once", rules.points],
                [
                  "credit",
                  `Store credit they get for them (${rules.currency})`,
                  rules.credit / unit(rules.currency),
                ],
              ] as const
            ).map(([name, label, value]) => (
              <div key={name} className="flex flex-col gap-1">
                <Label htmlFor={name}>{label}</Label>
                <Input
                  id={name}
                  name={name}
                  type="number"
                  min={0}
                  step="any"
                  defaultValue={value}
                  required
                />
              </div>
            ))}
            <div>
              <Button type="submit">Save</Button>
            </div>
          </form>
        ) : null}
      </Container>
      <Container className="flex flex-col gap-3">
        <Heading level="h2">Customers</Heading>
        {cards?.length === 0 ? <Text>Nobody has points yet.</Text> : null}
        {cards && cards.length > 0 ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHeaderCell>Customer</TableHeaderCell>
                <TableHeaderCell className="text-right">Points</TableHeaderCell>
              </TableRow>
            </TableHeader>
            <TableBody>
              {cards.map(({ customer, name, points }) => (
                <TableRow key={customer}>
                  <TableCell>{name ?? customer}</TableCell>
                  <TableCell className="text-right">{points}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : null}
      </Container>
    </div>
  )
}

/** Minor units in one unit of the currency, e.g. 100 for TRY and 1 for JPY. */
function unit(currency: string): number {
  const format = new Intl.NumberFormat("en", { style: "currency", currency })
  return 10 ** (format.resolvedOptions().maximumFractionDigits ?? 2)
}
