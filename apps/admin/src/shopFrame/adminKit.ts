import "../appFrame/style.css"
import { setUiLanguage } from "@openmers/ui/utils"

export { loadUi } from "../appFrame/loadUi"

setUiLanguage(document.documentElement.lang || "en")
