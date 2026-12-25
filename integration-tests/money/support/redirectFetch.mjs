// Loaded into the Node server under test: calls to other hosts go to the fake outside world.
const real = globalThis.fetch
globalThis.fetch = (input, init) => {
  const request = new Request(input, init)
  // the agent measurement (`integration-tests/agent`) talks to the model it measures
  const model = process.env.OPENMERS_LLM_BASE_URL
  if (model && request.url.startsWith(model)) return real(request)
  // the storefront in the same process asks its own API
  if (request.url.startsWith(`http://127.0.0.1:${process.env.PORT}/`)) return real(request)
  const headers = new Headers(request.headers)
  headers.set("x-outside-url", request.url)
  return real(`http://127.0.0.1:${process.env.OUTSIDE_PORT}/`, {
    method: request.method,
    headers,
    body: request.body,
    signal: request.signal,
    duplex: "half",
  })
}
