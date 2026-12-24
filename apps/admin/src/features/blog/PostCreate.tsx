import { Container, Heading, toast } from "@openmers/ui"
import { useMutation, useQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { useShopLanguages } from "../../lib/languages"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { useDefaultChannel } from "../channels/useDefaultChannel"
import { PostForm } from "./PostForm"
import {
  buildPostCreate,
  coverMediaOptions,
  emptyPost,
  type PostErrors,
  type PostFormValues,
} from "./postsForm"

export function PostCreate() {
  const navigate = useNavigate()
  const { can } = usePermissions()
  const languages = useShopLanguages()
  const [values, setValues] = useState<PostFormValues>(() => emptyPost(languages))
  const [channelIds, setChannelIds] = useState<string[]>([])
  const [tagIds, setTagIds] = useState<string[]>([])
  const [errors, setErrors] = useState<PostErrors>({})
  const canReadChannels = can("channels:read")
  const canReadTags = can("pages:read")
  const canReadMedia = can("media:read")
  const media = useQuery({
    ...rpc.admin.media.list.queryOptions({ input: { limit: 50 } }),
    enabled: canReadMedia,
  })
  const channels = useQuery({
    ...rpc.admin.channels.list.queryOptions(),
    enabled: canReadChannels,
  })
  const tags = useQuery({
    ...rpc.admin.postTags.list.queryOptions({ input: { limit: 100 } }),
    enabled: canReadTags,
  })

  const failed = [
    canReadMedia ? media.error : null,
    canReadChannels ? channels.error : null,
    canReadTags ? tags.error : null,
  ].find((error) => error !== null)
  const queryError = failed ? toApiError(failed).message : undefined

  const selection = useDefaultChannel({
    channels: canReadChannels ? channels.data : undefined,
    value: channelIds,
    onChange: setChannelIds,
  })

  const create = useMutation({
    mutationFn: async () => {
      const { input, errors: found } = buildPostCreate(values)
      if (Object.keys(found).length > 0) throw Object.assign(new Error("invalid"), { found })
      const result = await rpc.admin.posts.create(input)
      // Untouched: the API already linked the request channel.
      if (canReadChannels && selection.isTouched()) {
        await rpc.admin.posts.setChannels({ publicId: result.publicId, channelIds })
      }
      if (tagIds.length > 0) {
        await rpc.admin.posts.setTags({ publicId: result.publicId, tagIds })
      }
      return result
    },
    onSuccess: (result) => {
      toast.success(m.post_created())
      void navigate({ to: "/blog/$postId", params: { postId: result.publicId } })
    },
    onError: (error) => {
      const found = (error as { found?: PostErrors }).found
      setErrors(found ?? { form: toApiError(error).message })
    },
  })

  return (
    <PostForm
      mode="create"
      values={values}
      errors={errors}
      canSave={can("pages:write")}
      pending={create.isPending}
      channels={canReadChannels ? channels.data : undefined}
      channelIds={channelIds}
      tags={canReadTags ? tags.data?.items : undefined}
      tagIds={tagIds}
      media={canReadMedia ? coverMediaOptions(media.data?.items ?? []) : undefined}
      queryError={queryError}
      onChannelChange={(next) => {
        selection.markTouched()
        setChannelIds(next)
      }}
      onTagChange={setTagIds}
      onChange={setValues}
      onSubmit={() => create.mutate()}
      header={
        <Container>
          <Heading level="h1">{m.new_post()}</Heading>
        </Container>
      }
    />
  )
}
