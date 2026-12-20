import { describeOnTargets } from "@openmers/test-utils"
import { expect, it, vi } from "vitest"
import { ADMIN_INVITE_EMAIL_EVENT, createAdminInvite } from "../../auth"
import { base, eventJob, handlerFor, NOW } from "../__testing__/notifyHarness"
import { createNotifyHandlers } from "./index"

// The "sent" log write fails; every other log write goes through.
vi.mock("./deliveryLog", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./deliveryLog")>()
  return {
    ...actual,
    writeLog: async (...args: Parameters<typeof actual.writeLog>) => {
      if (args[1].status === "sent") throw new Error("log write failed")
      return actual.writeLog(...args)
    },
  }
})

describeOnTargets("notify delivery", (getDb) => {
  it("a failed log write after a successful send does not fail the job", async () => {
    const { db, platform } = base(getDb)
    await createAdminInvite(platform, { email: "new@example.com" }, NOW)
    const job = eventJob(db, ADMIN_INVITE_EMAIL_EVENT)
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    let sends = 0
    const handlers = createNotifyHandlers({
      email: {
        send: async () => {
          sends += 1
          return { providerId: "p-1" }
        },
      },
    })

    await expect(
      handlerFor(handlers, ADMIN_INVITE_EMAIL_EVENT)(job, { platform, now: NOW }),
    ).resolves.toBeUndefined()
    expect(sends).toBe(1)
    expect(db.prepare("SELECT status FROM notification_log").all()).toEqual([])
    expect(warn).toHaveBeenCalledWith(
      `[notify.delivery] sent log write failed for ${job.publicId}: Error: log write failed`,
    )
    warn.mockRestore()
  })

  it("a row whose secrets were scrubbed fails instead of counting as sent", async () => {
    const { db, platform } = base(getDb)
    await createAdminInvite(platform, { email: "new@example.com" }, NOW)
    const job = eventJob(db, ADMIN_INVITE_EMAIL_EVENT)
    const { email: _email, token: _token, url: _url, ...scrubbed } = job.payload
    const handlers = createNotifyHandlers({ email: { send: async () => ({ providerId: "p-1" }) } })

    await expect(
      handlerFor(handlers, ADMIN_INVITE_EMAIL_EVENT)(
        { ...job, payload: scrubbed },
        { platform, now: NOW },
      ),
    ).rejects.toThrow("notify message unreadable")
  })
})
