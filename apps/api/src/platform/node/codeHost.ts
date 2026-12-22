import { CODE_COMPATIBILITY_DATE } from "../code/loadedCode"

/**
 * Files for the `workerd` process that holds loaded code. Both directions are Unix sockets in one private
 * directory: `in.sock` takes runs, `store.sock` answers the code's shop calls. No network is configured.
 */
export const CODE_HOST_CONFIG = `using Workerd = import "/workerd/workerd.capnp";
const config :Workerd.Config = (
  v8Flags = ["--max-old-space-size=256"],
  services = [
    (name = "main", worker = .host),
    (name = "internet", network = (allow = [])),
    (name = "store", external = (address = "unix:store.sock", http = ())),
  ],
  sockets = [(name = "in", address = "unix:in.sock", http = (), service = "main")],
);
const host :Workerd.Worker = (
  modules = [(name = "host.js", esModule = embed "host.js")],
  compatibilityDate = "${CODE_COMPATIBILITY_DATE}",
  bindings = [(name = "LOADER", workerLoader = ()), (name = "STORE", service = "store")],
  globalOutbound = "store",
);
`

export const CODE_HOST_SOURCE = `export default {
  async fetch(request, env) {
    if (request.method === "GET") return new Response("ready")
    const { run, code, input } = await request.json()
    const worker = env.LOADER.get(code.id, () => ({
      compatibilityDate: ${JSON.stringify(CODE_COMPATIBILITY_DATE)},
      mainModule: code.mainModule,
      modules: code.modules,
      env: {},
      globalOutbound: null,
    }))
    const call = async (path, value) => {
      const reply = await env.STORE.fetch("http://store/", { method: "POST", body: JSON.stringify({ run, path, input: value }) })
      return reply.text()
    }
    try {
      return new Response(await worker.getEntrypoint().run(input, call))
    } catch (error) {
      return new Response(JSON.stringify({ ok: false, error: "FAILED", message: String(error?.message ?? error), logs: [] }))
    }
  },
}
`
