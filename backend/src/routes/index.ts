import { Router, RequestHandler } from "express";
import { AuthController } from "../controllers/auth.controller.js";
import { SessionController } from "../controllers/session.controller.js";
import { UserController } from "../controllers/user.controller.js";
import { createAuthRouter } from "./auth.routes.js";
import { createSessionRouter } from "./session.routes.js";
import { createUserRouter } from "./user.routes.js";

export interface ApiRouterDeps {
  authController: AuthController;
  sessionController: SessionController;
  userController: UserController;
  authenticate: RequestHandler;
  optionalAuthenticate: RequestHandler;
}

export function createApiRouter(deps: ApiRouterDeps): Router {
  const router = Router();

  router.use(
    "/auth",
    createAuthRouter(deps.authController, deps.authenticate, deps.optionalAuthenticate),
  );
  router.use("/sessions", createSessionRouter(deps.sessionController, deps.authenticate));
  router.use("/users", createUserRouter(deps.userController, deps.authenticate));

  return router;
}
