import { Router, RequestHandler } from "express";
import { AuthController } from "../controllers/auth.controller.js";
import { OAuthController } from "../controllers/oauth.controller.js";
import { PasswordlessController } from "../controllers/passwordless.controller.js";
import { MfaController } from "../controllers/mfa.controller.js";
import { validate } from "../middleware/validate.middleware.js";
import {
  authLimiter,
  mfaVerifyLimiter,
  otpRequestLimiter,
  refreshLimiter,
} from "../middleware/rate-limit.middleware.js";
import { requireCsrfHeader } from "../middleware/csrf.middleware.js";
import { requireVerifiedEmail } from "../middleware/auth.middleware.js";
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resendVerificationSchema,
  resetPasswordSchema,
  verifyEmailSchema,
} from "../schemas/auth.schemas.js";
import {
  mfaVerifyLoginSchema,
  oauthExchangeSchema,
  oauthProviderParamSchema,
  requestMagicLinkSchema,
  requestOtpSchema,
  verifyMagicLinkSchema,
  verifyOtpSchema,
} from "../schemas/advanced-auth.schemas.js";

export interface AuthRouterDeps {
  authController: AuthController;
  oauthController: OAuthController;
  passwordlessController: PasswordlessController;
  mfaController: MfaController;
  authenticate: RequestHandler;
  optionalAuthenticate: RequestHandler;
}

export function createAuthRouter(deps: AuthRouterDeps): Router {
  const router = Router();
  const {
    authController,
    oauthController,
    passwordlessController,
    mfaController,
    authenticate,
    optionalAuthenticate,
  } = deps;

  // Core password + email verification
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

  // OAuth 2.0 (Google & GitHub)
  router.get("/providers", oauthController.getProviders);
  router.get(
    "/oauth/:provider",
    validate(oauthProviderParamSchema),
    oauthController.startLogin,
  );
  router.get(
    "/oauth/:provider/callback",
    validate(oauthProviderParamSchema),
    oauthController.callback,
  );
  router.post(
    "/oauth/exchange",
    authLimiter,
    validate(oauthExchangeSchema),
    oauthController.exchange,
  );
  router.post(
    "/oauth/:provider/link",
    authenticate,
    requireVerifiedEmail,
    validate(oauthProviderParamSchema),
    oauthController.startLink,
  );
  router.delete(
    "/oauth/:provider",
    authenticate,
    requireVerifiedEmail,
    validate(oauthProviderParamSchema),
    oauthController.unlink,
  );

  // Passwordless: Email OTP & Magic Link
  router.post(
    "/otp/request",
    otpRequestLimiter,
    validate(requestOtpSchema),
    passwordlessController.requestOtp,
  );
  router.post(
    "/otp/verify",
    mfaVerifyLimiter,
    validate(verifyOtpSchema),
    passwordlessController.verifyOtp,
  );
  router.post(
    "/magic-link/request",
    otpRequestLimiter,
    validate(requestMagicLinkSchema),
    passwordlessController.requestMagicLink,
  );
  router.post(
    "/magic-link/verify",
    authLimiter,
    validate(verifyMagicLinkSchema),
    passwordlessController.verifyMagicLink,
  );

  // MFA Login Challenge Verification
  router.post(
    "/mfa/verify",
    mfaVerifyLimiter,
    validate(mfaVerifyLoginSchema),
    mfaController.verifyLoginChallenge,
  );

  return router;
}
