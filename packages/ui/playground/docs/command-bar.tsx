import {
  CommandBar,
  CommandBarBar,
  CommandBarCommand,
  CommandBarSeparator,
  CommandBarValue,
} from "@openmers/ui"

export default function Example() {
  return (
    <CommandBar open>
      <CommandBarBar>
        <CommandBarValue>3 selected</CommandBarValue>
        <CommandBarSeparator />
        <CommandBarCommand label="Archive" shortcut="a" action={() => {}} />
      </CommandBarBar>
    </CommandBar>
  )
}
