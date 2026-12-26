import "./style.css"
import { setUiLanguage, UiDirection } from "@openmers/ui/utils"
import type * as React from "react"
import { kitHosts } from "./kitHosts"
import { common, loadUi } from "./loadUi"
import { startFrame } from "./startFrame"

const { Alert } = Object.assign({}, ...common) as { Alert: React.ComponentType<AlertProps> }
type AlertProps = { variant: "error"; children: React.ReactNode }

startFrame({
  kits: async (page) => ({ "@openmers/ui": await loadUi(page) }),
  prepare: ({ props }) => {
    if (typeof props?.lang === "string") setUiLanguage(props.lang)
  },
  wrap: (content) => (
    <UiDirection>
      <div className="p-6">{content}</div>
    </UiDirection>
  ),
  problem: (text) => <Alert variant="error">{text}</Alert>,
  hosts: kitHosts,
})
