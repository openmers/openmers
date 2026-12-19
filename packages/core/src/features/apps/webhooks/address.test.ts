import { describe, expect, it } from "vitest"
import { isBlockedAddress, isBlockedIpv4, isBlockedIpv6, parseIpv4, parseIpv6 } from "./address"

const v4 = (value: string) => {
  const octets = parseIpv4(value)
  if (!octets) throw new Error(`not ipv4: ${value}`)
  return isBlockedIpv4(octets)
}
const v6 = (value: string) => {
  const bytes = parseIpv6(value)
  if (!bytes) throw new Error(`not ipv6: ${value}`)
  return isBlockedIpv6(bytes)
}

describe("parseIpv4", () => {
  it("parses dotted quads and rejects malformed ones", () => {
    expect(parseIpv4("192.168.1.10")).toEqual([192, 168, 1, 10])
    expect(parseIpv4("255.255.255.255")).toEqual([255, 255, 255, 255])
    expect(parseIpv4("256.0.0.1")).toBeNull()
    expect(parseIpv4("1.2.3")).toBeNull()
    expect(parseIpv4("1.2.3.4.5")).toBeNull()
    expect(parseIpv4("1.2.3.")).toBeNull()
    expect(parseIpv4("1.2.3.-4")).toBeNull()
    expect(parseIpv4("1.2.3.1000")).toBeNull()
    expect(parseIpv4("0x7f.0.0.1")).toBeNull()
    expect(parseIpv4("2130706433")).toBeNull()
  })

  it("reads leading-zero octets as decimal", () => {
    expect(parseIpv4("010.0.0.1")).toEqual([10, 0, 0, 1])
    expect(isBlockedAddress("010.0.0.1")).toBe(true)
    // Four-digit octal-style octets are not literals, so the address fails closed.
    expect(parseIpv4("0177.0.0.1")).toBeNull()
    expect(isBlockedAddress("0177.0.0.1")).toBe(true)
  })
})

describe("isBlockedIpv4", () => {
  it("blocks CGNAT only inside 100.64/10", () => {
    expect(v4("100.63.255.255")).toBe(false)
    expect(v4("100.64.0.0")).toBe(true)
    expect(v4("100.127.255.255")).toBe(true)
    expect(v4("100.128.0.0")).toBe(false)
  })

  it("blocks private space only inside 172.16/12", () => {
    expect(v4("172.15.255.255")).toBe(false)
    expect(v4("172.16.0.0")).toBe(true)
    expect(v4("172.31.255.255")).toBe(true)
    expect(v4("172.32.0.0")).toBe(false)
  })

  it("blocks the remaining reserved ranges and allows public addresses", () => {
    for (const ip of ["0.0.0.0", "10.1.2.3", "127.0.0.1", "169.254.169.254", "192.168.0.1"]) {
      expect(v4(ip)).toBe(true)
    }
    expect(v4("224.0.0.1")).toBe(true)
    expect(v4("255.255.255.255")).toBe(true)
    expect(v4("223.255.255.255")).toBe(false)
    expect(v4("169.253.0.1")).toBe(false)
    expect(v4("192.169.0.1")).toBe(false)
    expect(v4("8.8.8.8")).toBe(false)
  })
})

describe("parseIpv6", () => {
  it("expands :: and accepts brackets, zones and uppercase", () => {
    expect(Array.from(parseIpv6("::") ?? [])).toEqual(Array(16).fill(0))
    expect(parseIpv6("::1")?.[15]).toBe(1)
    expect(parseIpv6("[::1]")?.[15]).toBe(1)
    expect(parseIpv6("FE80::1%eth0")?.[0]).toBe(0xfe)
    expect(parseIpv6("2001:db8::")?.slice(0, 4)).toEqual(new Uint8Array([0x20, 0x01, 0x0d, 0xb8]))
  })

  it("rejects too many groups, double :: and bad groups", () => {
    expect(parseIpv6("1:2:3:4:5:6:7:8:9")).toBeNull()
    expect(parseIpv6("1:2:3:4::5:6:7:8:9")).toBeNull()
    expect(parseIpv6("1::2::3")).toBeNull()
    expect(parseIpv6(":::")).toBeNull()
    expect(parseIpv6("1:2:3:4:5:6:7")).toBeNull()
    expect(parseIpv6("12345::")).toBeNull()
    expect(parseIpv6("g::1")).toBeNull()
    expect(parseIpv6("")).toBeNull()
  })

  it("accepts :: standing for zero groups when eight are already present", () => {
    expect(parseIpv6("1:2:3:4:5:6:7::8")).not.toBeNull()
  })

  it("parses embedded IPv4 in the last 32 bits", () => {
    const bytes = parseIpv6("::ffff:192.168.1.1")
    expect(Array.from(bytes?.slice(10) ?? [])).toEqual([0xff, 0xff, 192, 168, 1, 1])
    expect(parseIpv6("::ffff:300.1.1.1")).toBeNull()
    expect(parseIpv6("1:2:3:4:5:6:7:1.2.3.4")).toBeNull()
    expect(parseIpv6("1:2:3:4:5:6:1.2.3.4")).not.toBeNull()
  })
})

describe("isBlockedIpv6", () => {
  it("blocks unspecified, loopback, ULA, link-local and multicast", () => {
    for (const ip of ["::", "::1", "fc00::1", "fd12:3456::1", "fe80::1", "febf::1", "ff02::1"]) {
      expect(v6(ip)).toBe(true)
    }
    expect(v6("fec0::1")).toBe(false)
    expect(v6("2001:4860:4860::8888")).toBe(false)
  })

  it("checks the IPv4 carried by mapped and compatible forms", () => {
    expect(v6("::ffff:127.0.0.1")).toBe(true)
    expect(v6("::ffff:7f00:1")).toBe(true)
    expect(v6("::ffff:10.0.0.1")).toBe(true)
    expect(v6("::127.0.0.1")).toBe(true)
    expect(v6("::ffff:8.8.8.8")).toBe(false)
    expect(v6("::8.8.8.8")).toBe(false)
  })

  it("decodes NAT64 and 6to4 prefixes to the embedded IPv4", () => {
    expect(v6("64:ff9b::7f00:1")).toBe(true)
    expect(v6("64:ff9b::10.0.0.1")).toBe(true)
    expect(v6("2002:7f00:1::")).toBe(true)
    expect(v6("2002:a9fe:a9fe::1")).toBe(true)
    expect(v6("64:ff9b::8.8.8.8")).toBe(false)
    expect(v6("2002:808:808::1")).toBe(false)
  })

  it("fails closed for unparseable addresses", () => {
    expect(isBlockedAddress("not-an-ip")).toBe(true)
    expect(isBlockedAddress("1.1.1.1")).toBe(false)
  })
})
