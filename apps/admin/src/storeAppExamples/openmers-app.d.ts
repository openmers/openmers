/** What the frame gives a page of an app (`src/appFrame/shop.ts`). */
declare module "@openmers/app" {
  export const shop: typeof import("../appFrame/shop").shop
  export type ShopItem = import("../appFrame/shop").ShopItem
}
