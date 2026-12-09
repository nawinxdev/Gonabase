import express, { Express, Request, Response } from "express";
import helmet from "helmet";
import cors from "cors";
import compression from "compression";
import cookieParser from "cookie-parser";
import { env } from "./config/env.js";
import { AppContainer, createContainer } from "./di-container.js";
import { createApiRouter } from "./routes/index.js";
import { apiLimiter } from "./middleware/rate-limit.middleware.js";
import { requestLogger } from "./middleware/request-logger.middleware.js";
import { errorHandler } from "./middleware/error-handler.middleware.js";
import { ForbiddenError, NotFoundError } from "./utils/errors.js";

export function createApp(container: AppContainer = createContainer()): Express {
  const app = express();

  app.set("trust proxy", env.TRUST_PROXY);

  // Security headers, CORS with credentials for HttpOnly refresh cookie, compression
  app.use(helmet());
  app.use(
    cors((req, callback) => {
      const origin = req.headers.origin;
      const corsHeaders = [
        "Content-Type",
        "Authorization",
        "X-Requested-With",
        "X-GoNaBase-Publishable-Key",
        "X-API-Key",
      ];

      if (!origin || env.ALLOWED_ORIGINS.includes(origin)) {
        callback(null, {
          origin: true,
          credentials: true,
          allowedHeaders: corsHeaders,
        });
        return;
      }

      const normalizedOrigin = origin.trim().replace(/\/$/, "").toLowerCase();
      if (
        (req.path.startsWith("/api/v1/sdk/") || req.path.startsWith("/api/v1/auth/")) &&
        container.applicationRepository
      ) {
        if (req.method === "OPTIONS") {
          callback(null, {
            origin: true,
            credentials: true,
            allowedHeaders: corsHeaders,
          });
          return;
        }

        const pubKeyHeader = req.headers["x-gonabase-publishable-key"];
        const rawPubKey =
          typeof pubKeyHeader === "string" ? pubKeyHeader.trim() : undefined;

        if (rawPubKey) {
          container.applicationRepository
            .findApiKeyByPublishableValue(rawPubKey)
            .then((keyRecord) => {
              if (!keyRecord || keyRecord.revoked_at) return null;
              return container.applicationRepository!.findById(keyRecord.application_id);
            })
            .then((appEntity) => {
              if (
                appEntity &&
                (appEntity.allowed_domains.length === 0 ||
                  appEntity.allowed_domains.includes(normalizedOrigin))
              ) {
                callback(null, {
                  origin: true,
                  credentials: true,
                  allowedHeaders: corsHeaders,
                });
                return;
              }
              callback(
                new ForbiddenError(
                  `Origin ${origin} not allowed by CORS`,
                  "CORS_FORBIDDEN",
                ),
              );
            })
            .catch(() => {
              callback(
                new ForbiddenError(
                  `Origin ${origin} not allowed by CORS`,
                  "CORS_FORBIDDEN",
                ),
              );
            });
          return;
        }
      }

      callback(
        new ForbiddenError(`Origin ${origin} not allowed by CORS`, "CORS_FORBIDDEN"),
      );
    }),
  );
  app.use(compression());
  app.use(cookieParser());
  app.use(express.json({ limit: "4mb" }));
  app.use(express.urlencoded({ extended: true, limit: "4mb" }));
  app.use(requestLogger);
  app.use(apiLimiter);

  // Health check endpoint
  app.get("/health", async (_req: Request, res: Response) => {
    const dbOk = await container.healthCheck();
    res.status(dbOk ? 200 : 503).json({
      status: dbOk ? "ok" : "degraded",
      service: "gonabase-auth",
      database: dbOk ? "connected" : "disconnected",
      timestamp: new Date().toISOString(),
    });
  });

  // Versioned API routes
  app.use(
    "/api/v1",
    createApiRouter({
      authController: container.authController,
      oauthController: container.oauthController,
      passwordlessController: container.passwordlessController,
      mfaController: container.mfaController,
      sessionController: container.sessionController,
      deviceController: container.deviceController,
      userController: container.userController,
      adminController: container.adminController,
      organizationController: container.organizationController,
      developerController: container.developerController,
      applicationRepository: container.applicationRepository,
      tokenService: container.tokenService,
      authenticate: container.authenticate,
      optionalAuthenticate: container.optionalAuthenticate,
      requireAdmin: container.requireAdmin,
      requireOrgMember: container.requireOrgMember,
      requireDeveloper: container.requireDeveloper,
    }),
  );

  // 404 handler for unmatched routes
  app.use((req, _res, next) => {
    next(new NotFoundError(`Route ${req.method} ${req.originalUrl} not found`));
  });

  // Global error handler
  app.use(errorHandler);

  return app;
}
