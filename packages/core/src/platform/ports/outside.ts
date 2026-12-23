// Requests to services outside the shop. Optional: without it nothing leaves the shop this way.

export type OutsideResponse = {
  status: number
  headers: Headers
  text: string
  /** The body was longer than what is read. */
  cut: boolean
}

export type Outside = {
  /** Addresses of a host name; each is checked before anything is sent. */
  resolve(hostname: string): Promise<readonly string[]>
  /** Sends to one of the checked `addresses` where the target can pin them; never follows a redirect. */
  fetch(url: string, init: RequestInit, addresses: readonly string[]): Promise<OutsideResponse>
}
