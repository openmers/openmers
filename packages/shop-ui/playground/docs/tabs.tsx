import { Tabs, TabsContent, TabsList, TabsTrigger } from "@openmers/shop-ui"

export default function Example() {
  return (
    <Tabs defaultValue="reviews">
      <TabsList>
        <TabsTrigger value="reviews">Reviews</TabsTrigger>
        <TabsTrigger value="questions">Questions</TabsTrigger>
      </TabsList>
      <TabsContent value="reviews">4.8 out of 5</TabsContent>
      <TabsContent value="questions">No questions yet</TabsContent>
    </Tabs>
  )
}
