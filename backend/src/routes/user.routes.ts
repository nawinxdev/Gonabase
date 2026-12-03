import { Router, RequestHandler } from "express";
import { UserController } from "../controllers/user.controller.js";
import { requireVerifiedEmail } from "../middleware/auth.middleware.js";
import { validate } from "../middleware/validate.middleware.js";
import {
  loginHistoryQuerySchema,
  updatePasswordSchema,
} from "../schemas/advanced-auth.schemas.js";

export function createUserRouter(
  userController: UserController,
  authenticate: RequestHandler,
): Router {
  const router = Router();

  router.use(authenticate, requireVerifiedEmail);

  router.get("/me", userController.getMe);
  router.post(
    "/me/password",
    validate(updatePasswordSchema),
    userController.updatePassword,
  );
  router.get(
    "/me/login-history",
    validate(loginHistoryQuerySchema),
    userController.getLoginHistory,
  );

  return router;
}
