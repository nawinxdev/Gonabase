import { Request, Response, NextFunction } from "express";
import { DeviceService } from "../services/device.service.js";
import { ApiResponse } from "../utils/response.js";
import { env } from "../config/env.js";
import { clearTrustedDeviceCookie } from "../utils/cookies.js";

export class DeviceController {
  constructor(private readonly deviceService: DeviceService) {}

  listDevices = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const currentToken = req.cookies?.[env.TRUSTED_DEVICE_COOKIE_NAME] as
        | string
        | undefined;
      const devices = await this.deviceService.listTrustedDevices(
        req.auth!.userId,
        currentToken,
      );
      ApiResponse.success(res, { devices });
    } catch (error) {
      next(error);
    }
  };

  renameDevice = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const currentToken = req.cookies?.[env.TRUSTED_DEVICE_COOKIE_NAME] as
        | string
        | undefined;
      const device = await this.deviceService.renameTrustedDevice(
        req.auth!.userId,
        String(req.params.deviceId),
        req.body.deviceName,
        currentToken,
      );
      ApiResponse.success(res, { device }, "Trusted device renamed");
    } catch (error) {
      next(error);
    }
  };

  revokeDevice = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      await this.deviceService.revokeTrustedDevice(
        req.auth!.userId,
        String(req.params.deviceId),
      );
      ApiResponse.success(res, null, "Trusted device forgotten");
    } catch (error) {
      next(error);
    }
  };

  revokeAllDevices = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const result = await this.deviceService.revokeAllTrustedDevices(req.auth!.userId);
      clearTrustedDeviceCookie(res);
      ApiResponse.success(res, result, "All trusted devices forgotten");
    } catch (error) {
      next(error);
    }
  };
}
