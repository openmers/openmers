import type { ObjectStorage } from "../platform/cloudflare/sqlStorage"

/**
 * The admin chat on Workers. A turn takes minutes and streams to other requests of the browser, but a
 * Worker request ends seconds after its response and shares no memory with the next one. So every
 * request that starts or follows a turn goes to one Durable Object per chat session, which serves it
 * with the same app as the Worker: the loop and its in-process event bus then work as they do on Node.
 *
 * The object keeps nothing (messages are in the database); during a trial of an app draft its own database
 * holds a copy of the shop. Its alarm only holds the instance in
 * memory while a turn runs and nobody watches, up to the runtime's 15 minutes.
 */
type RoomStub = { fetch(request: Request): Promise<Response> }

/** The Durable Object namespace binding; only the members used here. */
export type RoomNamespace = { idFromName(name: string): unknown; get(id: unknown): RoomStub }

export type RoomState = {
  storage: { setAlarm(time: number): Promise<void> } & Partial<ObjectStorage>
  waitUntil(promise: Promise<unknown>): void
}

/** Told about each background turn that must outlive the request that started it. */
export type KeepAlive = (turn: Promise<unknown>) => void

type Serve<Env> = (
  request: Request,
  env: Env,
  ctx: RoomState,
  keepAlive: KeepAlive,
) => Promise<Response>

const ROOM_PATH = /^\/rpc\/admin\/agent\/(?:send|approve|events)$/
/** Needs a database of its own for the trial copy of the shop (`platform/cloudflare/copies.ts`). */
const TRIAL_PATH = "/rpc/admin/storeApps/drafts/rehearse"

/** The object that must answer this request, or `null` for one the Worker answers itself. */
export async function roomFor(request: Request, rooms?: RoomNamespace): Promise<RoomStub | null> {
  if (!rooms || request.method !== "POST") return null
  const { pathname } = new URL(request.url)
  const trial = pathname === TRIAL_PATH
  if (!trial && !ROOM_PATH.test(pathname)) return null
  const body = (await request
    .clone()
    .json()
    .catch(() => null)) as { sessionId?: unknown; id?: unknown } | null
  // without an id the app answers with its own validation error
  const name = trial ? body?.id : body?.sessionId
  if (typeof name !== "string") return null
  return rooms.get(rooms.idFromName(trial ? `trial:${name}` : name))
}

export function agentRoom<Env>(serve: Serve<Env>) {
  return class AgentRoom {
    readonly turns = new Set<Promise<unknown>>()

    constructor(
      readonly state: RoomState,
      readonly env: Env,
    ) {}

    fetch(request: Request): Promise<Response> {
      return serve(request, this.env, this.state, (turn) => {
        this.turns.add(turn)
        const end = () => this.turns.delete(turn)
        turn.then(end, end)
        this.state.waitUntil(this.state.storage.setAlarm(Date.now()))
      })
    }

    async alarm(): Promise<void> {
      await Promise.allSettled(this.turns)
    }
  }
}
