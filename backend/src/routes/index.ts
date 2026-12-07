import { Router, RequestHandler } from "express";
import { AuthController } from "../controllers/auth.controller.js";
import { OAuthController } from "../controllers/oauth.controller.js";
import { PasswordlessController } from "../controllers/passwordless.controller.js";
import { MfaController } from "../controllers/mfa.controller.js";
import { SessionController } from "../controllers/session.controller.js";
import { DeviceController } from "../controllers/device.controller.js";
import { UserController } from "../controllers/user.controller.js";
import { AdminController } from "../controllers/admin.controller.js";
import { OrganizationController } from "../controllers/organization.controller.js";
import { DeveloperController } from "../controllers/developer.controller.js";
import { IApplicationRepository } from "../repositories/application.repository.js";
import { TokenService } from "../services/token.service.js";
import { createAuthRouter } from "./auth.routes.js";
import { createMfaRouter } from "./mfa.routes.js";
import { createSessionRouter } from "./session.routes.js";
import { createDeviceRouter } from "./device.routes.js";
import { createUserRouter } from "./user.routes.js";
import { createAdminRouter } from "./admin.routes.js";
import {
  createInvitationRouter,
  createOrganizationRouter,
} from "./organization.routes.js";
import {
  createApplicationsRouter,
  createDeveloperRouter,
  createSdkRouter,
} from "./developer.routes.js";

export interface ApiRouterDeps {
  authController: AuthController;
  oauthController: OAuthController;
  passwordlessController: PasswordlessController;
  mfaController: MfaController;
  sessionController: SessionController;
  deviceController: DeviceController;
  userController: UserController;
  adminController: AdminController;
  organizationController?: OrganizationController;
  developerController?: DeveloperController;
  applicationRepository?: IApplicationRepository;
  tokenService?: TokenService;
  authenticate: RequestHandler;
  optionalAuthenticate: RequestHandler;
  requireAdmin: RequestHandler;
  requireOrgMember?: RequestHandler;
  requireDeveloper?: RequestHandler;
}

export function createApiRouter(deps: ApiRouterDeps): Router {
  const router = Router();

  router.use(
    "/auth",
    createAuthRouter({
      authController: deps.authController,
      oauthController: deps.oauthController,
      passwordlessController: deps.passwordlessController,
      mfaController: deps.mfaController,
      authenticate: deps.authenticate,
      optionalAuthenticate: deps.optionalAuthenticate,
    }),
  );
  router.use("/mfa", createMfaRouter(deps.mfaController, deps.authenticate));
  router.use("/sessions", createSessionRouter(deps.sessionController, deps.authenticate));
  router.use("/devices", createDeviceRouter(deps.deviceController, deps.authenticate));
  router.use("/users", createUserRouter(deps.userController, deps.authenticate));
  router.use(
    "/admin",
    createAdminRouter(deps.adminController, deps.authenticate, deps.requireAdmin),
  );
  if (deps.organizationController && deps.requireOrgMember) {
    router.use(
      "/organizations",
      createOrganizationRouter(
        deps.organizationController,
        deps.authenticate,
        deps.requireOrgMember,
      ),
    );
    router.use(
      "/invitations",
      createInvitationRouter(deps.organizationController, deps.authenticate),
    );
  }

  if (deps.developerController && deps.requireDeveloper) {
    router.use(
      "/developers",
      createDeveloperRouter(deps.developerController, deps.authenticate),
    );
    router.use(
      "/applications",
      createApplicationsRouter(
        deps.developerController,
        deps.authenticate,
        deps.requireDeveloper,
      ),
    );
  }
  if (deps.developerController && deps.applicationRepository && deps.tokenService) {
    router.use(
      "/sdk/v1",
      createSdkRouter(
        deps.developerController,
        deps.applicationRepository,
        deps.tokenService,
      ),
    );
  }

  return router;
}
