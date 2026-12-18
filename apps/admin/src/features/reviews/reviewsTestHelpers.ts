import { me } from "../../test/http"

export const row = {
  id: "rev_1",
  productId: "prod_1",
  rating: 5,
  title: "Lovely",
  body: "Exactly as described.",
  displayName: "Ada",
  status: "pending",
  verifiedPurchase: true,
  locale: "en",
  source: "storefront",
  createdAt: 1_700_000_000_000,
  updatedAt: 1_700_000_000_000,
  reply: null,
}

export function base(permissions: string[], globalPermissions?: string[]) {
  return {
    "admin.me": me(permissions, globalPermissions),
    "admin.reviews.settings.get": () => ({ enabled: false }),
    "admin.reviews.settings.update": (input: unknown) => ({
      enabled: (input as { enabled: boolean }).enabled,
    }),
    "admin.reviews.list": () => ({ items: [row], nextCursor: null }),
    "admin.reviews.moderate": (input: unknown) => ({
      ...(input as { id: string; status: string }),
      changed: true,
    }),
    "admin.reviews.reply": (input: unknown) => ({
      id: (input as { id: string }).id,
      reply: (input as { body: string }).body
        ? { body: (input as { body: string }).body, repliedAt: 1_700_000_000_000 }
        : null,
      changed: true,
    }),
  }
}
