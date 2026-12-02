import { Router, RequestHandler } from "express";
import { UserController } from "../controllers/user.controller.js";
import { requireVerifiedEmail } from "../middleware/auth.middleware.js";

export function createUserRouter(
  userController: UserController,
  authenticate: RequestHandler,
): Router {
  const router = Router();

  router.get("/me", authenticate, requireVerifiedEmail, userController.getMe);

  return router;
}
