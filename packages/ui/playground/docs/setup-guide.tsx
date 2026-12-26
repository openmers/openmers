import { Button, SetupGuide } from "@openmers/ui"

export default function Example() {
  return (
    <SetupGuide
      title="Set up bookings"
      steps={[
        { id: "service", title: "Add a service", done: true },
        {
          id: "hours",
          title: "Set your hours",
          description: "Customers can book only inside them.",
          action: <Button size="small">Set hours</Button>,
          done: false,
        },
      ]}
    />
  )
}
