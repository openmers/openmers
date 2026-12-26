import { Tabs, TabsContent, TabsList, TabsTrigger } from "@openmers/ui"

export default function Example() {
  return (
    <Tabs defaultValue="open">
      <TabsList>
        <TabsTrigger value="open">Open</TabsTrigger>
        <TabsTrigger value="done">Done</TabsTrigger>
      </TabsList>
      <TabsContent value="open">12 orders to pack</TabsContent>
      <TabsContent value="done">Nothing yet</TabsContent>
    </Tabs>
  )
}
