import { Router, RequestHandler } from "express";
import { DeviceController } from "../controllers/device.controller.js";
import { validate } from "../middleware/validate.middleware.js";
import { requireVerifiedEmail } from "../middleware/auth.middleware.js";
import {
  deviceIdParamSchema,
  renameDeviceSchema,
} from "../schemas/advanced-auth.schemas.js";

export function createDeviceRouter(
  deviceController: DeviceController,
  authenticate: RequestHandler,
): Router {
  const router = Router();

  router.use(authenticate, requireVerifiedEmail);

  router.get("/", deviceController.listDevices);
  router.patch("/:deviceId", validate(renameDeviceSchema), deviceController.renameDevice);
  router.delete("/:deviceId", validate(deviceIdParamSchema), deviceController.revokeDevice);
  router.delete("/", deviceController.revokeAllDevices);

  return router;
}
