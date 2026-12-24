import { shop } from "@openmers/app"
import {
  Alert,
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
import { useCallback, useEffect, useState } from "react"
import { type Service, Services } from "./services"

type Booking = {
  start: string
  service: string
  number: string
  name: string | null
  phone: string | null
  clash: boolean
}

export default function Page() {
  const [bookings, setBookings] = useState<Booking[]>()
  const [services, setServices] = useState<Service[]>([])
  const [problem, setProblem] = useState<string>()
  const load = useCallback(async () => {
    const [booked, offered] = await Promise.all([shop.run("bookings"), shop.run("services")])
    setBookings(booked as Booking[])
    setServices(offered as Service[])
  }, [])
  useEffect(() => {
    load().catch((error: Error) => setProblem(error.message))
  }, [load])

  return (
    <div className="flex flex-col gap-4">
      {problem ? <Alert variant="error">{problem}</Alert> : null}
      <Container className="flex flex-col gap-3">
        <Heading level="h1">Appointments</Heading>
        {!bookings && !problem ? <Text>Loading…</Text> : null}
        {bookings?.length === 0 ? <Text>No appointments yet.</Text> : null}
        {bookings && bookings.length > 0 ? (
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
      <Services services={services} onChange={load} />
    </div>
  )
}
