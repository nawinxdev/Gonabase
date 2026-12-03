import { UAParser } from "ua-parser-js";

export interface ParsedDeviceMeta {
  deviceName: string;
  browser: string | null;
  os: string | null;
  deviceType: string;
}

export function parseDeviceMeta(userAgent: string | null): ParsedDeviceMeta {
  if (!userAgent || !userAgent.trim()) {
    return {
      deviceName: "Unknown client",
      browser: null,
      os: null,
      deviceType: "unknown",
    };
  }

  const parsed = new UAParser(userAgent).getResult();
  const browserName = parsed.browser.name;
  const browserMajor = parsed.browser.major;
  const browser = browserName
    ? browserMajor
      ? `${browserName} ${browserMajor}`
      : browserName
    : null;

  const osName = parsed.os.name;
  const osVersion = parsed.os.version;
  const os = osName ? (osVersion ? `${osName} ${osVersion}` : osName) : null;

  const deviceType = parsed.device.type ?? (browser || os ? "desktop" : "api");

  let deviceName = "Unknown client";
  if (browser && os) {
    deviceName = `${browser} on ${os}`;
  } else if (browser) {
    deviceName = browser;
  } else if (os) {
    deviceName = os;
  } else if (userAgent.length <= 48) {
    deviceName = userAgent;
  } else {
    deviceName = `${userAgent.slice(0, 45)}...`;
  }

  return {
    deviceName,
    browser,
    os,
    deviceType,
  };
}
