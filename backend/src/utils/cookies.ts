import { Response } from "express";
import { env } from "../config/env.js";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function isSecureCookie(): boolean {
  return (
    env.COOKIE_SECURE ||
    env.NODE_ENV === "production" ||
    env.COOKIE_SAME_SITE === "none"
  );
}

export function setRefreshTokenCookie(res: Response, rawRefreshToken: string): void {
  res.cookie(env.REFRESH_COOKIE_NAME, rawRefreshToken, {
    httpOnly: true,
    secure: isSecureCookie(),
    sameSite: env.COOKIE_SAME_SITE,
    path: "/api/v1/auth",
    maxAge: env.REFRESH_TOKEN_TTL_DAYS * MS_PER_DAY,
    ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
  });
}

export function clearRefreshTokenCookie(res: Response): void {
  res.clearCookie(env.REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: isSecureCookie(),
    sameSite: env.COOKIE_SAME_SITE,
    path: "/api/v1/auth",
    ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
  });
}

export function setTrustedDeviceCookie(res: Response, rawToken: string): void {
  res.cookie(env.TRUSTED_DEVICE_COOKIE_NAME, rawToken, {
    httpOnly: true,
    secure: isSecureCookie(),
    sameSite: env.COOKIE_SAME_SITE,
    path: "/api/v1/auth",
    maxAge: env.TRUSTED_DEVICE_TTL_DAYS * MS_PER_DAY,
    ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
  });
}

export function clearTrustedDeviceCookie(res: Response): void {
  res.clearCookie(env.TRUSTED_DEVICE_COOKIE_NAME, {
    httpOnly: true,
    secure: isSecureCookie(),
    sameSite: env.COOKIE_SAME_SITE,
    path: "/api/v1/auth",
    ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
  });
}
