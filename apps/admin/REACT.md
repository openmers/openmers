# React rules of the admin

Read this before adding or changing a screen. Each rule comes from a bug that was in this code.

The reason behind most of them: **the admin reads its data again all the time**, after every save and whenever the window gets the focus back. Data passed down as props is therefore a new object at any moment, also while somebody is typing.

## Forms and dialogs

- **Never reset a form in an effect that depends on data.** `useEffect(() => setText(""), [open, lines])` cleared what was typed whenever the order was read again. Put the state into a component that is rendered inside `FocusModalContent`: it mounts with the open dialog, so every opening starts fresh. Example: `features/orders/CreateShipmentDialog.tsx`.
- **Do not copy loaded data into state with an effect.** Keep only the change: `const [edited, setEdited] = useState(null)` and `const ids = edited ?? saved`. After saving, put the answer into the query cache and set `edited` back to `null`. Example: `features/products/ProductRelated.tsx`.
- **Another record is another form:** give the form a `key`, as in `features/products/ProductEdit.tsx`.

## Effects

An effect is for something outside React: a listener, a timer, a stream, the focus, a frame. Before writing one:

- Can it be calculated from props or state? Calculate it while rendering.
- Does it happen because somebody clicked? Put it into the click handler.
- Does it only follow a changed prop? Compare with the previous value while rendering, as in `features/builder/FrameToolbar.tsx`.
- Does it fetch? Use a query.
- Does it stay? Then it cleans up everything it started, also the state it filled. `features/builder/useAgent.ts` empties the text of the session it leaves.

## Reading data

- **"Load more" is `useInfiniteQuery`**, never a list collected in state: a collected list keeps rows that are gone. Example: `features/prices/NoPriceVariantsSection.tsx`.
- **Do not refetch by hand after a save.** `createQueryClient` in `router.tsx` reads everything on screen again.
- **A new screen in the menu gets an entry in `lib/screenReads.ts`**, with the same input the screen uses, so its data is on the way before it opens. `lib/firstReads.test.tsx` fails without it.
- **Search fields use `lib/useDebouncedValue.ts`**: one request per pause in typing.
- Requests that do not need each other start together with `Promise.all`.

## Links

- **What opens a page is a `Link`**, also when it looks like a button: `<Link to="/products/new" className={buttonVariants({ size: "small" })}>`. It loads ahead when pointed at and opens in a new tab with Ctrl or Cmd. `navigate()` is for going on after something was done, such as a save.
- Pass `params` and `search` separately; never build the address as text.

## Components

- More than two or three yes/no props that change what a component shows: make separate components that share their parts.
- Pass content as `children`; a function prop is for handing data back.
- React 19: `use(Context)` and `<Context value>`; no `forwardRef`.

## Tests

- A form gets a test that types, reads the data again (`queryClient.refetchQueries()`, or a `rerender` with new objects) and expects the text to be there. Example: `features/orders/ShipmentDialogLimits.test.tsx`.
- A fixed bug gets a test that fails on the old code.
- When a button becomes a link, change its role in the tests and in `integration-tests/docs-media/scenes`.
