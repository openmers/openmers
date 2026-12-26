import { shop } from "@openmers/app"
import {
  Badge,
  Container,
  Heading,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  Text,
} from "@openmers/ui"
import { useState } from "react"
import type { Overview } from "../functions/overview"
import { Services } from "./services"

export default function Page({ loaded }: { loaded: Overview }) {
  const [{ bookings, services, products }, setOverview] = useState(loaded)
  const reload = async () => setOverview(await shop.run<Overview>("overview"))

  return (
    <div className="flex flex-col gap-4">
      <Container className="flex flex-col gap-3">
        <Heading level="h1">Appointments</Heading>
        {bookings.length === 0 ? <Text>No appointments yet.</Text> : null}
        {bookings.length > 0 ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHeaderCell>When</TableHeaderCell>
                <TableHeaderCell>What</TableHeaderCell>
                <TableHeaderCell>Who</TableHeaderCell>
                <TableHeaderCell>Order</TableHeaderCell>
              </TableRow>
            </TableHeader>
            <TableBody>
              {bookings.map((booking) => (
                <TableRow key={booking.number}>
                  <TableCell>
                    {booking.start}{" "}
                    {booking.clash ? <Badge color="red">Booked twice, please call</Badge> : null}
                  </TableCell>
                  <TableCell>{booking.service}</TableCell>
                  <TableCell>{[booking.name, booking.phone].filter(Boolean).join(", ")}</TableCell>
                  <TableCell>{booking.number}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : null}
      </Container>
      <Services services={services} products={products} onChange={reload} />
    </div>
  )
}
