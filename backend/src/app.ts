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
    cors({
      origin: (origin, callback) => {
        // Allow server-to-server / curl requests with no Origin header
        if (!origin) {
          callback(null, true);
          return;
        }
        if (env.ALLOWED_ORIGINS.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new ForbiddenError(`Origin ${origin} not allowed by CORS`, "CORS_FORBIDDEN"));
      },
      credentials: true,
      allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With"],
    }),
  );
  app.use(compression());
  app.use(cookieParser());
  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: true, limit: "1mb" }));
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
      authenticate: container.authenticate,
      optionalAuthenticate: container.optionalAuthenticate,
      requireAdmin: container.requireAdmin,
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
