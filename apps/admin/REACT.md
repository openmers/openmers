# React rules of the admin

Read this before adding or changing a screen. It holds the rules of three guides, sorted by what they mean for this code:

1. [You might not need an Effect](https://react.dev/learn/you-might-not-need-an-effect) (React)
2. [Composition patterns](https://github.com/vercel-labs/agent-skills) (Vercel)
3. [React best practices](https://github.com/vercel-labs/agent-skills) (Vercel), whose rule names are given in `code`

One fact is behind many of them: **the admin reads its data again all the time**, after every save and whenever the window gets the focus back. A prop with loaded data can be a new object at any moment, also while somebody is typing.

🔒 marks a rule that `pnpm lint` or a test enforces. The others need a reader.

The table of part 1 is 🔒 for the common cases: `eslint-plugin-react-you-might-not-need-an-effect` runs through Oxlint (`oxlint.config.ts`). It also reports effects that follow something outside React, such as a frame or a server push. Only those get a comment with the reason: `// oxlint-disable-next-line react-you-might-not-need-an-effect/<rule> -- <what it follows>`.

## 1. You might not need an Effect

An effect is for something outside React: a listener, a timer, a stream, the focus, a frame.

| Instead of an effect that…               | do this                                                                                   | example                                    |
| ---------------------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------ |
| calculates a value from props or state   | calculate it while rendering                                                              | `features/products/ProductRelated.tsx`     |
| caches a slow calculation                | `useMemo`, only when it is slow                                                           | `features/shell/useGlobalSearch.ts`        |
| empties a dialog when it opens           | put the state into a component inside `FocusModalContent`; it mounts with the open dialog | `features/orders/CreateShipmentDialog.tsx` |
| resets a form for another record         | give the form a `key`                                                                     | `features/products/ProductEdit.tsx`        |
| adjusts one state when a prop changes    | compare with the previous value while rendering                                           | `features/builder/FrameToolbar.tsx`        |
| copies loaded data into state            | keep only the change: `edited ?? saved`                                                   | `features/products/ProductRelated.tsx`     |
| reacts to a click or a save              | do it in the handler or in `onSuccess`                                                    | `features/launches/LaunchActions.tsx`      |
| sets state that sets off the next effect | set everything in the one handler                                                         |                                            |
| tells the parent about a change          | call `onChange` in the same handler, or let the parent hold the state                     | `components/CurrencyListField.tsx`         |
| passes loaded data up                    | load it in the parent and pass it down                                                    |                                            |
| follows a store outside React            | `useStore` for our atoms, `useSyncExternalStore` for others                               | `features/shell/usePageTitle.ts`           |
| fetches                                  | a query                                                                                   | every screen                               |
| starts the app once                      | do it in the module, not in a component                                                   | `lib/channel.ts`                           |

An effect that stays cleans up everything it started, also the state it filled: `features/builder/useAgent.ts` empties the text of the session it leaves.

## 2. Composition patterns

- **No yes/no props that switch what a component is** (`isEditing`, `isThread`). Make one component per case and let them share their parts. States such as `disabled` or `pending` are fine.
- **Compound parts for what is put together differently each time**: `FocusModal`, `FocusModalHeader`, `FocusModalBody`. The parts read shared state from a context, not from props handed down.
- **`children` instead of `renderHeader`-like props.** A function prop is for handing data back, such as a table cell.
- **State lives in the lowest component that all its readers share.** When something outside the form needs it, lift it up; never copy it up with an effect or read it through a ref.
- **Only the owner knows where state comes from.** Fields get `value` and `onChange`, as in `features/launches/LaunchFields.tsx`, so they work for a new record and an existing one.
- 🔒 **React 19:** `ref` is a normal prop (no `forwardRef`), and `use(Context)` replaces `useContext`.

## 3. React best practices

**Waiting** (`async-*`)

- Requests that do not need each other start together: `Promise.all`.
- Check what is known at once before awaiting, and await only in the branch that needs the answer.

**Size** (`bundle-*`)

- Pages are split by the router. Something heavy inside a page, such as an editor or a chart, is loaded with `import()` when it is needed. Write the path out; no path built from variables.
- Icons come from `@openmers/ui/icons`, never from the icon package itself.
- 🔒 A new screen in the menu gets an entry in `lib/screenReads.ts`, with the input the screen uses, so its data is on the way before it opens.

**Data** (`client-*`)

- One query per question; the cache shares the answer. No refetch by hand after a save: `createQueryClient` in `router.tsx` reads the screen again.
- "Load more" is `useInfiniteQuery`, never a list collected in state, which keeps rows that are gone: `features/prices/NoPriceVariantsSection.tsx`.
- Search fields use `lib/useDebouncedValue.ts`.
- 🔒 Browser storage only through `lib/storage.ts`: it throws where storage is blocked. Keep choices there, never tokens or customer data.
- Scroll and touch listeners are `{ passive: true }` unless they call `preventDefault()`.

**Rendering again** (`rerender-*`, `advanced-*`)

- 🔒 No component defined inside another one: it loses its state on every render.
- `useState(() => build())` when the first value takes work.
- `setItems((current) => …)` when the update can run later than the render it came from: after an `await`, in a timer, or twice in one handler.
- Effects depend on ids and yes/no values, not on objects. A callback that an effect only calls goes through `useEffectEvent` and stays out of the list: `CommandBar` in `packages/ui`.
- What changes often and is not shown (a timer, the pointer) lives in a `useRef`.
- Filtering a long list while typing: `useDeferredValue`, as in `features/prices/PriceTable.tsx`.
- No `useMemo` around a simple sum or comparison. A memoized component gets its default arrays and objects from a constant outside.

**Drawing** (`rendering-*`)

- `count > 0 ? … : null`, never `count && …`: that writes a 0 on the screen.
- Fixed large pictures and icons stand outside the component. Animate a box around an SVG, not the SVG.

**Loops** (`js-*`): only where lists are long

- A `Map` or `Set` for repeated lookups, one pass instead of several, no sorting to find the smallest.
- Never `.sort()` a prop or a query answer: copy it first or use `.toSorted()`.
- `new RegExp` outside the component.

**Does not apply here:** the `server-*` and `rendering-hydration-*` rules, because the admin is not rendered on a server. Where the guide says SWR, we use TanStack Query; for `next/dynamic`, the router and `import()`.

## Links (TanStack Router)

- What opens a page is a `Link`, also when it looks like a button: `<Link to="/products/new" className={buttonVariants({ size: "small" })}>`. It loads ahead when pointed at and opens in a new tab with Ctrl or Cmd. `navigate()` is for going on after something was done.
- Pass `params` and `search` separately; never build the address as text.

## Tests

- A form gets a test that types, reads the data again (`queryClient.refetchQueries()`, or a `rerender` with new objects) and expects the text to be there: `features/orders/ShipmentDialogLimits.test.tsx`.
- A fixed bug gets a test that fails on the old code.
- When a button becomes a link, change its role in the tests and in `integration-tests/docs-media/scenes`.
