import { Router, RequestHandler } from "express";
import { UserController } from "../controllers/user.controller.js";
import { requireVerifiedEmail } from "../middleware/auth.middleware.js";
import { validate } from "../middleware/validate.middleware.js";
import {
  loginHistoryQuerySchema,
  updatePasswordSchema,
} from "../schemas/advanced-auth.schemas.js";
import {
  confirmEmailChangeSchema,
  deleteAccountSchema,
  requestEmailChangeSchema,
  updateProfileSchema,
  uploadAvatarSchema,
} from "../schemas/identity.schemas.js";

export function createUserRouter(
  userController: UserController,
  authenticate: RequestHandler,
): Router {
  const router = Router();

  router.use(authenticate, requireVerifiedEmail);

  router.get("/me", userController.getMe);
  router.patch("/me", validate(updateProfileSchema), userController.updateProfile);
  router.post("/me/avatar", validate(uploadAvatarSchema), userController.uploadAvatar);
  router.delete("/me/avatar", userController.removeAvatar);
  router.post(
    "/me/email",
    validate(requestEmailChangeSchema),
    userController.requestEmailChange,
  );
  router.post(
    "/me/email/confirm",
    validate(confirmEmailChangeSchema),
    userController.confirmEmailChange,
  );
  router.post(
    "/me/password",
    validate(updatePasswordSchema),
    userController.updatePassword,
  );
  router.delete("/me", validate(deleteAccountSchema), userController.deleteAccount);
  router.get(
    "/me/login-history",
    validate(loginHistoryQuerySchema),
    userController.getLoginHistory,
  );

  return router;
}
