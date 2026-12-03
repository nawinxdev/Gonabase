import { Request, Response, NextFunction } from "express";
import { AuthService } from "../services/auth.service.js";
import { ApiResponse } from "../utils/response.js";
import {
  clearRefreshTokenCookie,
  clearTrustedDeviceCookie,
  setRefreshTokenCookie,
} from "../utils/cookies.js";
import { env } from "../config/env.js";
import { LoginFlowResult, RequestMeta } from "../types/auth.types.js";
import { UnauthorizedError } from "../utils/errors.js";

export function extractRequestMeta(req: Request): RequestMeta {
  return {
    ipAddress: req.ip ?? null,
    userAgent: req.headers["user-agent"] ?? null,
    trustedDeviceToken: req.cookies?.[env.TRUSTED_DEVICE_COOKIE_NAME] as
      | string
      | undefined,
  };
}

export function respondWithLoginResult(
  res: Response,
  result: LoginFlowResult,
  successMessage = "Login successful",
): void {
  if (result.mfaRequired) {
    ApiResponse.success(
      res,
      {
        mfaRequired: true,
        challengeToken: result.challengeToken,
        methods: result.methods,
      },
      "Multi-factor authentication required",
    );
    return;
  }

  setRefreshTokenCookie(res, result.refreshToken);
  ApiResponse.success(
    res,
    {
      mfaRequired: false,
      accessToken: result.accessToken,
      sessionId: result.sessionId,
      user: result.user,
    },
    successMessage,
  );
}

export class AuthController {
  constructor(private readonly authService: AuthService) {}

  register = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.authService.register(req.body);
      ApiResponse.success(
        res,
        result,
        "Registration successful. Please check your email to verify your account.",
        201,
      );
    } catch (error) {
      next(error);
    }
  };

  verifyEmail = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.authService.verifyEmail(req.body.token);
      ApiResponse.success(res, result, "Email verified successfully");
    } catch (error) {
      next(error);
    }
  };

  resendVerification = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      await this.authService.resendVerification(req.body.email);
      ApiResponse.success(
        res,
        null,
        "If an unverified account exists for that email, a verification link has been sent.",
      );
    } catch (error) {
      next(error);
    }
  };

  login = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.authService.login(req.body, extractRequestMeta(req));
      respondWithLoginResult(res, result);
    } catch (error) {
      next(error);
    }
  };

  refresh = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const rawRefreshToken = req.cookies?.[env.REFRESH_COOKIE_NAME] as
        | string
        | undefined;

      if (!rawRefreshToken) {
        throw new UnauthorizedError(
          "Refresh token cookie is missing",
          "MISSING_REFRESH_TOKEN",
        );
      }

      const result = await this.authService.refresh(rawRefreshToken);

      setRefreshTokenCookie(res, result.refreshToken);

      ApiResponse.success(
        res,
        {
          accessToken: result.accessToken,
          sessionId: result.sessionId,
        },
        "Token refreshed",
      );
    } catch (error) {
      if (error instanceof UnauthorizedError) {
        clearRefreshTokenCookie(res);
      }
      next(error);
    }
  };

  logout = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const rawRefreshToken = req.cookies?.[env.REFRESH_COOKIE_NAME] as
        | string
        | undefined;
      await this.authService.logout(rawRefreshToken, req.auth?.sessionId);
      clearRefreshTokenCookie(res);

      ApiResponse.success(res, null, "Logged out successfully");
    } catch (error) {
      next(error);
    }
  };

  logoutAll = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.authService.logoutAll(req.auth!.userId);
      clearRefreshTokenCookie(res);

      ApiResponse.success(res, result, "All sessions terminated");
    } catch (error) {
      next(error);
    }
  };

  forgotPassword = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      await this.authService.forgotPassword(req.body.email);
      ApiResponse.success(
        res,
        null,
        "If an account exists for that email, a password reset link has been sent.",
      );
    } catch (error) {
      next(error);
    }
  };

  resetPassword = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      await this.authService.resetPassword(req.body);
      clearRefreshTokenCookie(res);
      clearTrustedDeviceCookie(res);

      ApiResponse.success(
        res,
        null,
        "Password reset successful. Please log in with your new password.",
      );
    } catch (error) {
      next(error);
    }
  };
}
