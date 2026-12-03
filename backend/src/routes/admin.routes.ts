import { Router, RequestHandler } from "express";
import { AdminController } from "../controllers/admin.controller.js";
import { requireVerifiedEmail } from "../middleware/auth.middleware.js";
import { validate } from "../middleware/validate.middleware.js";
import {
  adminListUsersQuerySchema,
  adminSuspendUserSchema,
  adminUpdateUserSchema,
  userIdParamSchema,
} from "../schemas/identity.schemas.js";

export function createAdminRouter(
  adminController: AdminController,
  authenticate: RequestHandler,
  requireAdmin: RequestHandler,
): Router {
  const router = Router();

  router.use(authenticate, requireVerifiedEmail, requireAdmin);

  router.get("/users/stats", adminController.getStats);
  router.get(
    "/users",
    validate(adminListUsersQuerySchema),
    adminController.listUsers,
  );
  router.get(
    "/users/:userId",
    validate(userIdParamSchema),
    adminController.getUser,
  );
  router.patch(
    "/users/:userId",
    validate(adminUpdateUserSchema),
    adminController.updateUser,
  );
  router.post(
    "/users/:userId/suspend",
    validate(adminSuspendUserSchema),
    adminController.suspendUser,
  );
  router.post(
    "/users/:userId/unsuspend",
    validate(userIdParamSchema),
    adminController.unsuspendUser,
  );
  router.delete(
    "/users/:userId",
    validate(userIdParamSchema),
    adminController.deleteUser,
  );

  return router;
}
