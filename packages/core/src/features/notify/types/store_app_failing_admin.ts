// `store_app_failing_admin` notification: one of the shop's own small apps keeps failing. Nobody else looks
// after such an app, so the owners hear of it before its buyers or staff do.
import { z } from "zod"
import type { NotificationTypeDefinition } from "./registry"

const dataSchema = z.object({ name: z.string(), error: z.string(), link: z.string() })

const en = {
  subject: "{{ name }} is not working",
  html:
    "<p>Your shop's own app <strong>{{ name }}</strong> keeps failing.</p>" +
    "<p>What went wrong: {{ error }}</p>" +
    '<p><a href="{{ link }}">Open your apps</a>: the agent can prepare a repair, or you can pause the app.</p>',
  text:
    "Your shop's own app {{ name }} keeps failing.\n\nWhat went wrong: {{ error }}\n\n" +
    "Open your apps: {{ link }}\nThe agent can prepare a repair, or you can pause the app.\n",
}

const tr = {
  subject: "{{ name }} çalışmıyor",
  html:
    "<p>Mağazanızın kendi uygulaması <strong>{{ name }}</strong> üst üste hata veriyor.</p>" +
    "<p>Hata: {{ error }}</p>" +
    '<p><a href="{{ link }}">Uygulamalarınızı açın</a>: ajan onarım hazırlayabilir ya da uygulamayı durdurabilirsiniz.</p>',
  text:
    "Mağazanızın kendi uygulaması {{ name }} üst üste hata veriyor.\n\nHata: {{ error }}\n\n" +
    "Uygulamalarınızı açın: {{ link }}\nAjan onarım hazırlayabilir ya da uygulamayı durdurabilirsiniz.\n",
}

export const storeAppFailingAdminType = {
  code: "store_app_failing_admin",
  channels: ["email"] as const,
  dataSchema,
  defaultTemplates: { en, tr },
  sample: {
    name: "Parcel tracking",
    error: "api.example.com: could not be reached",
    link: "https://example.com/admin/settings/apps",
  },
} satisfies NotificationTypeDefinition
