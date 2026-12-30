/**
 * Admin procedures that stay closed to the chat agent on purpose (07-istemciler/05-agentic-builder §4,
 * parity rule). Every other Admin procedure must carry `agentTool` meta; a contract test enforces both
 * directions and requires a non-empty reason here.
 */
export const AGENT_EXEMPT: Record<string, string> = {
  "savedViews.list": "How one person arranges an admin list; the agent filters lists itself.",
  "savedViews.create": "How one person arranges an admin list; the agent filters lists itself.",
  "savedViews.delete": "How one person arranges an admin list; the agent filters lists itself.",
  // Setup runs before any session exists and creates the first admin.
  "setup.create": "Runs before login and creates the first admin account.",
  "setup.taxCountries": "Setup form data served before login.",
  // Credentials and sessions are a human boundary; the agent cannot sign itself in or out.
  "auth.login": "Establishes the admin session; only a human may sign in.",
  "auth.logout": "Ends the admin session that carries the agent's own context.",
  "auth.acceptInvite": "Sets a first password from an invite token; human-only.",
  "auth.changePassword": "Changes the signed-in admin's own password; human-only.",
  "auth.changeEmail": "Changes the signed-in admin's own sign-in address; human-only.",
  "auth.requestPasswordReset": "Mails a password reset link before login; human-only.",
  "auth.resetPassword": "Sets a new password from a mailed reset token; human-only.",
  "auth.twoFactorVerify": "Second step of signing in; human-only.",
  "auth.twoFactorStatus": "The signed-in admin's own sign-in setup; human-only.",
  "auth.twoFactorStart": "Shows a sign-in secret once; it must never pass through the chat.",
  "auth.twoFactorConfirm":
    "Turns on two-step sign-in with a code from the admin's phone; human-only.",
  "auth.twoFactorStop": "Weakens the admin's own sign-in; human-only.",
  "auth.twoFactorCodes": "Shows recovery codes once; they must never pass through the chat.",
  me: "Describes the caller's own session and permissions.",
  "messageTemplates.render": "Draws a draft on the screen of the person writing it.",
  "whatsapp.connect":
    "Takes the keys of the owner's Meta app; they must never pass through the chat.",
  "telegram.connect": "Takes the key of the owner's bot; it must never pass through the chat.",
  // The chat surface itself (sessions, streaming, approval, undo) is not a tool for the model.
  "agent.status": "Chat runtime status for the UI, not an admin action.",
  "agent.sessions.list": "Chat session list managed by the UI.",
  "agent.sessions.create": "Chat session creation managed by the UI.",
  "agent.sessions.get": "Chat transcript read used by the UI on reconnect.",
  "agent.send": "Starts the agent loop; calling it from a tool would recurse.",
  "agent.events": "Live loop event stream consumed by the UI.",
  "agent.undo": "Reverses the agent's own checkpoint; the human presses it.",
  "agent.approve": "The human approval decision itself; a tool cannot approve tools.",
  "agent.drafts.publish":
    "Publishing drafts is a human click gated by agent:publish; the agent cannot publish.",
  // A secret typed into the chat would stay in its transcript and reach the model provider.
  "paymentCredentials.get": "Which provider credentials are stored; part of the human-only form.",
  "paymentCredentials.set": "Stores a provider secret; it must never pass through the chat.",
  "serviceKeys.save":
    "Stores the key of an outside service; the value must never pass through the chat.",
  "apps.rotateWebhookSecret":
    "Shows a new signing secret once; the value must never pass through the chat.",
  "orders.customerLink":
    "The link opens a customer's order without signing in; it must never pass through the chat.",
  // An app gets rights in the shop; what it may do is reviewed and decided by a person.
  "storeApps.drafts.apply": "Puts an app's code and permissions live; a human reviews and applies.",
  "storeApps.drafts.discard": "Throws away a draft and its trial data; a human decides.",
  "storeApps.drafts.seen": "The browser reports what a page showed; the agent reads it with look.",
  "storeApps.menu": "Menu entries of the admin UI; the agent has storeApps.list.",
  "storeApps.page": "The code of an app's page, loaded by the admin to show it.",
  "storeApps.run": "Calls made by an app's own page while a person uses it.",
  // Granting admin access is deliberate privilege escalation, kept human-only.
  "invites.create": "Grants admin access and sends an invite mail; kept human-only.",
  "roles.create": "Defines a permission set that can later be granted; kept human-only.",
  "roles.update": "Changes an admin role definition; kept human-only.",
  "roles.delete": "Removes an admin role definition; kept human-only.",
  "roles.setPermissions": "Changes what every holder of a role may do; kept human-only.",
  "admins.assign": "Grants a role to an admin; kept human-only.",
  "admins.unassign": "Revokes an admin's role; kept human-only.",
  "admins.setStatus": "Suspends or restores an admin's access; kept human-only.",
  "admins.resetTwoFactor": "Weakens a teammate's sign-in; kept human-only.",
}
