import { Router, RequestHandler } from "express";
import { DeveloperController } from "../controllers/developer.controller.js";
import { IApplicationRepository } from "../repositories/application.repository.js";
import { TokenService } from "../services/token.service.js";
import { requireVerifiedEmail } from "../middleware/auth.middleware.js";
import { createAppKeyMiddleware } from "../middleware/developer.middleware.js";
import { authLimiter } from "../middleware/rate-limit.middleware.js";
import { validate } from "../middleware/validate.middleware.js";
import {
  analyticsQuerySchema,
  appIdParamSchema,
  appKeyIdParamSchema,
  authEventsQuerySchema,
  createApiKeySchema,
  createApplicationSchema,
  developerEnrollSchema,
  developerRegisterSchema,
  updateAllowedDomainsSchema,
  updateApplicationSettingsSchema,
  updateRedirectUrlsSchema,
} from "../schemas/developer.schemas.js";

export function createDeveloperRouter(
  controller: DeveloperController,
  authenticate: RequestHandler,
): Router {
  const router = Router();

  router.post(
    "/register",
    authLimiter,
    validate(developerRegisterSchema),
    controller.registerDeveloper,
  );

  router.post(
    "/enroll",
    authenticate,
    requireVerifiedEmail,
    validate(developerEnrollSchema),
    controller.enrollDeveloper,
  );

  return router;
}

export function createApplicationsRouter(
  controller: DeveloperController,
  authenticate: RequestHandler,
  requireDeveloper: RequestHandler,
): Router {
  const router = Router();

  router.use(authenticate, requireVerifiedEmail, requireDeveloper);

  router.post(
    "/",
    validate(createApplicationSchema),
    controller.createApplication,
  );
  router.get("/", controller.listApplications);
  router.get(
    "/:appId",
    validate(appIdParamSchema),
    controller.getApplication,
  );
  router.patch(
    "/:appId/settings",
    validate(updateApplicationSettingsSchema),
    controller.updateApplicationSettings,
  );
  router.put(
    "/:appId/domains",
    validate(updateAllowedDomainsSchema),
    controller.updateAllowedDomains,
  );
  router.put(
    "/:appId/redirects",
    validate(updateRedirectUrlsSchema),
    controller.updateRedirectUrls,
  );
  router.delete(
    "/:appId",
    validate(appIdParamSchema),
    controller.deleteApplication,
  );

  router.get(
    "/:appId/keys",
    validate(appIdParamSchema),
    controller.listApiKeys,
  );
  router.post(
    "/:appId/keys",
    validate(createApiKeySchema),
    controller.createApiKey,
  );
  router.post(
    "/:appId/keys/:keyId/rotate",
    validate(appKeyIdParamSchema),
    controller.rotateApiKey,
  );
  router.delete(
    "/:appId/keys/:keyId",
    validate(appKeyIdParamSchema),
    controller.revokeApiKey,
  );

  router.get(
    "/:appId/analytics",
    validate(analyticsQuerySchema),
    controller.getUsageAnalytics,
  );
  router.get(
    "/:appId/events",
    validate(authEventsQuerySchema),
    controller.listAuthEvents,
  );

  return router;
}

export function createSdkRouter(
  controller: DeveloperController,
  applicationRepository: IApplicationRepository,
  tokenService: TokenService,
): Router {
  const router = Router();

  router.get(
    "/app-config",
    createAppKeyMiddleware(applicationRepository, tokenService, {
      allowedKeyTypes: ["publishable", "secret"],
    }),
    controller.sdkGetAppConfig,
  );

  router.post(
    "/auth/validate-redirect",
    createAppKeyMiddleware(applicationRepository, tokenService, {
      allowedKeyTypes: ["publishable", "secret"],
    }),
    controller.sdkValidateRedirect,
  );

  router.post(
    "/auth/verify-token",
    createAppKeyMiddleware(applicationRepository, tokenService, {
      allowedKeyTypes: ["secret"],
      requiredScope: "auth:read",
    }),
    controller.sdkVerifyToken,
  );

  router.get(
    "/users/:userId",
    createAppKeyMiddleware(applicationRepository, tokenService, {
      allowedKeyTypes: ["secret"],
      requiredScope: "users:read",
    }),
    controller.sdkGetUser,
  );

  return router;
}
