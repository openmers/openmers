import { expect, it } from "vitest"
import { uploadAddress } from "./uploadMedia"

it("sends an upload to the address the admin is open on, except to outside storage", () => {
  const own = "/storage/public/media/a.png?expires=1&sig=ab"
  expect(uploadAddress(`https://api.example.com${own}`)).toBe(own)
  const outside = "https://bucket.example.com/storage/public/a.png?X-Amz-Signature=ab"
  expect(uploadAddress(outside)).toBe(outside)
})
