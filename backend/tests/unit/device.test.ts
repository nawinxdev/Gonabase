import { describe, it, expect } from "vitest";
import { parseDeviceMeta } from "../../src/utils/device.js";

describe("device metadata parser", () => {
  it("parses desktop Chrome on Windows user-agent", () => {
    const ua =
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
    const meta = parseDeviceMeta(ua);

    expect(meta.browser).toContain("Chrome");
    expect(meta.os).toContain("Windows");
    expect(meta.deviceType).toBe("desktop");
    expect(meta.deviceName).toContain("Chrome");
  });

  it("parses mobile Safari on iPhone user-agent", () => {
    const ua =
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
    const meta = parseDeviceMeta(ua);

    expect(meta.deviceType).toBe("mobile");
    expect(meta.os).toContain("iOS");
  });

  it("handles null or empty user-agent gracefully", () => {
    const meta = parseDeviceMeta(null);
    expect(meta.deviceName).toBe("Unknown client");
    expect(meta.browser).toBeNull();
    expect(meta.os).toBeNull();
    expect(meta.deviceType).toBe("unknown");
  });
});
