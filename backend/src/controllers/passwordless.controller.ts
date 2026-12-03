import { Request, Response, NextFunction } from "express";
import { PasswordlessService } from "../services/passwordless.service.js";
import { ApiResponse } from "../utils/response.js";
import { extractRequestMeta, respondWithLoginResult } from "./auth.controller.js";

export class PasswordlessController {
  constructor(private readonly passwordlessService: PasswordlessService) {}

  requestOtp = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await this.passwordlessService.requestEmailOtp(req.body.email);
      ApiResponse.success(
        res,
        null,
        "If an account exists for that email, a 6-digit sign-in code has been sent.",
      );
    } catch (error) {
      next(error);
    }
  };

  verifyOtp = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.passwordlessService.verifyEmailOtp(
        req.body.email,
        req.body.code,
        extractRequestMeta(req),
      );
      respondWithLoginResult(res, result, "Signed in with email code");
    } catch (error) {
      next(error);
    }
  };

  requestMagicLink = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      await this.passwordlessService.requestMagicLink(req.body.email);
      ApiResponse.success(
        res,
        null,
        "If an account exists for that email, a sign-in link has been sent.",
      );
    } catch (error) {
      next(error);
    }
  };

  verifyMagicLink = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const result = await this.passwordlessService.verifyMagicLink(
        req.body.token,
        extractRequestMeta(req),
      );
      respondWithLoginResult(res, result, "Signed in with magic link");
    } catch (error) {
      next(error);
    }
  };
}
