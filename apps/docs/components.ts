import { defineComponents } from "blume"
import Group from "./components/Group.astro"
import Groups from "./components/Groups.astro"
import Part from "./components/Part.astro"

export default defineComponents({ mdx: { Group, Groups, Part } })
