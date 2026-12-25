import { expect, it, vi } from "vitest"
import { agentRuntimeFromEnv } from "./runtime"

it("asks a private model through the given fetch", async () => {
  const privateFetch = vi.fn<typeof fetch>(async () => new Response("data: [DONE]\n\n"))
  const runtime = agentRuntimeFromEnv(
    {
      OPENMERS_LLM_BASE_URL: "http://localhost:20128/v1",
      OPENMERS_LLM_API_KEY: "key",
      OPENMERS_LLM_MODEL: "model",
      OPENMERS_LLM_REASONING_EFFORT: "low",
    },
    { fetch: privateFetch },
  )
  const request = { system: "", messages: [], tools: [], effort: "low" as const }
  for await (const _ of runtime?.provider.stream(request) ?? []) {
    // read to the end
  }
  expect(privateFetch).toHaveBeenCalledWith(
    "http://localhost:20128/v1/chat/completions",
    expect.objectContaining({ headers: expect.objectContaining({ authorization: "Bearer key" }) }),
  )
})
