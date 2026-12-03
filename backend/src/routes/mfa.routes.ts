import { Router, RequestHandler } from "express";
import { MfaController } from "../controllers/mfa.controller.js";
import { validate } from "../middleware/validate.middleware.js";
import { requireVerifiedEmail } from "../middleware/auth.middleware.js";
import { mfaVerifyLimiter } from "../middleware/rate-limit.middleware.js";
import {
  mfaReauthSchema,
  totpVerifySetupSchema,
} from "../schemas/advanced-auth.schemas.js";

export function createMfaRouter(
  mfaController: MfaController,
  authenticate: RequestHandler,
): Router {
  const router = Router();

  router.use(authenticate, requireVerifiedEmail);

  router.get("/status", mfaController.getStatus);
  router.post("/totp/setup", mfaController.setupTotp);
  router.post(
    "/totp/verify-setup",
    mfaVerifyLimiter,
    validate(totpVerifySetupSchema),
    mfaController.verifyTotpSetup,
  );
  router.post(
    "/totp/disable",
    mfaVerifyLimiter,
    validate(mfaReauthSchema),
    mfaController.disableTotp,
  );
  router.post(
    "/recovery-codes/regenerate",
    mfaVerifyLimiter,
    validate(mfaReauthSchema),
    mfaController.regenerateRecoveryCodes,
  );

  return router;
}
