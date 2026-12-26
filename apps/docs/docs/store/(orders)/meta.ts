import { defineMeta } from "blume"

export default defineMeta({
  title: "Orders",
  icon: "shopping-cart",
  collapsed: false,
  pages: ["orders", "order-changes", "draft-orders", "returns"],
})
