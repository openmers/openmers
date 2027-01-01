import { Plus } from "lucide-react"
import { type ComponentProps, useRef, useState } from "react"
import { cn } from "../../utils/cn"

/** Whether a file is one of `accept`, the way a file input reads it; a dropped file is not checked by the browser. */
function matches(file: File, accept?: string): boolean {
  if (!accept) return true
  return accept.split(",").some((entry) => {
    const rule = entry.trim().toLowerCase()
    if (rule.startsWith(".")) return file.name.toLowerCase().endsWith(rule)
    if (rule.endsWith("/*")) return file.type.startsWith(rule.slice(0, -1))
    return file.type === rule
  })
}

type Props = Omit<ComponentProps<"button">, "onDrop"> & {
  /** Same format as a file input, such as "image/*,.pdf". */
  accept?: string
  multiple?: boolean
  onFiles: (files: File[]) => void
  /** Files of the wrong type, or beyond the first when `multiple` is off. */
  onReject?: (files: File[]) => void
}

/** Click to browse, or drop files anywhere on it. */
export function Dropzone({
  className,
  accept,
  multiple = true,
  onFiles,
  onReject,
  children,
  ...props
}: Props) {
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)

  function take(list: FileList | null) {
    const files = [...(list ?? [])]
    const fits = files.filter((file) => matches(file, accept))
    const taken = multiple ? fits : fits.slice(0, 1)
    if (taken.length > 0) onFiles(taken)
    const rejected = files.filter((file) => !taken.includes(file))
    if (rejected.length > 0) onReject?.(rejected)
  }

  return (
    <>
      <button
        type="button"
        data-slot="dropzone"
        data-over={over || undefined}
        onClick={() => input.current?.click()}
        onDragOver={(event) => {
          if (!event.dataTransfer.types.includes("Files")) return
          event.preventDefault()
          setOver(true)
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false)
        }}
        onDrop={(event) => {
          event.preventDefault()
          setOver(false)
          take(event.dataTransfer.files)
        }}
        className={cn(
          "group/dropzone squircle flex min-h-36 w-full cursor-pointer flex-col items-center justify-center gap-3 rounded-(--radius-card) bg-muted p-4 text-sm text-muted-foreground shadow-(--elevation-card) outline-2 outline-transparent -outline-offset-2 outline-dashed transition-[background-color,outline-color] duration-100 hover:bg-accent focus-visible:outline-ring focus-visible:outline-solid disabled:pointer-events-none disabled:text-disabled-foreground data-over:bg-accent data-over:outline-ring",
          className,
        )}
        {...props}
      >
        {children ?? <DropzoneAction />}
      </button>
      <input
        ref={input}
        type="file"
        hidden
        accept={accept}
        multiple={multiple}
        onChange={(event) => {
          take(event.target.files)
          event.target.value = ""
        }}
      />
    </>
  )
}

/** The dashed pill in the middle. */
export function DropzoneAction({ className, children, ...props }: ComponentProps<"span">) {
  return (
    <span
      data-slot="dropzone-action"
      className={cn(
        "flex h-10 min-w-14 items-center justify-center gap-1 rounded-full border border-border border-dashed bg-background px-4 font-medium text-foreground transition-[scale] duration-300 ease-(--ease-spring) group-data-over/dropzone:scale-110 dark:bg-card [&_svg]:size-4",
        className,
      )}
      {...props}
    >
      {children ?? <Plus aria-hidden />}
    </span>
  )
}

export function DropzoneHint({ className, ...props }: ComponentProps<"span">) {
  return <span data-slot="dropzone-hint" className={cn("text-xs", className)} {...props} />
}
