/** How a page of an app is written: what the four guides in `templates/skills` come to in an app. */
export const PAGE_RULES = `## How a page is written
- First data comes from "load" as the prop loaded, one function for all of it: useState(loaded), no loading state. After
  a change run that function again in the handler.
- useEffect only for something outside React: a timer, a listener, data only the browser can ask for (shop.items). Never
  to calculate a value (do it while rendering), to answer a press (do it in the handler), to copy a prop into state, to
  reset a form (give it a key) or to tell the parent (call onChange in the same handler).
- One component, one job, one file: the page file puts components together, each part with a name of its own gets a file
  beside it. No component inside another one. Texts and types in their own files.
- No yes/no props that change what a component is (isEditing); make two components that share their parts. children
  instead of renderX props. ref is a normal prop, use(Context) replaces useContext.
- State lives in the lowest component all its readers share. For parts far apart in one page: a nanostores atom in a file
  of its own, read with useStore. A store does not outlive the page and is not shared between the frames of an app.
- Calls that do not need each other start together with Promise.all. Copy a list before you sort it (toSorted).
- count > 0 ? <List /> : null, never count && <List />. Keys are ids, not positions.`
