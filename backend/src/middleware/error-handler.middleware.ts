import { Request, Response, NextFunction } from "express";
import { AppError, ValidationError } from "../utils/errors.js";
import { ApiResponse } from "../utils/response.js";
import { logger } from "../utils/logger.js";
import { env } from "../config/env.js";

interface PostgresError extends Error {
  code?: string;
  constraint?: string;
}

export function errorHandler(
  err: Error,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof ValidationError) {
    ApiResponse.error(res, err.message, err.statusCode, err.code, err.errors);
    return;
  }

  if (err instanceof AppError) {
    ApiResponse.error(res, err.message, err.statusCode, err.code);
    return;
  }

  // Handle malformed JSON payloads from express.json()
  if (err instanceof SyntaxError && "status" in err && (err as { status?: number }).status === 400) {
    ApiResponse.error(res, "Malformed JSON payload", 400, "INVALID_JSON");
    return;
  }

  // Fallback mapping for PostgreSQL unique constraint violations
  const pgErr = err as PostgresError;
  if (pgErr.code === "23505") {
    const message =
      pgErr.constraint === "users_email_lower_uidx"
        ? "An account with this email already exists"
        : "Resource already exists";
    ApiResponse.error(res, message, 409, "CONFLICT");
    return;
  }

  logger.error(
    {
      err,
      method: req.method,
      path: req.originalUrl,
    },
    "Unhandled server error",
  );

  const message = env.NODE_ENV === "production" ? "Internal server error" : err.message;
  ApiResponse.error(res, message, 500, "INTERNAL_ERROR");
}
