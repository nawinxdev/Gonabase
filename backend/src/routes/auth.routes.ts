import { Router, RequestHandler } from "express";
import { AuthController } from "../controllers/auth.controller.js";
import { validate } from "../middleware/validate.middleware.js";
import { authLimiter, refreshLimiter } from "../middleware/rate-limit.middleware.js";
import { requireCsrfHeader } from "../middleware/csrf.middleware.js";
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resendVerificationSchema,
  resetPasswordSchema,
  verifyEmailSchema,
} from "../schemas/auth.schemas.js";

export function createAuthRouter(
  authController: AuthController,
  authenticate: RequestHandler,
  optionalAuthenticate: RequestHandler,
): Router {
  const router = Router();

  router.post("/register", authLimiter, validate(registerSchema), authController.register);
  router.post(
    "/verify-email",
    authLimiter,
    validate(verifyEmailSchema),
    authController.verifyEmail,
  );
  router.post(
    "/resend-verification",
    authLimiter,
    validate(resendVerificationSchema),
    authController.resendVerification,
  );
  router.post("/login", authLimiter, validate(loginSchema), authController.login);
  router.post("/refresh", refreshLimiter, requireCsrfHeader, authController.refresh);
  router.post("/logout", requireCsrfHeader, optionalAuthenticate, authController.logout);
  router.post("/logout-all", authenticate, authController.logoutAll);
  router.post(
    "/forgot-password",
    authLimiter,
    validate(forgotPasswordSchema),
    authController.forgotPassword,
  );
  router.post(
    "/reset-password",
    authLimiter,
    validate(resetPasswordSchema),
    authController.resetPassword,
  );

  return router;
}
