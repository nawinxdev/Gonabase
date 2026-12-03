import { Request, Response, NextFunction } from "express";
import { MfaService } from "../services/mfa.service.js";
import { ApiResponse } from "../utils/response.js";
import {
  clearTrustedDeviceCookie,
  setTrustedDeviceCookie,
} from "../utils/cookies.js";
import { extractRequestMeta, respondWithLoginResult } from "./auth.controller.js";

export class MfaController {
  constructor(private readonly mfaService: MfaService) {}

  getStatus = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const status = await this.mfaService.getStatus(req.auth!.userId);
      ApiResponse.success(res, status);
    } catch (error) {
      next(error);
    }
  };

  setupTotp = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const setup = await this.mfaService.initiateTotpSetup(req.auth!.userId);
      ApiResponse.success(res, setup, "TOTP setup initialized");
    } catch (error) {
      next(error);
    }
  };

  verifyTotpSetup = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const result = await this.mfaService.verifyAndEnableTotp(
        req.auth!.userId,
        req.body.code,
      );
      ApiResponse.success(
        res,
        result,
        "Two-factor authentication enabled. Save your backup recovery codes.",
      );
    } catch (error) {
      next(error);
    }
  };

  regenerateRecoveryCodes = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const result = await this.mfaService.regenerateRecoveryCodes(
        req.auth!.userId,
        req.body,
      );
      ApiResponse.success(
        res,
        result,
        "New backup recovery codes generated. Previous codes are invalidated.",
      );
    } catch (error) {
      next(error);
    }
  };

  disableTotp = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await this.mfaService.disableMfa(req.auth!.userId, req.body);
      clearTrustedDeviceCookie(res);
      ApiResponse.success(res, null, "Two-factor authentication disabled");
    } catch (error) {
      next(error);
    }
  };

  verifyLoginChallenge = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const result = await this.mfaService.verifyMfaChallenge(
        req.body,
        extractRequestMeta(req),
      );
      if (result.trustedDeviceToken) {
        setTrustedDeviceCookie(res, result.trustedDeviceToken);
      }
      respondWithLoginResult(res, result.login, "Multi-factor verification successful");
    } catch (error) {
      next(error);
    }
  };
}
