import { Alert, AlertDescription, AlertTitle } from "@openmers/shop-ui"

export default function Example() {
  return (
    <Alert>
      <AlertTitle>Ordered before noon, shipped today</AlertTitle>
      <AlertDescription>Orders after that leave the next working day.</AlertDescription>
    </Alert>
  )
}
