/** Test help: a repository's archive as GitHub sends it, everything in one folder. */
export function archive(files: Record<string, string>, extra: Uint8Array<ArrayBuffer>[] = []) {
  const parts = Object.entries(files).map(([name, text]) => entry(`repo-main/${name}`, text))
  const tar = new Blob([...extra, ...parts, new Uint8Array(1024)]).stream()
  return tar.pipeThrough(new CompressionStream("gzip"))
}

export function entry(path: string, text: string, type = "0"): Uint8Array<ArrayBuffer> {
  const encoder = new TextEncoder()
  const body = encoder.encode(text)
  const out = new Uint8Array(512 + Math.ceil(body.length / 512) * 512)
  out.set(encoder.encode(path).subarray(0, 100), 0)
  out.set(encoder.encode(body.length.toString(8).padStart(11, "0")), 124)
  out.set(encoder.encode(type), 156)
  out.set(body, 512)
  return out
}
