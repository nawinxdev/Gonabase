import { Request, Response, NextFunction } from "express";
import { env } from "../config/env.js";
import { ForbiddenError } from "../utils/errors.js";

export const CSRF_HEADER_NAME = "x-requested-with";
export const CSRF_HEADER_VALUE = "GoNaBase";

/**
 * Protects cookie-authenticated state-changing endpoints (/refresh, /logout)
 * against cross-site request forgery by requiring a non-simple custom header
 * (which triggers CORS preflight) and verifying the Origin header when present.
 */
export function requireCsrfHeader(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  const headerValue = req.headers[CSRF_HEADER_NAME];
  if (headerValue !== CSRF_HEADER_VALUE) {
    next(new ForbiddenError("Missing or invalid CSRF protection header", "CSRF_FAILED"));
    return;
  }

  const origin = req.headers.origin;
  if (origin && !env.ALLOWED_ORIGINS.includes(origin)) {
    next(new ForbiddenError("Request origin is not allowed", "CSRF_ORIGIN_MISMATCH"));
    return;
  }

  next();
}
