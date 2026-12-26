import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@openmers/shop-ui"

export default function Example() {
  return (
    <Card className="w-72">
      <CardHeader>
        <CardTitle>Your points</CardTitle>
        <CardDescription>1 point for each euro</CardDescription>
      </CardHeader>
      <CardContent>120 points</CardContent>
      <CardFooter>
        <Button size="sm">Use them</Button>
      </CardFooter>
    </Card>
  )
}
