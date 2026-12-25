import { Container, Heading, Text } from "@openmers/ui"
import { Link } from "@tanstack/react-router"
import { m } from "../../paraglide/messages.js"
import { PageContainer } from "../shell/PageContainer"
import { PROMOTION_KINDS } from "./promotionKinds"

/** First step of a new promotion: what it does decides which form opens. */
export function PromotionKindPicker({ group }: { group?: string }) {
  return (
    <PageContainer>
      <Container className="flex flex-col gap-3">
        <Heading level="h1">{m.new_promotion()}</Heading>
        <ul className="flex flex-col divide-y">
          {PROMOTION_KINDS.map(({ kind, title, description }) => (
            <li key={kind}>
              <Link
                to="/promotions/new"
                search={{ kind, group }}
                className="flex flex-col gap-1 rounded-md p-3 outline-none hover:bg-accent focus-visible:bg-accent"
              >
                <Text weight="plus">{title}</Text>
                <Text size="small" className="text-muted-foreground">
                  {description}
                </Text>
              </Link>
            </li>
          ))}
        </ul>
      </Container>
    </PageContainer>
  )
}
