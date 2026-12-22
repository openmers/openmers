import { setReadableIssues } from "@openmers/contract"
import { configure } from "@testing-library/react"
import { vi } from "vitest"
import "../../../../packages/ui/src/test/setup"

// findBy/waitFor give up after 1s by default, too short when the whole suite loads the machine.
configure({ asyncUtilTimeout: 5000 })

setReadableIssues()

// jsdom has no scrolling; the router restores scroll on every navigation.
window.scrollTo = () => {}

// TinyMCE needs a real browser; stubbing the static editor module and its side-effect imports keeps jsdom tests fast.
vi.mock("@tinymce/tinymce-react", () => ({ Editor: () => null }))
vi.mock("tinymce", () => ({}))
vi.mock("tinymce/icons/default/icons.js", () => ({}))
vi.mock("tinymce/models/dom/model.js", () => ({}))
vi.mock("tinymce/plugins/code/plugin.js", () => ({}))
vi.mock("tinymce/plugins/image/plugin.js", () => ({}))
vi.mock("tinymce/plugins/link/plugin.js", () => ({}))
vi.mock("tinymce/plugins/lists/plugin.js", () => ({}))
vi.mock("tinymce/plugins/media/plugin.js", () => ({}))
vi.mock("tinymce/plugins/table/plugin.js", () => ({}))
vi.mock("tinymce/skins/content/default/content.js", () => ({}))
vi.mock("tinymce/skins/ui/oxide/content.js", () => ({}))
vi.mock("tinymce/skins/ui/oxide/skin.js", () => ({}))
vi.mock("tinymce/themes/silver/theme.js", () => ({}))
