/** A value that is not taken, with the reason as it follows the field's name. */
export class Invalid extends Error {}

export const refuse = (message: string): never => {
  throw new Invalid(message)
}
