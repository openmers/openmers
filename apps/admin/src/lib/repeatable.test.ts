import { expect, it, vi } from "vitest"
import { RpcError } from "./api"
import { repeatable } from "./repeatable"

it("repeats an unanswered request, not a refused one", async () => {
  const flaky = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue("done")
  expect(await repeatable(flaky, [0, 0])).toBe("done")

  const down = vi.fn().mockRejectedValue(new Error("offline"))
  await expect(repeatable(down, [0, 0])).rejects.toThrow("offline")
  expect(down).toHaveBeenCalledTimes(3)

  const refused = vi.fn().mockRejectedValue(new RpcError("FORBIDDEN"))
  await expect(repeatable(refused, [0, 0])).rejects.toThrow()
  expect(refused).toHaveBeenCalledTimes(1)
})
