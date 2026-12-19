import type { AnchorRow } from "./anchor"
import { canonicalJson } from "./chain"
import { fromHex, toHex } from "./hex"

/**
 * KEK-shaped key material (a raw string or an HKDF `CryptoKey`). It is deliberately not imported
 * from `features/secrets`: the dependency manifest forbids `audit -> secrets` (the secrets feature
 * already depends on audit), so the composition root passes `platform.secrets.kek` in.
 */
export type AnchorKek = CryptoKey | string

const ANCHOR_SALT = new TextEncoder().encode("openmers/audit/anchor-salt")
const ANCHOR_INFO = new TextEncoder().encode("openmers/audit/anchor/v1")
const ANCHOR_CONTEXT = "openmers/audit/anchor/v1\n"
const encoder = new TextEncoder()

/** HMAC input; the context prefix keeps it apart from other HMAC uses of the same KEK. */
export function anchorPayload(anchor: { day: number; lastSeq: number; lastHash: string }): string {
  const { day, lastSeq, lastHash } = anchor
  return `${ANCHOR_CONTEXT}${canonicalJson({ day, lastSeq, lastHash })}`
}

/** HKDF-SHA-256(kek) -> HMAC-SHA-256 key, bound to the audit anchor purpose. */
async function anchorKey(kek: AnchorKek): Promise<CryptoKey> {
  if (typeof kek === "string" && kek === "") throw new Error("KEK is empty")
  const material =
    typeof kek === "string"
      ? await crypto.subtle.importKey("raw", encoder.encode(kek), "HKDF", false, ["deriveKey"])
      : kek
  return crypto.subtle.deriveKey(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: ANCHOR_SALT,
      info: ANCHOR_INFO,
    },
    material,
    { name: "HMAC", hash: "SHA-256", length: 256 },
    false,
    ["sign", "verify"],
  )
}

/** HMAC-SHA-256 hex over `anchorPayload`, key derived from the KEK. */
export async function anchorSignature(
  kek: AnchorKek,
  anchor: { day: number; lastSeq: number; lastHash: string },
): Promise<string> {
  const signature = await crypto.subtle.sign(
    "HMAC",
    await anchorKey(kek),
    encoder.encode(anchorPayload(anchor)),
  )
  return toHex(signature)
}

export async function hasValidSignature(kek: AnchorKek, anchor: AnchorRow): Promise<boolean> {
  const signature = fromHex(anchor.signature)
  if (signature === undefined) return false
  return crypto.subtle.verify(
    "HMAC",
    await anchorKey(kek),
    signature,
    encoder.encode(anchorPayload(anchor)),
  )
}
