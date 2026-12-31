import { setReadableIssues } from "@openmers/contract"
import { configure } from "@testing-library/react"
import { MotionGlobalConfig } from "motion/react"
import "../../../../packages/ui/src/test/setup"

MotionGlobalConfig.skipAnimations = true

// findBy/waitFor give up after 1s by default, too short when the whole suite loads the machine.
configure({ asyncUtilTimeout: 5000 })

setReadableIssues()

// jsdom has no scrolling; the router restores scroll on every navigation.
window.scrollTo = () => {}
