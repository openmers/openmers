import {
  Alert,
  Button,
  Container,
  Heading,
  Input,
  Label,
  Skeleton,
  Text,
  toast,
} from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { downloadCsv } from "../../lib/downloadCsv"
import { formatDate } from "../../lib/format"
import { DeleteUnusedCodes } from "./DeleteUnusedCodes"

const MAX = 1000

async function allCodes(publicId: string) {
  const rows: string[][] = []
  let cursor: string | undefined
  do {
    const page = await rpc.admin.promotions.codes({ publicId, cursor, limit: 500 })
    for (const { code, usedAt, orderNumber } of page.items) {
      rows.push([code, usedAt === null ? "" : formatDate(usedAt), orderNumber ?? ""])
    }
    cursor = page.nextCursor ?? undefined
  } while (cursor)
  return rows
}

/** One-time codes of a promotion: how many are left, more of them, and the list as a file. */
export function PromotionCodes({ publicId, canSave }: { publicId: string; canSave: boolean }) {
  const queryClient = useQueryClient()
  const [count, setCount] = useState("100")
  const [prefix, setPrefix] = useState("")
  const input = { publicId, limit: 1 }
  const query = useQuery(rpc.admin.promotions.codes.queryOptions({ input }))
  const create = useMutation({
    mutationFn: () =>
      rpc.admin.promotions.createCodes({
        publicId,
        count: Number(count),
        prefix: prefix.trim() || undefined,
      }),
    onSuccess: ({ codes }) => {
      toast.success(`${codes.length} codes created`)
      void queryClient.invalidateQueries({ queryKey: rpc.admin.promotions.key() })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  const download = useMutation({
    mutationFn: async () =>
      downloadCsv(
        [["Code", "Used on", "Order"], ...(await allCodes(publicId))],
        `codes-${publicId}.csv`,
      ),
    onError: (error) => toast.error(toApiError(error).message),
  })
  const valid = Number.isInteger(Number(count)) && Number(count) >= 1 && Number(count) <= MAX

  return (
    <Container className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Heading level="h2">One-time codes</Heading>
        {query.data?.total ? (
          <div className="flex gap-2">
            {canSave && query.data.total > query.data.used ? (
              <DeleteUnusedCodes publicId={publicId} unused={query.data.total - query.data.used} />
            ) : null}
            <Button
              type="button"
              size="small"
              variant="secondary"
              isLoading={download.isPending}
              onClick={() => download.mutate()}
            >
              Download codes
            </Button>
          </div>
        ) : null}
      </div>
      {query.error ? <Alert variant="error">{toApiError(query.error).message}</Alert> : null}
      {query.isPending ? <Skeleton className="h-5 w-48" /> : null}
      {query.data ? (
        <Text size="small" className="text-muted-foreground">
          {query.data.total
            ? `${query.data.used} of ${query.data.total} used`
            : "Give each customer a code of their own that works for one order. With these, the promotion no longer applies by itself."}
        </Text>
      ) : null}
      {canSave ? (
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex w-28 flex-col gap-1">
            <Label htmlFor="codes-count">How many</Label>
            <Input
              id="codes-count"
              type="number"
              min={1}
              max={MAX}
              value={count}
              onChange={(event) => setCount(event.target.value)}
            />
          </div>
          <div className="flex w-40 flex-col gap-1">
            <Label htmlFor="codes-prefix">Starts with</Label>
            <Input
              id="codes-prefix"
              maxLength={20}
              placeholder="VIP-"
              value={prefix}
              onChange={(event) => setPrefix(event.target.value)}
            />
          </div>
          <Button
            type="button"
            variant="secondary"
            disabled={!valid}
            isLoading={create.isPending}
            onClick={() => create.mutate()}
          >
            Create codes
          </Button>
        </div>
      ) : null}
    </Container>
  )
}
