import { Request, Response, NextFunction, RequestHandler } from "express";
import { IApplicationRepository } from "../repositories/application.repository.js";
import { IUserRepository } from "../repositories/user.repository.js";
import { TokenService } from "../services/token.service.js";
import { ApiKeyScope, ApiKeyType } from "../types/auth.types.js";
import {
  ForbiddenError,
  UnauthorizedError,
  ValidationError,
} from "../utils/errors.js";

export function createRequireDeveloperMiddleware(
  userRepository: IUserRepository,
): RequestHandler {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    if (!req.auth) {
      next(new UnauthorizedError("Authentication required"));
      return;
    }

    try {
      const user = await userRepository.findById(req.auth.userId);
      if (!user || user.status === "suspended") {
        next(new ForbiddenError("Account is suspended", "ACCOUNT_SUSPENDED"));
        return;
      }
      if (!user.is_developer) {
        next(
          new ForbiddenError(
            "Developer account required. Enroll as a developer first.",
            "DEVELOPER_REQUIRED",
          ),
        );
        return;
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}

export interface AppKeyMiddlewareOptions {
  allowedKeyTypes?: ApiKeyType[];
  requiredScope?: ApiKeyScope;
}

export function createAppKeyMiddleware(
  applicationRepository: IApplicationRepository,
  tokenService: TokenService,
  options: AppKeyMiddlewareOptions = {},
): RequestHandler {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const startedAt = Date.now();
    try {
      const pubHeader = req.headers["x-gonabase-publishable-key"];
      const apiKeyHeader = req.headers["x-api-key"];
      const authHeader = req.headers.authorization;

      const rawPublishable =
        typeof pubHeader === "string" ? pubHeader.trim() : undefined;
      const rawSecret =
        typeof apiKeyHeader === "string"
          ? apiKeyHeader.trim()
          : authHeader && authHeader.startsWith("Bearer sk_")
            ? authHeader.slice(7).trim()
            : undefined;

      if (!rawPublishable && !rawSecret) {
        throw new UnauthorizedError(
          "Missing application API key (X-GoNaBase-Publishable-Key or X-API-Key)",
          "MISSING_API_KEY",
        );
      }

      const keyRecord = rawSecret
        ? await applicationRepository.findApiKeyByHash(
            tokenService.hashOpaqueToken(rawSecret),
          )
        : await applicationRepository.findApiKeyByPublishableValue(rawPublishable!);

      if (!keyRecord) {
        throw new UnauthorizedError("Invalid API key", "INVALID_API_KEY");
      }

      if (keyRecord.revoked_at) {
        throw new UnauthorizedError("API key has been revoked", "REVOKED_API_KEY");
      }

      if (keyRecord.expires_at && keyRecord.expires_at.getTime() <= Date.now()) {
        throw new UnauthorizedError("API key has expired", "EXPIRED_API_KEY");
      }

      if (
        options.allowedKeyTypes &&
        !options.allowedKeyTypes.includes(keyRecord.key_type)
      ) {
        throw new ForbiddenError(
          `This endpoint requires a ${options.allowedKeyTypes.join(" or ")} key`,
          "INVALID_KEY_TYPE",
        );
      }

      if (
        options.requiredScope &&
        !keyRecord.scopes.includes(options.requiredScope)
      ) {
        throw new ForbiddenError(
          `API key lacks required scope: ${options.requiredScope}`,
          "INSUFFICIENT_API_KEY_SCOPE",
        );
      }

      const app = await applicationRepository.findById(keyRecord.application_id);
      if (!app) {
        throw new UnauthorizedError("Application not found", "APP_NOT_FOUND");
      }

      // Capture baseUrl before Express error routing can clear it, and register
      // usage logging before domain/redirect validation so 4xx rejections are tracked.
      const resolvedBaseUrl = req.baseUrl;
      res.on("finish", () => {
        const latencyMs = Math.max(0, Date.now() - startedAt);
        const routePath =
          typeof req.route?.path === "string" ? req.route.path : req.path;
        void applicationRepository.touchApiKeyLastUsed(keyRecord.id).catch(() => {});
        void applicationRepository
          .recordUsage({
            applicationId: app.id,
            apiKeyId: keyRecord.id,
            keyType: keyRecord.key_type,
            method: req.method,
            endpoint: `${resolvedBaseUrl}${routePath}`,
            statusCode: res.statusCode,
            latencyMs,
            ipAddress: req.ip ?? null,
          })
          .catch(() => {});
      });

      // Enforce allowed domains for publishable browser requests when Origin is present
      const origin = req.headers.origin;
      if (
        keyRecord.key_type === "publishable" &&
        origin &&
        app.allowed_domains.length > 0
      ) {
        const normalizedOrigin = origin.trim().replace(/\/$/, "").toLowerCase();
        if (!app.allowed_domains.includes(normalizedOrigin)) {
          void applicationRepository.recordAuthEvent({
            applicationId: app.id,
            eventType: "domain.blocked",
            status: "blocked",
            reason: `Origin ${normalizedOrigin} not in allowed_domains`,
            ipAddress: req.ip ?? null,
            userAgent:
              typeof req.headers["user-agent"] === "string"
                ? req.headers["user-agent"]
                : null,
          });
          throw new ForbiddenError(
            `Origin ${origin} is not allowed for this application`,
            "APP_DOMAIN_NOT_ALLOWED",
          );
        }
      }

      // Enforce redirect URL allowlist if redirectUri / redirect_uri is provided
      const redirectUri =
        (typeof req.body?.redirectUri === "string" && req.body.redirectUri) ||
        (typeof req.query.redirect_uri === "string" && req.query.redirect_uri) ||
        undefined;
      if (redirectUri && app.redirect_urls.length > 0) {
        if (!app.redirect_urls.includes(redirectUri)) {
          throw new ValidationError("Redirect URL is not in the application allowlist", [
            { field: "redirectUri", message: "Redirect URL is not allowed" },
          ]);
        }
      }

      req.appContext = {
        application: app,
        apiKey: keyRecord,
      };

      next();
    } catch (error) {
      next(error);
    }
  };
}
