import type { ReactNode } from "react"
import createReconciler from "react-reconciler"
import {
  ConcurrentRoot,
  DefaultEventPriority,
  DiscreteEventPriority,
  NoEventPriority,
} from "react-reconciler/constants"

/** An element as React keeps it here, where there is no document. */
export type Instance = {
  id: number
  type: string
  props: Record<string, unknown>
  children: (Instance | TextInstance)[]
  hidden: boolean
}
export type TextInstance = { text: string; hidden: boolean }
export type Root = { children: (Instance | TextInstance)[]; committed(): void; lastId: number }

let priority: number = NoEventPriority
const nothing = () => undefined

type Parent = { children: (Instance | TextInstance)[] }
function put(parent: Parent, child: Instance | TextInstance, before?: Instance | TextInstance) {
  take(parent, child)
  const at = before ? parent.children.indexOf(before) : parent.children.length
  parent.children.splice(at, 0, child)
}
function take(parent: Parent, child: Instance | TextInstance) {
  const at = parent.children.indexOf(child)
  if (at >= 0) parent.children.splice(at, 1)
}

/** What a `ref` gets: there is no element to reach into. */
const publicInstance = ({
  id,
  type,
}: Instance | (TextInstance & { id?: number; type?: string })) => ({
  id,
  type,
})

const host = {
  supportsMutation: true,
  supportsPersistence: false,
  supportsHydration: false,
  isPrimaryRenderer: true,
  warnsIfNotActing: false,
  supportsMicrotasks: true,
  scheduleMicrotask: queueMicrotask,
  scheduleTimeout: setTimeout,
  cancelTimeout: clearTimeout,
  noTimeout: -1,
  getRootHostContext: () => ({}),
  getChildHostContext: (context: unknown) => context,
  shouldSetTextContent: () => false,
  createInstance(type: string, props: Record<string, unknown>, root: Root): Instance {
    root.lastId += 1
    return { id: root.lastId, type, props, children: [], hidden: false }
  },
  createTextInstance: (text: string): TextInstance => ({ text, hidden: false }),
  appendInitialChild: put,
  finalizeInitialChildren: () => false,
  prepareForCommit: () => null,
  resetAfterCommit: (root: Root) => root.committed(),
  appendChild: put,
  appendChildToContainer: put,
  insertBefore: put,
  insertInContainerBefore: put,
  removeChild: take,
  removeChildFromContainer: take,
  clearContainer(root: Root) {
    root.children = []
  },
  commitUpdate(
    instance: Instance,
    _type: string,
    _before: unknown,
    props: Record<string, unknown>,
  ) {
    instance.props = props
  },
  commitTextUpdate(instance: TextInstance, _before: string, text: string) {
    instance.text = text
  },
  hideInstance(instance: Instance) {
    instance.hidden = true
  },
  unhideInstance(instance: Instance) {
    instance.hidden = false
  },
  hideTextInstance(instance: TextInstance) {
    instance.hidden = true
  },
  unhideTextInstance(instance: TextInstance) {
    instance.hidden = false
  },
  getPublicInstance: publicInstance,
  preparePortalMount: nothing,
  detachDeletedInstance: nothing,
  getInstanceFromNode: () => null,
  beforeActiveInstanceBlur: nothing,
  afterActiveInstanceBlur: nothing,
  prepareScopeUpdate: nothing,
  getInstanceFromScope: () => null,
  resetFormInstance: nothing,
  requestPostPaintCallback: nothing,
  shouldAttemptEagerTransition: () => false,
  trackSchedulerEvent: nothing,
  resolveEventType: () => null,
  resolveEventTimeStamp: () => -1.1,
  setCurrentUpdatePriority(next: number) {
    priority = next
  },
  getCurrentUpdatePriority: () => priority,
  resolveUpdatePriority: () => (priority === NoEventPriority ? DefaultEventPriority : priority),
  maySuspendCommit: () => false,
  maySuspendCommitOnUpdate: () => false,
  maySuspendCommitInSyncRender: () => false,
  preloadInstance: () => true,
  startSuspendingCommit: () => null,
  suspendInstance: nothing,
  waitForCommitToBeReady: () => null,
  getSuspendedCommitReason: () => null,
  NotPendingTransition: null,
  HostTransitionContext: {
    $$typeof: Symbol.for("react.context"),
    _currentValue: null,
    _currentValue2: null,
    _threadCount: 0,
    Provider: null,
    Consumer: null,
  },
}

// the types lag behind what React asks of a host
const reconciler = createReconciler(host as never) as unknown as {
  createContainer(...args: unknown[]): unknown
  updateContainerSync(content: ReactNode, container: unknown, parent: null, done: null): void
  flushSyncWork(): void
}

/** Draws into a list of plain objects; `committed` is called after every change. */
export function createRoot(committed: () => void, onError: (error: unknown) => void) {
  const root: Root = { children: [], committed, lastId: 0 }
  const container = reconciler.createContainer(
    root,
    ConcurrentRoot,
    null,
    false,
    null,
    "",
    onError,
    onError,
    onError,
    nothing,
    null,
  )
  return {
    root,
    render(content: ReactNode) {
      reconciler.updateContainerSync(content, container, null, null)
      reconciler.flushSyncWork()
    },
    /** Runs a handler like one of a press: what it changes is drawn before this returns. */
    act(handler: () => void) {
      const before = priority
      priority = DiscreteEventPriority
      try {
        handler()
      } finally {
        priority = before
        reconciler.flushSyncWork()
      }
    },
  }
}
