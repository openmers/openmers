// Loaded into the Node server under test: calls to other hosts go to the fake outside world.
const real = globalThis.fetch
globalThis.fetch = (input, init) => {
  const request = new Request(input, init)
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
